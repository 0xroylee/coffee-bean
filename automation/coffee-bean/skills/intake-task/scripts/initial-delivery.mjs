import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';

// The packet is the send claim. Its creator alone can call Paseo send.
export async function initialDelivery({mode, runId, token, title, prefix, hostArgs, waitMs, assignment,
  read, createOnce, createTextOnce, paseo}) {
  const base = {runId, title, token, action: 'resume'};
  const pending = reason => ({...base, delivery: 'pending', reason});
  const packetFile = prefix + '.assignment.txt';
  const receiptFile = prefix + '.delivered.json';
  const header = 'Coffee Bean initial assignment ' + token;
  const footer = 'End of Coffee Bean assignment ' + token;
  let proposed;
  let owner = false;
  if (mode === 'send') {
    const brief = readFileSync(assignment, 'utf8');
    if (!brief.trim()) throw new Error('Assignment is empty.');
    proposed = header + '\n\n' + brief + '\n\n' + footer;
    owner = createTextOnce(packetFile, proposed);
  }
  let packet;
  try { packet = readFileSync(packetFile, 'utf8'); }
  catch (err) {
    if (err.code !== 'ENOENT') throw err;
    return mode === 'resume' ? base : pending('no-recorded-assignment');
  }
  if ((proposed !== undefined && packet !== proposed) || !packet.startsWith(header + '\n\n') ||
      !packet.endsWith('\n\n' + footer)) throw new Error('Assignment differs from the pinned packet.');
  const sha256 = createHash('sha256').update(packet).digest('hex');
  function confirmed(receipt) {
    if (receipt.runId !== runId || receipt.sha256 !== sha256 || typeof receipt.messageId !== 'string' || !receipt.messageId.trim()) {
      throw new Error('Saved delivery evidence does not match this run and packet.');
    }
    return {...base, delivery: 'received', messageId: receipt.messageId, sha256};
  }
  const saved = read(receiptFile);
  if (saved !== undefined) return confirmed(saved);
  if (owner) {
    try { paseo(['send', runId, '--behavior', 'queue', '--prompt-file', packetFile, '--no-wait', '--json', ...hostArgs]); }
    catch { /* An uncertain enqueue is reconciled from activity below. */ }
  }
  const deadline = Date.now() + waitMs;
  do {
    let log;
    try { log = paseo(['logs', runId, '--tail', '100', '--json', ...hostArgs]); }
    catch { return pending('activity-unavailable'); }
    if (log?.agentId !== runId || !Array.isArray(log.items)) return pending('unverified-activity');
    const matches = log.items.filter(e => e?.type === 'user_message' && typeof e.text === 'string' &&
      e.text.startsWith(header + '\n'));
    if (matches.length > 1) return pending('ambiguous-activity');
    if (matches.length === 1) {
      const {text, messageId} = matches[0];
      if (text !== packet || typeof messageId !== 'string' || !messageId.trim()) return pending('unverified-message');
      const receipt = {runId, sha256, messageId};
      createOnce(receiptFile, receipt);
      const result = confirmed(read(receiptFile));
      if (result.messageId !== messageId) throw new Error('Conflicting delivery message IDs.');
      return result;
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) break;
    await sleep(Math.min(500, remaining));
  } while (true);
  return pending('message-not-observed');
}
