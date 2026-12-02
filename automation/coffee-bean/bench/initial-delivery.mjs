import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {delimiter, join} from 'node:path';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../skills/intake-task/scripts/dispatch-once.mjs', import.meta.url));
const mock = readFileSync(new URL('../test/fixtures/dispatch-paseo.cjs', import.meta.url), 'utf8');
const scratch = mkdtempSync(join(tmpdir(), 'coffee-delivery-bench-'));
const rounds = 20;
const samples = [];
const versions = Object.fromEntries(['node','bun'].map(r => [r, execFileSync(r, ['--version'], {encoding: 'utf8'}).trim()]));

function trial(runtime, round, lost) {
  const dir = mkdtempSync(join(scratch, 'trial-'));
  const path = join(dir, 'brief.md');
  writeFileSync(path, 'Correct a one-word typo in the fixture README.\n');
  const args = [cli, '--repo','fixture/product','--issue','17','--revision','v1','--route','implementation-to-pr',
    '--workspace','fixture-workspace','--model','fixture-coordinator','--effort','high','--state',join(dir,'state'),'--wait-ms','0'];
  const env = {...process.env, MOCK_DISPATCH_DIR: dir, PATH: join(scratch,'bin') + delimiter + process.env.PATH};
  const durations = {};
  function step(stage, outcome, extra = [], expected = 0) {
    const start = performance.now();
    const p = spawnSync(runtime, [...args,...extra], {env: {...env, MOCK_OUTCOME: outcome}, encoding:'utf8', timeout:15000});
    durations[stage] = performance.now() - start;
    assert.equal(p.status, expected, p.stderr);
    return JSON.parse(p.stdout);
  }
  const owner = step('setup', 'normal');
  assert.equal(owner.action, 'verify-and-handoff');
  delete durations.setup;
  const sent = step(lost ? 'lostPending' : 'firstDelivery', lost ? 'lost-hidden' : 'normal',
    ['--assignment',path,'--verified-run',owner.runId], lost ? 2 : 0);
  assert.equal(sent.delivery, lost ? 'pending' : 'received');
  const receipt = lost ? step('recoverFromActivity', 'normal') : sent;
  assert.equal(receipt.delivery, 'received');
  assert.equal(receipt.runId, owner.runId);
  const cached = step('cachedReplay','unavailable');
  assert.deepEqual(cached,receipt);
  const lines = name => readFileSync(join(dir,name),'utf8').trim().split('\n');
  assert.deepEqual(lines('launches'),[owner.runId]);
  assert.deepEqual(lines('sends'),[owner.runId]);
  assert.equal(lines('activity-read').length,lost ? 2 : 1);
  const messages = lines(owner.runId+'.messages').map(line => JSON.parse(line));
  assert.equal(messages.length,1);
  assert.equal(receipt.messageId,messages[0].messageId);
  if (round >= 0) samples.push({round:round+1,runtime,scenario:lost?'lost':'normal',durations});
}
try {
  mkdirSync(join(scratch,'bin'));
  writeFileSync(join(scratch,'bin','paseo'),'#!/usr/bin/env node\n'+mock,{mode:0o700});
  for (let i=-2;i<rounds;i++) {
    for (const runtime of i%2 ? ['bun','node'] : ['node','bun']) {
      for (const lost of i%2 ? [true,false] : [false,true]) trial(runtime,i,lost);
    }
  }
  const summary = {};
  for (const runtime of Object.keys(versions)) {
    summary[runtime] = {};
    for (const stage of ['firstDelivery','lostPending','recoverFromActivity','cachedReplay']) {
      const values=samples.filter(s=>s.runtime===runtime && s.durations[stage]!==undefined)
        .map(s=>s.durations[stage]).sort((a,b)=>a-b);
      const n=values.length;
      const median=(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2;
      summary[runtime][stage]={n,medianMs:+median.toFixed(1),p95Ms:+values[Math.ceil(n*0.95)-1].toFixed(1)};
    }
  }
  console.log(JSON.stringify({versions,rounds,warmupRounds:2,trials:samples.length,summary,samples},null,2));
} finally {
  rmSync(scratch,{recursive:true,force:true});
}
