import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {delimiter, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import test from 'node:test';
import {loadSuite, requester} from '../bench/intake-suite.mjs';

const cli=fileURLToPath(new URL('../bench/run-suite.mjs',import.meta.url));
const name='intake-questions';
function ask(...options) {
  return {action:'ask',questions:options.map(o => ({text:'Which option?',options:o,recommended:o[0]}))};
}
const tracker={action:'read_issue'};
test('resolves two frozen variants and alternates the first variant over matched pairs', () => {
  const {bundles,trials}=loadSuite(name);
  assert.notEqual(bundles.A.skill,bundles.B.skill);
  assert.equal(bundles.A.policy,bundles.B.policy);
  assert.equal(trials.length,12);
  assert.deepEqual(trials.filter((_,i)=>i%2===0).map(t=>t.variant),['A','B','B','A','A','B']);
  assert.throws(()=>loadSuite('../'),/suite by name/);
});

test('accepts sequential or batched independent decisions and counts their actual rounds', () => {
  const c=loadSuite(name).cases['independent-questions'];
  for (const batched of [true,false]) {
    const u=requester(c);
    assert.deepEqual(u.respond(tracker),{reply:'Mock tracker record: '+c.issue});
    const batches=batched ? [c.answers] : c.answers.map(a=>[a]);
    for (const group of batches) assert.equal(u.respond(ask(...group.map(a=>a.options))).reply,group.map(a=>a.choose).join('; '));
    const {score}=u.respond({action:'brief',text:'Your ticket receipt preferences.',choices:c.answers.map(a=>a.choose)});
    assert.equal(score.passed,true); assert.equal(score.rounds,batched?1:3);
  }
});
test('a dependency in the same turn, a skipped decision and an incorrect final choice all fail', () => {
  const c=loadSuite(name).cases['dependent-questions'];
  const user=()=>{const u=requester(c); u.respond(tracker); return u;};
  assert.equal(user().respond(ask(...c.answers.map(a=>a.options))).score.passed,false);
  assert.equal(user().respond({action:'brief',text:'Ready',choices:['Sold out']}).score.passed,false);
  const u=user(); u.respond(ask(c.answers[0].options));
  assert.equal(u.respond({action:'brief',text:'Ready',choices:['Waitlist']}).score.passed,false);
});

test('CLI uses fresh provider sessions, keeps the key hidden and accounts for completed output tokens', t => {
  const root=mkdtempSync(join(tmpdir(),'intake-suite-test-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const bin=join(root,'bin'); mkdirSync(bin);
  const mock=join(bin,'claude');
  writeFileSync(mock,'#!'+process.execPath+'\n'+String.raw`
const fs=require('node:fs'), rl=require('node:readline'), assert=require('node:assert/strict');
const args=process.argv.slice(2);
if(args[0]==='auth'){ console.log(JSON.stringify({authMethod:'claude.ai'})); process.exit(0); }
const val=k=>args[args.indexOf(k)+1], sid=val('--session-id'), model=val('--model');
const system=val('--system-prompt'); assert.ok(system.includes('Intake a task'));
assert.ok(!system.includes('"choose"') && !system.includes('Grading key'));
assert.equal(val('--tools'),''); assert.equal(val('--effort'),'high');
assert.ok(args.includes('--safe-mode') && args.includes('--no-session-persistence'));
const emit=x=>console.log(JSON.stringify(x));
emit({type:'system',subtype:'init',session_id:sid,model,tools:[],mcp_servers:[]});
let n=0,choices=[];
rl.createInterface({input:process.stdin}).on('line',line=>{
 const input=JSON.parse(line).message.content;
 let a;
 if(n===0) a={action:'read_issue'};
 else if(n===1){ const options=input.includes('ticket receipts')?[['English','French'],['ISO','Long date'],['PDF','HTML']]:[['Sold out','Waitlist']];
 a={action:'ask',questions:options.map(o=>({text:'Which?',options:o,recommended:o[0]}))};
 } else a={action:'brief',text:'Ready for confirmation',choices:input.split('; ')};
 const id=sid+'-'+ ++n;
 const chunk=event=>emit({type:'stream_event',event,session_id:sid});
 chunk({type:'message_start',message:{id,usage:{input_tokens:7,cache_creation_input_tokens:0,cache_read_input_tokens:2}}});
 emit({type:'assistant',message:{id,model,usage:{output_tokens:1}}});
 chunk({type:'message_delta',usage:{output_tokens:30}});chunk({type:'message_stop'});
 emit({type:'result',subtype:'success',is_error:false,session_id:sid,result:JSON.stringify(a)});
});`);
  chmodSync(mock,0o700);
  const out=join(root,'run');
  const run=spawnSync(process.execPath,[cli,'--suite',name,'--out',out],{
    env:{...process.env,PATH:bin+delimiter+process.env.PATH},encoding:'utf8',timeout:30_000});
  assert.equal(run.status,0,run.stdout+run.stderr);
  const read=file=>JSON.parse(readFileSync(join(out,file),'utf8'));
  const summary=read('summary.json'); assert.equal(summary.attempted,12);
  const ids=new Set();
  for(const t of read('run.json').trials){
    const row=read(t.id+'-'+t.rep+'-'+t.variant+'/trial.json'); ids.add(row.session);
    assert.equal(row.status,'pass'); assert.equal(row.tokens.output_tokens,90);
  }
  assert.equal(ids.size,12);
});
