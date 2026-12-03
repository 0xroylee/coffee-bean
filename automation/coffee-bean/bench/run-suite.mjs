import {spawn, spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {mkdirSync, mkdtempSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {createInterface} from 'node:readline';
import {parseArgs} from 'node:util';
import {hash, loadSuite, requester} from './intake-suite.mjs';

const protocol = `You are running intake in an isolated English-language product fixture. Use the supplied version of the skill. There are no other repo decisions, skills, product map or repo config. The requester wants a brief only. The mock tracker is available through the JSON conversation protocol below. No live issue writes or dispatch.
Respond with one JSON object per turn, without a code fence.
{"action":"read_issue"} retrieves the supplied issue from the mock tracker.
{"action":"ask","questions":[{"text":"your product question","options":["option name","option name"],"recommended":"option name","reason":"user-facing trade-off"}]} asks the requester. Use the exact issue option names in the options array. Choose your own questions and grouping.
{"action":"brief","text":"your brief","choices":["selected option name"]} presents the brief for confirmation. List the selected option names verbatim. Do not claim confirmation or delivery.`;

const cleanEnv = Object.fromEntries(['PATH','HOME','USER','LANG','LC_ALL','TMPDIR','SystemRoot']
  .filter(key => process.env[key]).map(key => [key,process.env[key]]));
const save = (file,value) => writeFileSync(file,JSON.stringify(value,null,2)+'\n',{mode:0o600});

async function runTrial({suite,bundle,c,dir}) {
  const session = randomUUID();
  const cwd = join(dir,'empty-workspace');
  mkdirSync(cwd,{mode:0o700});
  const sys = [protocol,bundle.skill,'Pinned intake policy:',bundle.policy].join('\n\n');
  const args = ['--print','--verbose','--include-partial-messages','--safe-mode','--disable-slash-commands','--no-session-persistence',
    '--strict-mcp-config','--mcp-config','{"mcpServers":{}}','--no-chrome','--tools','','--permission-mode','dontAsk',
    '--model',suite.model,'--effort',suite.effort,'--session-id',session,'--system-prompt',sys,
    '--input-format','stream-json','--output-format','stream-json'];
  const start = performance.now();
  const child = spawn('claude',args,{cwd,env:cleanEnv,stdio:['pipe','pipe','pipe']});
  let transportError = '', stderr = '', finalScore, turns = 0, initSeen = false;
  const transcript = [], messages = new Map(), user = requester(c);
  const assistantIds = new Set();
  let streamingId, lastResultUsage;
  const exited = new Promise(resolveExit => {
    child.once('error',e=>{transportError=e.message; resolveExit(-1);});
    child.once('close',resolveExit);
  });
  child.stdin.on('error',()=>{}); // Process exit/SDK errors are recorded below.
  child.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-600);});
  const timer = setTimeout(()=>{transportError='trial timeout'; child.kill('SIGKILL');},180_000);
  function send(text) {
    transcript.push({user:text});
    child.stdin.write(JSON.stringify({type:'user',session_id:session,parent_tool_use_id:null,message:{role:'user',content:text}})+'\n');
  }
  send(c.prompt);
  try {
    for await (const line of createInterface({input:child.stdout,crlfDelay:Infinity})) {
      if (!line.trim()) continue;
      const event=JSON.parse(line);
      if (event.type==='system' && event.subtype==='init') {
        if (event.session_id!==session || event.model!==suite.model || !Array.isArray(event.tools) || event.tools.length || !Array.isArray(event.mcp_servers) || event.mcp_servers.length) {
          throw new Error('Provider reported a different session, model or tool inventory: '+JSON.stringify({model:event.model,tools:event.tools,mcp:event.mcp_servers?.map(x=>x.name)}));
        }
        initSeen=true;
      }
      if (event.type==='assistant') {
        const m=event.message;
        if (m.model!==suite.model || m.content?.some(x=>x.type==='tool_use')) throw new Error('Unexpected assistant route or native tool use: '+m.model);
        if (m.id) assistantIds.add(m.id);
      }
      if (event.type==='stream_event') {
        const chunk=event.event;
        if (chunk.type==='message_start') {
          streamingId=chunk.message.id;
          messages.set(streamingId, {...chunk.message.usage, output_tokens:null});
        }
        if (chunk.type==='message_delta' && streamingId && chunk.usage) {
          Object.assign(messages.get(streamingId),chunk.usage);
        }
        if (chunk.type==='message_stop') streamingId=undefined;
      }
      if (event.type!=='result') continue;
      if (!initSeen || event.is_error || event.subtype!=='success' || event.session_id!==session) {
        throw new Error('Claude trial failed: '+String(event.result??event.subtype).slice(0,300));
      }
      lastResultUsage=event.modelUsage?.[suite.model];
      transcript.push({assistant:event.result});
      let action;
      try { action=JSON.parse(event.result); } catch { action={action:'invalid'}; }
      const response=user.respond(action);
      if (response.score) finalScore=response.score;
      else if (++turns>=8) finalScore={passed:false,failures:['turn limit exceeded']};
      if (finalScore) { child.stdin.end(); break; }
      send(response.reply);
    }
  } catch (e) {
    transportError=e.message;
    child.kill('SIGKILL');
  } finally {
    child.stdin.end();
    const code=await exited;
    if (code!==0 && !transportError) transportError='Claude exited with status '+code;
    clearTimeout(timer);
  }
  const tokens={};
  for (const key of ['input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens']) {
    const values=[...assistantIds].map(id=>messages.get(id)?.[key]);
    tokens[key]=values.length && values.every(Number.isFinite) ? values.reduce((a,b)=>a+b,0) : null;
  }
  const error=transportError || (!finalScore && ('No completed result. '+stderr));
  return {session,transcript,status:error?'incomplete':finalScore.passed?'pass':'fail',
    ...(error?{error}:{score:finalScore}),tokens,providerModelUsage:lastResultUsage,elapsedMs:Math.round(performance.now()-start)};
}

function stats(values) {
  if (!values.length || values.some(x=>!Number.isFinite(x))) return null;
  values.sort((a,b)=>a-b);
  return {median:(values[Math.floor((values.length-1)/2)]+values[Math.floor(values.length/2)])/2,min:values[0],max:values.at(-1)};
}
function report(trials, rows) {
  const summary={};
  for (const id of new Set(trials.map(t=>t.id))) {
    const results=rows.filter(r=>r.id===id);
    const paired=results.filter(r=>r.status==='pass' && results.some(o=>o.rep===r.rep && o.variant!==r.variant && o.status==='pass'));
    summary[id]={};
    for (const variant of ['A','B']) {
      const all=results.filter(r=>r.variant===variant);
      const valid=paired.filter(r=>r.variant===variant);
      summary[id][variant]={passed:all.filter(r=>r.status==='pass').length,failed:all.filter(r=>r.status==='fail').length,
        incomplete:all.filter(r=>r.status==='incomplete').length,pairedPasses:valid.length,
        rounds:stats(valid.map(r=>r.score.rounds)),elapsedMs:stats(valid.map(r=>r.elapsedMs)),
        tokens:Object.fromEntries(['input_tokens','output_tokens','cache_read_input_tokens','cache_creation_input_tokens']
          .map(k=>[k,stats(valid.map(r=>r.tokens[k]))]))};
    }
  }
  return {planned:trials.length,attempted:rows.length,notRun:trials.length-rows.length,summary};
}

async function main() {
  const {values:v}=parseArgs({options:{suite:{type:'string'},out:{type:'string'},'dry-run':{type:'boolean'}}});
  const {suite,cases,bundles,trials}=loadSuite(v.suite);
  const out=v.out?resolve(v.out):mkdtempSync(join(tmpdir(),'coffee-intake-suite-'));
  if (v.out) mkdirSync(out,{mode:0o700});
  console.log('Run directory: '+out);
  // Keep frozen inputs outside all trial workspaces. Scoring keys never enter the agent prompt.
  save(join(out,'run.json'),{suite,cases,bundles,trials,protocolSha256:hash(protocol),dryRun:!!v['dry-run']});
  if (v['dry-run']) { console.log(trials.length+' trials validated; no model calls.'); return; }
  const auth=spawnSync('claude',['auth','status','--json'],{env:cleanEnv,encoding:'utf8',cwd:out});
  if (auth.status!==0 || JSON.parse(auth.stdout).authMethod!=='claude.ai') throw new Error('A signed-in Claude subscription is required.');
  const rows=[];
  for (const t of trials) {
    const dir=join(out,t.id+'-'+t.rep+'-'+t.variant);
    mkdirSync(dir,{mode:0o700});
    const result=await runTrial({suite,c:cases[t.id],bundle:bundles[t.variant],dir});
    const row={...t,...result};
    save(join(dir,'trial.json'),row);
    rows.push(row);
    save(join(out,'summary.json'),report(trials,rows));
    console.log(t.id,t.rep,t.variant,result.status,result.error??result.score.failures.join(', '));
    if (result.status==='incomplete') break;
  }
  if (rows.some(r=>r.status==='incomplete')) process.exitCode=2;
  else if (rows.some(r=>r.status==='fail')) process.exitCode=1;
}
main().catch(e=>{ console.error(e.message); process.exitCode=2; });
