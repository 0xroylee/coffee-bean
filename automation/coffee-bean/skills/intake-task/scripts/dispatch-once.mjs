import {execFileSync} from 'node:child_process';
import {createHash, randomUUID} from 'node:crypto';
import {linkSync, mkdirSync, readFileSync, unlinkSync, writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {setTimeout as sleep} from 'node:timers/promises';
import {parseArgs} from 'node:util';
import {initialDelivery} from './initial-delivery.mjs';

function read(file) {
  try { return JSON.parse(readFileSync(file, 'utf8')); }
  catch (err) { if (err.code !== 'ENOENT') throw err; }
}

// Link complete records into place. Concurrent readers never see a partial JSON file.
function createTextOnce(file, text) {
  const temporary = file + '.' + randomUUID();
  writeFileSync(temporary, text, {flag: 'wx', mode: 0o600});
  try {
    linkSync(temporary, file);
    return true;
  } catch (err) {
    if (err.code !== 'EEXIST') throw err;
    return false;
  } finally {
    unlinkSync(temporary);
  }
}

function createOnce(file, value) {
  return createTextOnce(file, JSON.stringify(value) + '\n');
}

function paseo(args) {
  const stdout = execFileSync('paseo', args, {
    encoding: 'utf8', timeout: 30_000, maxBuffer: 32 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  return JSON.parse(stdout.replace(/^Using workspace [^\r\n]+\r?\n/, ''));
}

function validId(value) {
  if (typeof value !== 'string' || !value.trim() || value !== value.trim()) throw new Error('Invalid Paseo agent ID.');
  return value;
}

async function dispatch() {
  const keys = ['repo', 'issue', 'revision', 'route', 'workspace', 'run-length', 'model', 'effort', 'state', 'host', 'wait-ms', 'assignment', 'verified-run'];
  const options = Object.fromEntries(keys.map(k => [k, {type: 'string'}]));
  options['check-delivery'] = {type: 'boolean'};
  const {values: v} = parseArgs({options});
  const runLength = v['run-length'];
  if (runLength !== undefined) {
    if (!['short', 'long'].includes(runLength)) throw new Error('--run-length must be short or long.');
    v.model ??= runLength === 'long' ? 'claude-opus-5-5' : 'claude-sonnet-5-5';
    v.effort ??= 'high';
  }
  const sending = v.assignment !== undefined;
  if (sending !== (v['verified-run'] !== undefined) || (sending && (!v.assignment || !v['verified-run'] || v['check-delivery']))) {
    throw new Error('Use --assignment FILE with --verified-run ID, or --check-delivery.');
  }
  const deliveryOnly = sending || v['check-delivery'];
  for (const k of ['repo', 'issue', 'revision', 'route', 'workspace', 'model', 'effort']) {
    if (!v[k]?.trim() || v[k] !== v[k].trim()) throw new Error('Missing or invalid --' + k);
  }
  if (!/^[\w.-]+\/[\w.-]+$/.test(v.repo) || !/^[1-9][0-9]*$/.test(v.issue)) throw new Error('Invalid GitHub repo or issue.');
  const waitMs = Number(v['wait-ms'] ?? 35_000);
  if (!Number.isSafeInteger(waitMs) || waitMs < 0) throw new Error('Invalid --wait-ms.');
  const key = [v.repo.toLowerCase(), v.issue, v.revision, v.route];
  const hash = createHash('sha256').update(JSON.stringify(key)).digest('hex');
  const root = v.state ?? join(process.env.XDG_STATE_HOME || join(homedir(), '.local/state'), 'coffee-bean', 'handoffs');
  mkdirSync(root, {recursive: true, mode: 0o700});
  const claimFile = join(root, hash + '.json');
  const receiptFile = join(root, hash + '.receipt.json');
  const host = v.host || process.env.PASEO_HOST || null;
  const hostArgs = host ? ['--host', host] : [];
  const expected = {key, workspace: v.workspace, host, model: v.model, effort: v.effort};
  const attempt = randomUUID();
  const fresh = !deliveryOnly && createOnce(claimFile, {...expected, runLength, attempt});
  const claim = read(claimFile);
  if (!claim) throw new Error('Missing coordinator claim.');
  if (runLength !== undefined && claim.runLength !== runLength) throw new Error('Handoff differs from the pinned run length.');
  for (const [k, value] of Object.entries(expected)) {
    if (JSON.stringify(claim[k]) !== JSON.stringify(value)) throw new Error('Handoff differs from the pinned ' + k + '.');
  }
  if (typeof claim.attempt !== 'string' || !/^[0-9a-f-]{36}$/.test(claim.attempt)) throw new Error('Invalid handoff claim.');
  const title = 'coffee-bean/' + claim.attempt + '/coordinator/1';
  const token = 'COORD1-' + claim.attempt;
  function cached() {
    const receipt = read(receiptFile);
    if (receipt === undefined) return;
    if (receipt.attempt !== claim.attempt) throw new Error('Receipt does not match the claim.');
    return validId(receipt.runId);
  }
  const handoffFile = join(root, hash + '.handoff.json');
  const prefix = join(root, hash);
  function delivery(runId, mode) {
    const marker = read(handoffFile);
    if (!marker || marker.runId !== runId || marker.attempt !== claim.attempt) throw new Error('Invalid handoff owner.');
    if (marker.deliveryVersion !== 1) throw new Error('Legacy handoff: reconcile the existing stage before sending.');
    return initialDelivery({mode, runId, token, title, prefix, hostArgs, waitMs, assignment: v.assignment,
      read, createOnce, createTextOnce, paseo});
  }
  function handoff(runId) {
    const ownsHandoff = createOnce(handoffFile, {attempt: claim.attempt, runId, deliveryVersion: 1});
    if (!ownsHandoff && read(handoffFile)?.deliveryVersion === 1) {
      return delivery(runId, 'resume');
    }
    return {runId, title, token, action: ownsHandoff ? 'verify-and-handoff' : 'resume'};
  }
  if (deliveryOnly) {
    const runId = cached();
    if (!runId || (sending && runId !== v['verified-run'])) throw new Error('Expected the verified coordinator run ID.');
    return delivery(runId, sending ? 'send' : 'check');
  }
  function save(id) {
    const runId = validId(id);
    createOnce(receiptFile, {attempt: claim.attempt, runId});
    if (cached() !== runId) throw new Error('Conflicting coordinator IDs. Inspect the handoff.');
    return handoff(runId);
  }
  function lookup() {
    const agents = paseo(['ls', '--all', '--global', '--json', ...hostArgs]);
    const matches = agents.filter(a => (a.title ?? a.name) === title);
    if (matches.length > 1) throw new Error('Multiple coordinators match this attempt. Inspect the handoff.');
    if (matches.length) {
      const agent = matches[0];
      if (agent.workspaceId && agent.workspaceId !== claim.workspace) throw new Error('Coordinator workspace mismatch.');
      return save(agent.id ?? agent.agentId);
    }
  }

  if (fresh) {
    let response;
    try {
      response = paseo(['run', '--no-wait', '--json', ...hostArgs, '--workspace', claim.workspace,
        '--title', title, '--provider', 'claude', '--model', claim.model, '--thinking', claim.effort, '--mode', 'auto',
        'Coordinator preflight. Reply exactly READY ' + token + '. Use zero tools. Wait for the assignment.']);
    } catch {
      process.stderr.write('Paseo launch receipt unavailable; reconciling the same attempt.\n');
    }
    if (response?.agentId) return save(response.agentId);
  }
  // A slow or dead owner may already have started the coordinator. Never launch on a lookup miss.
  const deadline = Date.now() + waitMs;
  let nextLookup = 0;
  do {
    const id = cached();
    if (id) return handoff(id);
    if (Date.now() >= nextLookup) {
      const found = lookup();
      if (found) return found;
      nextLookup = Date.now() + 2000;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await sleep(Math.min(100, remaining));
  } while (true);
  throw new Error('Handoff pending. Retry this same confirmation to reconcile ' + title + '.');
}

try {
  const result = await dispatch();
  console.log(JSON.stringify(result));
  if (result.delivery === 'pending') process.exitCode = 2;
} catch (err) {
  console.error(err.message);
  process.exitCode = 1;
}
