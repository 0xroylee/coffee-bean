import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {delimiter, join} from 'node:path';
import test from 'node:test';
import {setTimeout as sleep} from 'node:timers/promises';
import {fileURLToPath} from 'node:url';

const cli = fileURLToPath(new URL('../skills/intake-task/scripts/dispatch-once.mjs', import.meta.url));

// Real subprocess transport. Each launch allocates a new ID, even for the same title.
const dispatcher = readFileSync(new URL('./fixtures/dispatch-paseo.cjs', import.meta.url), 'utf8');

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'coffee-bean-dispatch-'));
  t.after(() => rmSync(dir, {recursive: true, force: true}));
  const bin = join(dir, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'paseo'), '#!' + process.execPath + '\n' + dispatcher, {mode: 0o700});
  const state = join(dir, 'state');
  const args = ['--repo', 'fixture/product', '--issue', '17', '--revision', 'v1', '--route', 'implementation-to-pr',
    '--workspace', 'fixture-workspace', '--model', 'fixture-coordinator', '--effort', 'high', '--state', state];
  function start(outcome, extra = []) {
    const child = spawn(process.execPath, [cli, ...args, ...extra], {
      env: {...process.env, MOCK_DISPATCH_DIR: dir, MOCK_OUTCOME: outcome, PATH: bin + delimiter + process.env.PATH},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '', stderr = '';
    child.stdout.on('data', b => { stdout += b; });
    child.stderr.on('data', b => { stderr += b; });
    const done = new Promise((resolve, reject) => {
      child.once('error', reject);
      child.once('close', (code, signal) => resolve({code, signal, stdout, stderr}));
    });
    return {child, done};
  }
  function calls() { return readFileSync(join(dir, 'launches'), 'utf8').trim().split('\n'); }
  return {dir, state, start, calls};
}

function result(response) {
  assert.equal(response.code, 0, response.stderr);
  return JSON.parse(response.stdout);
}

async function until(predicate) {
  const deadline = Date.now() + 6000;
  while (!predicate()) {
    assert.ok(Date.now() < deadline, 'fixture checkpoint timed out');
    await sleep(10);
  }
}

test('two simultaneous confirmations get the same run from one dispatcher call', async t => {
  const f = fixture(t);
  const pair = await Promise.all([f.start('overlap').done, f.start('overlap').done]);
  const [first, second] = pair.map(result);
  assert.ok(existsSync(join(f.dir, 'lookup')), 'second process arrived before the first launch returned');
  assert.equal(first.runId, second.runId);
  assert.equal(first.token, second.token);
  assert.deepEqual([first.action, second.action].sort(), ['resume', 'verify-and-handoff']);
  assert.deepEqual(f.calls(), [first.runId]);
  assert.deepEqual(result(await f.start('normal').done), {...first, action: 'resume'});
  assert.deepEqual(f.calls(), [first.runId]);
});

test('owner dies after the dispatcher creates an agent and before the local receipt', async t => {
  const f = fixture(t);
  const owner = f.start('hold');
  try {
    await until(() => existsSync(join(f.dir, 'launches')) && existsSync(join(f.dir, f.calls()[0] + '.agent')));
    owner.child.kill('SIGKILL');
    const dead = await owner.done;
    assert.equal(dead.signal, 'SIGKILL');
    assert.ok(!readdirSync(f.state).some(name => name.endsWith('.receipt.json')));
    const recovered = result(await f.start('normal').done);
    assert.deepEqual(f.calls(), [recovered.runId]);
    assert.equal(recovered.action, 'verify-and-handoff');
    assert.deepEqual(result(await f.start('normal').done), {...recovered, action: 'resume'});
    assert.deepEqual(f.calls(), [recovered.runId]);
  } finally {
    writeFileSync(join(f.dir, 'release'), '');
    await until(() => existsSync(join(f.dir, 'released')));
  }
});

test('an uncertain launch with no matching agent stays pending on replay', async t => {
  const f = fixture(t);
  for (let i = 0; i < 2; i++) {
    const r = await f.start('unknown', ['--wait-ms', '0']).done;
    assert.equal(r.code, 1);
    assert.match(r.stderr, /Handoff pending/);
  }
  assert.equal(f.calls().length, 1);
});

test('workspace drift fails closed and a new confirmed revision can launch', async t => {
  const f = fixture(t);
  const original = result(await f.start('normal').done);
  const changed = await f.start('normal', ['--workspace', 'another-workspace']).done;
  assert.equal(changed.code, 1);
  assert.match(changed.stderr, /pinned workspace/);
  const next = result(await f.start('normal', ['--revision', 'v2']).done);
  assert.notEqual(original.runId, next.runId);
  assert.deepEqual(f.calls(), [original.runId, next.runId]);
});

test('a lost launch response is recovered by its exact attempt title', async t => {
  const f = fixture(t);
  const recovered = result(await f.start('lost').done);
  assert.equal(recovered.action, 'verify-and-handoff');
  assert.deepEqual(f.calls(), [recovered.runId]);
});

test('two agents matching the attempt leave the original claim unresolved', async t => {
  const f = fixture(t);
  for (const outcome of ['ambiguous', 'normal']) {
    const r = await f.start(outcome).done;
    assert.equal(r.code, 1);
    assert.match(r.stderr, /Multiple coordinators/);
  }
  assert.equal(f.calls().length, 1);
  assert.ok(!readdirSync(f.state).some(name => name.endsWith('.receipt.json')));
});

async function established(t) {
  const f = fixture(t);
  const {runId} = result(await f.start('normal').done);
  const path = join(f.dir, 'brief.md');
  writeFileSync(path, 'Fix the fixture README.\n');
  const send = ['--assignment', path, '--verified-run', runId];
  const check = ['--check-delivery', '--wait-ms', '0'];
  const sends = () => readFileSync(join(f.dir, 'sends'), 'utf8').trim().split('\n');
  return {...f, runId, path, send, check, sends};
}

test('a lost send receipt recovers the exact user message and pins it for later retries', async t => {
  const f = await established(t);
  const receipt = result(await f.start('lost-send', f.send).done);
  assert.equal(receipt.delivery, 'received');
  const event = JSON.parse(readFileSync(join(f.dir, f.runId + '.messages'), 'utf8'));
  assert.equal(receipt.messageId, event.messageId);
  for (const args of [[], f.check, f.send]) {
    assert.deepEqual(result(await f.start('unavailable', args).done), receipt);
  }
  assert.deepEqual(f.sends(), [f.runId]);
  assert.equal(readFileSync(join(f.dir, 'activity-read'), 'utf8').trim(), f.runId);
});

test('concurrent verified sends queue one packet and return the same message ID', async t => {
  const f = await established(t);
  const results = await Promise.all([f.start('hold-send', f.send).done, f.start('hold-send', f.send).done]);
  const [a,b] = results.map(result);
  assert.deepEqual(a,b);
  assert.equal(a.delivery, 'received');
  assert.deepEqual(f.sends(), [f.runId]);
});

test('uncertain activity stays pending until the original message is visible', async t => {
  const f = await established(t);
  const hidden = await f.start('hidden', [...f.send, '--wait-ms', '0']).done;
  assert.equal(hidden.code, 2);
  for (const outcome of ['unavailable','wrong-run','assistant','altered','no-id','duplicate','hidden']) {
    const attempt = await f.start(outcome, ['--wait-ms','0']).done;
    assert.equal(attempt.code, 2, outcome);
    assert.equal(JSON.parse(attempt.stdout).delivery, 'pending');
  }
  assert.equal(result(await f.start('normal', f.check).done).delivery, 'received');
  assert.deepEqual(f.sends(), [f.runId]);
});

test('unknown claims, unverified run IDs, changed packets and legacy handoffs cannot send', async t => {
  const f = await established(t);
  assert.equal((await f.start('normal', [...f.send,'--revision','missing']).done).code, 1);
  assert.equal((await f.start('normal', [...f.send,'--verified-run','other']).done).code, 1);
  assert.equal((await f.start('normal', f.check).done).code, 2);
  assert.ok(!existsSync(join(f.dir,'sends')));
  result(await f.start('normal', f.send).done);
  writeFileSync(f.path, 'Different assignment');
  assert.equal((await f.start('normal', f.send).done).code, 1);
  const marker = join(f.state,readdirSync(f.state).find(s=>s.endsWith('.handoff.json')));
  const old = JSON.parse(readFileSync(marker));
  delete old.deliveryVersion;
  writeFileSync(marker,JSON.stringify(old));
  assert.equal((await f.start('normal', f.send).done).code, 1);
  assert.deepEqual(f.sends(), [f.runId]);
  assert.equal(f.calls().length, 1);
});

test('no activity after an uncertain send never authorizes a resend', async t => {
  const f = await established(t);
  const args = [...f.send, '--wait-ms', '0'];
  for (const outcome of ['send-uncertain', 'normal']) {
    const r = await f.start(outcome, args).done;
    assert.equal(r.code, 2);
    assert.equal(JSON.parse(r.stdout).reason, 'message-not-observed');
  }
  assert.deepEqual(f.sends(), [f.runId]);
  assert.ok(!existsSync(join(f.dir, f.runId + '.messages')));
});
