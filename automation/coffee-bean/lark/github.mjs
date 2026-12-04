import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

const exec = promisify(execFile);
export function githubTracker(repo) {
  if (!/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(repo)) {
    throw new Error('Expected GitHub owner/repo');
  }
  async function gh(args) {
    const env = {
      GH_HOST: 'github.com',
      GH_PROMPT_DISABLED: '1',
      GH_NO_UPDATE_NOTIFIER: '1',
    };
    for (
      const key of [
        'HOME',
        'PATH',
        'GH_CONFIG_DIR',
        'GH_TOKEN',
        'GITHUB_TOKEN',
        'XDG_CONFIG_HOME',
        'TMPDIR',
      ]
    ) {
      if (process.env[key]) env[key] = process.env[key];
    }
    try {
      return (await exec('gh', args, {
        env,
        timeout: 60000,
        maxBuffer: 4 * 1024 * 1024,
      })).stdout.trim();
    } catch (e) {
      throw new Error('GitHub CLI failed (' + (e.code ?? 'unknown') + ').');
    }
  }
  function issueUrl(value) {
    const url = new URL(value);
    const parts = url.pathname.slice(1).split('/');
    if (
      url.origin !== 'https://github.com' || parts.length !== 4 ||
      parts.slice(0, 2).join('/').toLowerCase() !== repo.toLowerCase() ||
      parts[2] !== 'issues' || !/^[1-9]\d*$/.test(parts[3])
    ) throw new Error('Unexpected GitHub issue URL.');
    return url.origin + url.pathname;
  }
  return {
    repo,
    async find(marker) {
      const query =
        '.[] | select(.pull_request == null and ((.body // "") | contains(' +
        JSON.stringify(marker) + '))) | .html_url';
      const output = await gh([
        'api',
        '--hostname',
        'github.com',
        '--paginate',
        'repos/' + repo + '/issues?state=all&per_page=100',
        '--jq',
        query,
      ]);
      const urls = output ? output.split(/\r?\n/) : [];
      if (urls.length > 1) {
        throw new Error(
          'Multiple GitHub issues match this request.',
        );
      }
      return urls.length ? issueUrl(urls[0]) : null;
    },
    async create(title, body) {
      const dir = await mkdtemp(join(tmpdir(), 'coffee-bean-issue-'));
      try {
        const file = join(dir, 'body.md');
        await writeFile(file, body, { mode: 0o600 });
        return issueUrl(
          await gh([
            'issue',
            'create',
            '--repo',
            'github.com/' + repo,
            '--title',
            title,
            '--body-file',
            file,
          ]),
        );
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}

export const isIssueConfirmation = (text) =>
  /^確認\s*[,，、]?\s*只建\s*issue[.。!！]?$/iu.test(text);

export function createIssueFlow(db, send, tracker, requester, namespace) {
  db.exec(`CREATE TABLE IF NOT EXISTS github_intake (
    root TEXT PRIMARY KEY, repo TEXT NOT NULL, title TEXT NOT NULL, request TEXT NOT NULL,
    accepted TEXT, accepted_at INTEGER NOT NULL DEFAULT 0, summary_key TEXT, summary_sent INTEGER NOT NULL DEFAULT 0,
    confirmed INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, url TEXT);
    CREATE TABLE IF NOT EXISTS github_early_confirmations (
    root TEXT NOT NULL, message_id TEXT NOT NULL, PRIMARY KEY(root,message_id));`);
  if (
    !db.prepare('PRAGMA table_info(github_intake)').all().some((column) =>
      column.name === 'summary_sent_at'
    )
  ) {
    db.exec('ALTER TABLE github_intake ADD COLUMN summary_sent_at INTEGER');
  }
  if (
    !db.prepare('PRAGMA table_info(github_intake)').all().some((column) =>
      column.name === 'summary_message_id'
    )
  ) {
    db.exec('ALTER TABLE github_intake ADD COLUMN summary_message_id TEXT');
  }
  const row = (root) =>
    db.prepare('SELECT * FROM github_intake WHERE root=?').get(root);
  const enabledFor = (user) =>
    Boolean(tracker && requester && user === requester);
  function begin(root, title, request) {
    db.prepare(
      'INSERT OR IGNORE INTO github_intake(root,repo,title,request) VALUES(?,?,?,?)',
    ).run(root, tracker.repo, title, request);
    if (row(root).repo !== tracker.repo) {
      throw new Error('Target repository has changed.');
    }
  }
  async function publish(root, event) {
    const task = row(root);
    if (!task?.confirmed || !task.accepted || task.repo !== tracker.repo) {
      throw new Error('Missing confirmed brief for this repository.');
    }
    const hash = createHash('sha256').update(
      JSON.stringify([namespace, root, task.repo]),
    ).digest('hex');
    const marker = '<!-- coffee-bean-intake ' + hash + ' -->';
    let url = task.url;
    if (!url) {
      url = await tracker.find(marker);
      if (!url) {
        const claim = db.prepare(
          'UPDATE github_intake SET claimed=1 WHERE root=? AND claimed=0 AND url IS NULL',
        ).run(root);
        if (!claim.changes) {
          url = row(root).url || await tracker.find(marker);
          if (!url) return { state: 'pending', url: null };
        } else {
          const body = [
            task.request,
            '',
            '## Acceptance',
            '',
            task.accepted,
            '',
            marker,
          ].join('\n');
          try {
            url = await tracker.create(task.title, body);
          } catch (error) {
            url = await tracker.find(marker);
            if (!url) throw error;
          }
        }
      }
      db.prepare('UPDATE github_intake SET url=? WHERE root=?').run(url, root);
    }
    const receipt = await send(
      root,
      'github-link-' + event,
      'GitHub Issue 已建立：' + url,
    );
    return { ...receipt, url };
  }
  async function answer(root, msg, text) {
    const task = row(root);
    if (!task || !enabledFor(msg.author.userId) || task.repo !== tracker.repo) {
      return;
    }
    if (isIssueConfirmation(text)) {
      const early = db.prepare(
        'SELECT 1 FROM github_early_confirmations WHERE root=? AND message_id=?',
      ).get(root, msg.id);
      if (
        early ||
        (!task.confirmed &&
          (!task.summary_sent || !Number.isFinite(Number(msg.raw.createTime)) ||
            !msg.raw.createTime ||
            !task.summary_sent_at ||
            Number(msg.raw.createTime) <= task.summary_sent_at))
      ) {
        db.prepare(
          'INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)',
        ).run(root, msg.id);
        if (task.summary_sent && !task.summary_sent_at) {
          return send(
            root,
            'github-time-missing-' + msg.id,
            '無法核對先前摘要的發送時間。請重新回覆驗收條件；收到新的摘要後，再回「確認，只建 Issue」。',
          );
        }
        return send(
          root,
          'github-missing-' + msg.id,
          '請先告訴我你希望看到什麼結果，再核對我貼出的 GitHub Issue 摘要。',
        );
      }
      if (!task.confirmed && !task.summary_message_id) {
        db.prepare(
          'INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)',
        ).run(root, msg.id);
        return send(
          root,
          'github-summary-id-missing-' + msg.id,
          '無法核對先前摘要的訊息。請重新回覆驗收條件，收到新的摘要後再確認。',
        );
      }
      const parent = msg.raw.replyToMessageId;
      if (
        !task.confirmed && parent && parent !== root &&
        parent !== task.summary_message_id
      ) {
        db.prepare(
          'INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)',
        ).run(root, msg.id);
        return send(
          root,
          'github-wrong-parent-' + msg.id,
          '這則確認引用的不是最新摘要。請直接回覆最新摘要，或在原討論串不引用其他訊息回「確認，只建 Issue」。',
        );
      }
      db.prepare('UPDATE github_intake SET confirmed=1 WHERE root=?').run(root);
      let result;
      try {
        result = await publish(root, msg.id);
      } catch (error) {
        await send(
          root,
          'github-unverified-' + msg.id,
          '暫時無法核對 GitHub Issue 連結。再次確認時，我會先查找這筆需求。',
        );
        throw error;
      }
      if (result.state === 'pending' && !result.url) {
        await send(
          root,
          'github-pending-' + msg.id,
          'GitHub 開單結果待核對。再次確認會找回同一張 Issue。',
        );
      }
      return result;
    }
    return summarize(root, msg, text);
  }
  // Only a requester message reaches the confirmation branch. A generated brief
  // always goes through this presentation step, even if it contains command text.
  async function summarize(root, msg, text) {
    const task = row(root);
    if (!task || task.confirmed || !enabledFor(msg.author.userId) || task.repo !== tracker.repo) return;
    const key = 'github-summary-' + msg.id;
    const stamp = Number(msg.raw.createTime);
    if (!Number.isFinite(stamp)) return;
    db.prepare(
      'UPDATE github_intake SET accepted=?,accepted_at=?,summary_key=?,summary_sent=0,summary_sent_at=NULL,summary_message_id=NULL WHERE root=? AND confirmed=0 AND (summary_key IS NULL OR accepted_at<? OR (accepted_at=? AND summary_key<?))',
    ).run(text, stamp, key, root, stamp, stamp, key);
    if (row(root).summary_key !== key) return;
    const receipt = await send(
      root,
      key,
      '準備在 ' + tracker.repo + ' 建立 GitHub Issue。\n需求：' + task.request +
        '\n驗收條件：' + text +
        '\n如果正確，請在這裡 @我 回「確認，只建 Issue」。要修改就直接回覆新的驗收條件。',
    );
    if (receipt.state === 'sent') {
      db.prepare(
        'UPDATE github_intake SET summary_sent=1,summary_sent_at=?,summary_message_id=? WHERE root=? AND summary_key=? AND confirmed=0',
      ).run(receipt.sentAt, receipt.messageId, root, key);
    }
  }
  function invalidateSummary(root) {
    db.prepare('UPDATE github_intake SET summary_sent=0,summary_sent_at=NULL,summary_message_id=NULL WHERE root=? AND confirmed=0').run(root);
  }
  return { begin, answer, summarize, invalidateSummary, row, enabledFor };
}
