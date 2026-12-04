import { isIssueConfirmation } from './github.mjs';

const retry = '暫時無法整理需求。你的補充已保留。請在這個討論串 @我 回「重試」，或直接補充細節。';

function questionsText(questions) {
  return [
    ...questions.map(({ question, options }, i) => [
      (i + 1) + '. ' + question,
      ...options.map((option, j) => String.fromCharCode(65 + j) + '. ' + option),
    ].join('\n')),
    '請在本討論串 @我 回覆題號和選項，或用自己的話回答。',
  ].join('\n\n');
}

export function createGrillFlow(db, send, issues, grill) {
  db.exec(`CREATE TABLE IF NOT EXISTS grill_threads(root TEXT PRIMARY KEY, request TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS grill_turns(
      root TEXT NOT NULL, id TEXT NOT NULL, stamp INTEGER NOT NULL, answer TEXT,
      decision TEXT, failed INTEGER NOT NULL DEFAULT 0, sent_at INTEGER, receipt TEXT,
      PRIMARY KEY(root,id));
    CREATE INDEX IF NOT EXISTS grill_turn_order ON grill_turns(root,stamp,id);
    CREATE TABLE IF NOT EXISTS grill_board_confirmations(
      root TEXT NOT NULL, event TEXT NOT NULL, turn_id TEXT, PRIMARY KEY(root,event));`);
  const thread = (root) => db.prepare('SELECT * FROM grill_threads WHERE root=?').get(root);
  const latest = (root) => db.prepare('SELECT * FROM grill_turns WHERE root=? ORDER BY stamp DESC,id DESC LIMIT 1').get(root);

  function begin(root, request) {
    db.prepare('INSERT INTO grill_threads(root,request) VALUES(?,?)').run(root, request);
  }

  async function turn(root, kind, msg, answer) {
    const id = msg.id;
    const stamp = Number(msg.raw.createTime);
    if (!Number.isSafeInteger(stamp) || stamp <= 0) return;
    if (kind === 'github' && issues.row(root)?.confirmed) return;
    const last = latest(root);
    if (last && (stamp < last.stamp || (stamp === last.stamp && id < last.id))) return;

    let saved = db.prepare('SELECT * FROM grill_turns WHERE root=? AND id=?').get(root, id);
    if (saved && saved.id !== last?.id) return;
    if (!saved) {
      // Invalidate the old approval before the model call, including across a crash.
      db.exec('BEGIN');
      try {
        if (kind === 'github') issues.invalidateSummary(root);
        db.prepare('INSERT INTO grill_turns(root,id,stamp,answer) VALUES(?,?,?,?)')
          .run(root, id, stamp, answer);
        db.exec('COMMIT');
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
      saved = latest(root);
    }
    const event = 'grill-' + id;
    if (saved.failed) return send(root, event + '-retry', retry);
    let decision = JSON.parse(saved.decision);
    if (!decision) {
      const history = db.prepare(
        'SELECT answer,decision FROM grill_turns WHERE root=? AND id<>? ORDER BY stamp,id'
      ).all(root, id).map((prior) => ({ answer: prior.answer, decision: JSON.parse(prior.decision) }));
      try {
        decision = await grill({ request: thread(root).request, history, answer: saved.answer });
      } catch {
        db.prepare('UPDATE grill_turns SET failed=1 WHERE root=? AND id=?').run(root, id);
        return send(root, event + '-retry', retry);
      }
      // Persist the exact wording before Lark claims its deterministic outbound key.
      db.prepare('UPDATE grill_turns SET decision=? WHERE root=? AND id=?')
        .run(JSON.stringify(decision), root, id);
    }
    if (decision.questions) return send(root, event, questionsText(decision.questions));
    if (kind === 'github') {
      const brief = decision.runLength ? decision.brief + '\n\nRun length: ' + decision.runLength : decision.brief;
      return issues.summarize(root, msg, brief);
    }
    const receipt = await send(root, event, [
      '需求摘要', decision.brief,
      '請在這個討論串 @我 回「確認需求」把摘要記在 Board，或回覆要修改的地方。此需求僅在 Board 收件。',
    ].join('\n'));
    if (receipt.state === 'sent') {
      db.prepare('UPDATE grill_turns SET sent_at=?,receipt=? WHERE root=? AND id=?')
        .run(receipt.sentAt, receipt.messageId, root, id);
    }
  }

  async function confirm(root, kind, msg) {
    if (kind === 'github') {
      return send(root, 'grill-instructions-' + msg.id, '請核對最新摘要後，@我 回「確認，只建 Issue」以建立 GitHub Issue。');
    }
    if (isIssueConfirmation(msg.text.trim().normalize('NFKC'))) {
      return send(root, 'grill-board-only-' + msg.id, '這項需求僅在 Board 收件。請核對最新摘要後回「確認需求」。');
    }
    const last = latest(root);
    const parent = msg.raw.replyToMessageId;
    const valid = last?.receipt && last.sent_at > 0 && Number(msg.raw.createTime) > last.sent_at &&
      (!parent || parent === root || parent === last.receipt);
    db.prepare('INSERT OR IGNORE INTO grill_board_confirmations(root,event,turn_id) VALUES(?,?,?)')
      .run(root, msg.id, valid ? last.id : null);
    const confirmation = db.prepare('SELECT turn_id FROM grill_board_confirmations WHERE root=? AND event=?')
      .get(root, msg.id);
    return send(root, 'grill-confirm-' + msg.id, confirmation.turn_id
      ? '需求已確認，摘要已保存在 Board。'
      : '請先回答問題，收到最新需求摘要後，再於原討論串回「確認需求」。');
  }
  return { begin, owns: (root) => Boolean(thread(root)), turn, confirm };
}
