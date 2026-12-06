import { createHash } from "node:crypto";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { Data, Effect } from "effect";
import { run } from "../shared/process.ts";

export type Tracker = {
  repo: string;
  find: (marker: string) => string | null | Promise<string | null>;
  create: (title: string, body: string) => string | Promise<string>;
  read?: (number: string) => Promise<IssueSnapshot>;
};
export type IssueSnapshot = { title: string; body: string; open: boolean };

export function issueReference(repo: string, value: string) {
  const short = /^#([1-9]\d*)$/.exec(value);
  const full = /^https:\/\/github\.com\/([^/]+\/[^/]+)\/issues\/([1-9]\d*)$/i.exec(value);
  const number = short?.[1] ?? (full?.[1]?.toLowerCase() === repo.toLowerCase() ? full[2] : null);
  return number ? { number, url: "https://github.com/" + repo + "/issues/" + number } : null;
}
export type Receipt = {
  state: string;
  sentAt?: number | null;
  messageId?: string | null;
  [key: string]: unknown;
};
export type Send = (root: string, event: string, text: string) => Receipt | Promise<Receipt>;
export type Message = {
  id: string;
  author: { userId: string };
  raw: { createTime?: string | number; replyToMessageId?: string };
};
type TaskRow = {
  repo: string;
  title: string;
  request: string;
  accepted: string | null;
  confirmed: number;
  summary_sent: number;
  summary_sent_at: number | null;
  summary_message_id: string | null;
  summary_key: string | null;
  url: string | null;
};
type ExistingIssue = { root: string; source_text: string | null };
class GithubError extends Data.TaggedError("GithubError")<{ message: string; cause: unknown }> {}
const failure = (cause: unknown) => new GithubError({ message: (cause as Error).message, cause });

export function githubTracker(
  repo: string,
  { timeout = 60000 }: { timeout?: number } = {},
): Tracker {
  if (!/^[a-z\d][a-z\d-]*\/[a-z\d_.-]+$/i.test(repo)) {
    throw new Error("Expected GitHub owner/repo");
  }
  const gh = (args: string[]) => {
    const env: NodeJS.ProcessEnv = {
      GH_HOST: "github.com",
      GH_PROMPT_DISABLED: "1",
      GH_NO_UPDATE_NOTIFIER: "1",
    };
    for (const key of [
      "HOME",
      "PATH",
      "GH_CONFIG_DIR",
      "GH_TOKEN",
      "GITHUB_TOKEN",
      "XDG_CONFIG_HOME",
      "TMPDIR",
    ]) {
      if (process.env[key]) env[key] = process.env[key];
    }
    return run("gh", args, { env, timeout, maxBuffer: 4 * 1024 * 1024 }).pipe(
      Effect.map((value) => value.stdout.trim()),
      Effect.mapError((error) => {
        const code = (error.cause as { code?: string | number } | undefined)?.code ?? "unknown";
        return failure(new Error("GitHub CLI failed (" + code + ")."));
      }),
    );
  };
  function issueUrl(value: string) {
    const url = new URL(value);
    const parts = url.pathname.slice(1).split("/");
    if (
      url.origin !== "https://github.com" ||
      parts.length !== 4 ||
      parts.slice(0, 2).join("/").toLowerCase() !== repo.toLowerCase() ||
      parts[2] !== "issues" ||
      !/^[1-9]\d*$/.test(parts[3] ?? "")
    ) {
      throw new Error("Unexpected GitHub issue URL.");
    }
    return url.origin + url.pathname;
  }
  async function execute<A>(program: Effect.Effect<A, GithubError>): Promise<A> {
    const result = await Effect.runPromise(
      program.pipe(
        Effect.match({
          onFailure: (error) => ({ ok: false as const, error }),
          onSuccess: (value) => ({ ok: true as const, value }),
        }),
      ),
    );
    if (!result.ok) throw result.error.cause;
    return result.value;
  }
  return {
    repo,
    read(number) {
      if (!/^[1-9]\d*$/.test(number)) throw new Error("Invalid GitHub issue number.");
      return execute(
        Effect.gen(function* () {
          const output = yield* gh([
            "api",
            "--hostname",
            "github.com",
            "repos/" + repo + "/issues/" + number,
          ]);
          const issue = JSON.parse(output);
          if (
            issue.pull_request ||
            issueUrl(issue.html_url).split("/").at(-1) !== number ||
            typeof issue.title !== "string" ||
            (issue.body != null && typeof issue.body !== "string") ||
            !["open", "closed"].includes(issue.state)
          )
            throw new Error("Invalid GitHub issue response.");
          return { title: issue.title, body: issue.body ?? "", open: issue.state === "open" };
        }),
      );
    },
    find(marker) {
      const query =
        '.[] | select(.pull_request == null and ((.body // "") | contains(' +
        JSON.stringify(marker) +
        "))) | .html_url";
      return execute(
        Effect.gen(function* () {
          const output = yield* gh([
            "api",
            "--hostname",
            "github.com",
            "--paginate",
            "repos/" + repo + "/issues?state=all&per_page=100",
            "--jq",
            query,
          ]);
          const urls = output ? output.split(/\r?\n/) : [];
          if (urls.length > 1)
            return yield* Effect.fail(
              failure(new Error("Multiple GitHub issues match this request.")),
            );
          if (!urls.length) return null;
          return yield* Effect.try({ try: () => issueUrl(urls[0]!), catch: failure });
        }),
      );
    },
    create(title, body) {
      return execute(
        Effect.scoped(
          Effect.gen(function* () {
            const dir = yield* Effect.acquireRelease(
              Effect.tryPromise({
                try: () => mkdtemp(join(tmpdir(), "coffee-bean-issue-")),
                catch: failure,
              }),
              (path) => Effect.promise(() => rm(path, { recursive: true, force: true })),
            );
            const file = join(dir, "body.md");
            yield* Effect.tryPromise({
              try: () => writeFile(file, body, { mode: 0o600 }),
              catch: failure,
            });
            const output = yield* gh([
              "issue",
              "create",
              "--repo",
              "github.com/" + repo,
              "--title",
              title,
              "--body-file",
              file,
            ]);
            return yield* Effect.try({ try: () => issueUrl(output), catch: failure });
          }),
        ),
      );
    },
  };
}

export const isIssueConfirmation = (text: string) =>
  /^確認\s*[,，、]?\s*只建\s*issue[.。!！]?$/iu.test(text);

export function createIssueFlow(
  db: DatabaseSync,
  send: Send,
  tracker: Tracker | undefined,
  requester: string | undefined,
  namespace: string,
) {
  db.exec(
    `CREATE TABLE IF NOT EXISTS github_intake (
    root TEXT PRIMARY KEY, repo TEXT NOT NULL, title TEXT NOT NULL, request TEXT NOT NULL,
    accepted TEXT, accepted_at INTEGER NOT NULL DEFAULT 0, summary_key TEXT, ` +
      `summary_sent INTEGER NOT NULL DEFAULT 0,
    confirmed INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, url TEXT);
    CREATE TABLE IF NOT EXISTS github_existing_issues (
    root TEXT PRIMARY KEY, url TEXT NOT NULL COLLATE NOCASE UNIQUE, source_text TEXT);
    CREATE INDEX IF NOT EXISTS github_intake_by_url ON github_intake(url COLLATE NOCASE);
    CREATE TABLE IF NOT EXISTS github_early_confirmations (
    root TEXT NOT NULL, message_id TEXT NOT NULL, PRIMARY KEY(root,message_id));`,
  );
  if (
    !db
      .prepare("PRAGMA table_info(github_intake)")
      .all()
      .some((column) => column.name === "summary_sent_at")
  ) {
    db.exec("ALTER TABLE github_intake ADD COLUMN summary_sent_at INTEGER");
  }
  if (
    !db
      .prepare("PRAGMA table_info(github_intake)")
      .all()
      .some((column) => column.name === "summary_message_id")
  ) {
    db.exec("ALTER TABLE github_intake ADD COLUMN summary_message_id TEXT");
  }
  const row = (root: string) =>
    db.prepare("SELECT * FROM github_intake WHERE root=?").get(root) as TaskRow | undefined;
  const existing = (root: string) =>
    Boolean(db.prepare("SELECT 1 FROM github_existing_issues WHERE root=?").get(root));
  function findRoot(url: string) {
    const match = db
      .prepare("SELECT root FROM github_intake WHERE url=? COLLATE NOCASE ORDER BY rowid LIMIT 1")
      .get(url) as { root: string } | undefined;
    return match?.root;
  }
  function existingClaim(url: string) {
    return db.prepare("SELECT root,source_text FROM github_existing_issues WHERE url=?").get(url) as
      | ExistingIssue
      | undefined;
  }
  function claimExisting(root: string, url: string, sourceText: string | null = null) {
    db.prepare(
      "INSERT OR IGNORE INTO github_existing_issues(root,url,source_text) VALUES(?,?,?)",
    ).run(root, url, sourceText);
    return existingClaim(url)!;
  }
  function setSnapshot(root: string, url: string, snapshot: IssueSnapshot) {
    const request = [snapshot.title, snapshot.body].join("\n\n");
    const saved = row(root);
    if (saved?.request === request && saved.title === snapshot.title) return false;
    db.exec("BEGIN");
    try {
      db.prepare(`INSERT INTO github_intake(root,repo,title,request,url) VALUES(?,?,?,?,?)
        ON CONFLICT(root) DO UPDATE SET title=excluded.title,request=excluded.request,accepted=NULL,
        accepted_at=0,summary_key=NULL,summary_sent=0,summary_sent_at=NULL,summary_message_id=NULL,
        confirmed=0`).run(root, tracker!.repo, snapshot.title, request, url);
      db.prepare("DELETE FROM grill_turns WHERE root=?").run(root);
      db.prepare("UPDATE grill_threads SET request=? WHERE root=?").run(request, root);
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw error;
    }
    return true;
  }
  const enabledFor = (user: string) => Boolean(tracker && requester && user === requester);
  function begin(root: string, title: string, request: string) {
    db.prepare("INSERT OR IGNORE INTO github_intake(root,repo,title,request) VALUES(?,?,?,?)").run(
      root,
      tracker!.repo,
      title,
      request,
    );
    if (row(root)!.repo !== tracker!.repo) {
      throw new Error("Target repository has changed.");
    }
  }
  const operation = <A>(f: () => A | Promise<A>) =>
    Effect.tryPromise({ try: async () => f(), catch: failure });
  const execute = async <A>(program: Effect.Effect<A, GithubError>): Promise<A> => {
    const result = await Effect.runPromise(
      program.pipe(
        Effect.catchDefect((cause) => Effect.fail(failure(cause))),
        Effect.match({
          onFailure: (error) => ({ ok: false as const, error }),
          onSuccess: (value) => ({ ok: true as const, value }),
        }),
      ),
    );
    if (!result.ok) throw result.error.cause;
    return result.value;
  };
  function issueBody(root: string, task: TaskRow) {
    const hash = createHash("sha256")
      .update(JSON.stringify([namespace, root, task.repo]))
      .digest("hex");
    const marker = "<!-- coffee-bean-intake " + hash + " -->";
    return {
      marker,
      body: [task.request, "", "## Acceptance", "", task.accepted, "", marker].join("\n"),
    };
  }
  function matchesFiled(root: string, snapshot: IssueSnapshot) {
    const task = row(root);
    return Boolean(
      task &&
        snapshot.title === task.title &&
        snapshot.body.trim() === issueBody(root, task).body.trim(),
    );
  }
  function publish(root: string, event: string) {
    return Effect.gen(function* () {
      const task = row(root);
      if (!task?.confirmed || !task.accepted || task.repo !== tracker!.repo) {
        throw new Error("Missing confirmed brief for this repository.");
      }
      const { marker, body } = issueBody(root, task);
      let url = task.url;
      if (!url) {
        url = yield* operation(() => tracker!.find(marker));
        if (!url) {
          const claim = db
            .prepare(
              "UPDATE github_intake SET claimed=1 WHERE root=? AND claimed=0 AND url IS NULL",
            )
            .run(root);
          if (!claim.changes) {
            url = row(root)!.url || (yield* operation(() => tracker!.find(marker)));
            if (!url) return { state: "pending", url: null };
          } else {
            const created = yield* operation(() => tracker!.create(task.title, body)).pipe(
              Effect.match({
                onFailure: (error) => ({ ok: false as const, error }),
                onSuccess: (value) => ({ ok: true as const, value }),
              }),
            );
            if (created.ok) {
              url = created.value;
            } else {
              url = yield* operation(() => tracker!.find(marker));
              if (!url) return yield* Effect.fail(created.error);
            }
          }
        }
        db.prepare("UPDATE github_intake SET url=? WHERE root=?").run(url, root);
      }
      const receipt = yield* operation(() =>
        send(root, "github-link-" + event, "GitHub Issue 已建立：" + url),
      );
      return { ...receipt, url };
    }).pipe(Effect.catchDefect((cause) => Effect.fail(failure(cause))));
  }
  function answerProgram(root: string, msg: Message, text: string) {
    return Effect.gen(function* () {
      const task = row(root);
      if (!task || !enabledFor(msg.author.userId) || task.repo !== tracker!.repo) {
        return;
      }
      if (existing(root) && isIssueConfirmation(text)) {
        return yield* operation(() =>
          send(
            root,
            "existing-already-linked-" + msg.id,
            "此討論串已連結 GitHub Issue。請回「確認需求」儲存摘要，或回「開始實作」。",
          ),
        );
      }
      if (isIssueConfirmation(text)) {
        const early = db
          .prepare("SELECT 1 FROM github_early_confirmations WHERE root=? AND message_id=?")
          .get(root, msg.id);
        if (
          early ||
          (!task.confirmed &&
            (!task.summary_sent ||
              !Number.isFinite(Number(msg.raw.createTime)) ||
              !msg.raw.createTime ||
              !task.summary_sent_at ||
              Number(msg.raw.createTime) <= task.summary_sent_at))
        ) {
          db.prepare("INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)").run(
            root,
            msg.id,
          );
          if (task.summary_sent && !task.summary_sent_at) {
            return yield* operation(() =>
              send(
                root,
                "github-time-missing-" + msg.id,
                "無法核對先前摘要的發送時間。請重新回覆驗收條件；收到新的摘要後，再回「確認，只建 Issue」。",
              ),
            );
          }
          return yield* operation(() =>
            send(
              root,
              "github-missing-" + msg.id,
              "請先告訴我你希望看到什麼結果，再核對我貼出的 GitHub Issue 摘要。",
            ),
          );
        }
        if (!task.confirmed && !task.summary_message_id) {
          db.prepare("INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)").run(
            root,
            msg.id,
          );
          return yield* operation(() =>
            send(
              root,
              "github-summary-id-missing-" + msg.id,
              "無法核對先前摘要的訊息。請重新回覆驗收條件，收到新的摘要後再確認。",
            ),
          );
        }
        const parent = msg.raw.replyToMessageId;
        if (!task.confirmed && parent && parent !== root && parent !== task.summary_message_id) {
          db.prepare("INSERT OR IGNORE INTO github_early_confirmations VALUES(?,?)").run(
            root,
            msg.id,
          );
          return yield* operation(() =>
            send(
              root,
              "github-wrong-parent-" + msg.id,
              "這則確認引用的不是最新摘要。請直接回覆最新摘要，或在原討論串不引用其他訊息回「確認，只建 Issue」。",
            ),
          );
        }
        db.prepare("UPDATE github_intake SET confirmed=1 WHERE root=?").run(root);
        const publication = yield* publish(root, msg.id).pipe(
          Effect.match({
            onFailure: (error) => ({ ok: false as const, error }),
            onSuccess: (value) => ({ ok: true as const, value }),
          }),
        );
        if (!publication.ok) {
          yield* operation(() =>
            send(
              root,
              "github-unverified-" + msg.id,
              "暫時無法核對 GitHub Issue 連結。再次確認時，我會先查找這筆需求。",
            ),
          );
          return yield* Effect.fail(publication.error);
        }
        const result = publication.value;
        if (result.state === "pending" && !result.url) {
          yield* operation(() =>
            send(
              root,
              "github-pending-" + msg.id,
              "GitHub 開單結果待核對。再次確認會找回同一張 Issue。",
            ),
          );
        }
        return result;
      }
      return yield* summarizeProgram(root, msg, text);
    });
  }
  // Only a requester message reaches the confirmation branch. A generated brief
  // always goes through this presentation step, even if it contains command text.
  function summarizeProgram(root: string, msg: Message, text: string) {
    return Effect.gen(function* () {
      const task = row(root);
      const linked = existing(root);
      if (
        !task ||
        (task.confirmed && !linked) ||
        !enabledFor(msg.author.userId) ||
        task.repo !== tracker!.repo
      )
        return;
      const key = "github-summary-" + msg.id;
      const stamp = Number(msg.raw.createTime);
      if (!Number.isFinite(stamp)) return;
      db.prepare(
        "UPDATE github_intake SET accepted=?,accepted_at=?,summary_key=?,s" +
          "ummary_sent=0,summary_sent_at=NULL,summary_message_id=NULL,confirmed=0 WHERE " +
          "root=? AND (confirmed=0 OR ?) AND (summary_key IS NULL OR accepted_at<? " +
          "OR (accepted_at=? AND summary_key<?))",
      ).run(text, stamp, key, root, Number(linked), stamp, stamp, key);
      if (row(root)!.summary_key !== key) return;
      const receipt = yield* operation(() =>
        send(
          root,
          key,
          linked
            ? "GitHub Issue：" +
                task.url +
                "\n需求摘要：\n" +
                text +
                "\n請在這裡 @我 回「確認需求」儲存摘要，或回「開始實作」。"
            : "準備在 " +
                tracker!.repo +
                " 建立 GitHub Issue。\n需求：" +
                task.request +
                "\n驗收條件：" +
                text +
                "\n如果正確，請在這裡 @我 回「確認，只建 Issue」。要修改就直接回覆新的驗收條件。",
        ),
      );
      if (receipt.state === "sent") {
        db.prepare(
          "UPDATE github_intake SET summary_sent=1,summary_sent_at=?,summary" +
            "_message_id=? WHERE root=? AND summary_key=? AND confirmed=0",
        ).run(receipt.sentAt!, receipt.messageId!, root, key);
      }
    });
  }
  function invalidateSummary(root: string) {
    db.prepare(
      "UPDATE github_intake SET summary_sent=0,summary_sent_at=NULL," +
        "summary_message_id=NULL,confirmed=0 WHERE root=? AND (confirmed=0 OR ?)",
    ).run(root, Number(existing(root)));
  }
  function confirmExisting(root: string, msg: Message) {
    const task = row(root);
    const parent = msg.raw.replyToMessageId;
    const stamp = Number(msg.raw.createTime);
    if (
      !existing(root) ||
      !task ||
      !enabledFor(msg.author.userId) ||
      !task.accepted ||
      !task.summary_sent_at ||
      !task.summary_message_id ||
      !Number.isSafeInteger(stamp) ||
      stamp <= task.summary_sent_at ||
      (parent && parent !== root && parent !== task.summary_message_id)
    )
      return false;
    db.prepare("UPDATE github_intake SET confirmed=1 WHERE root=?").run(root);
    return true;
  }
  return {
    begin,
    answer: (root: string, msg: Message, text: string) => execute(answerProgram(root, msg, text)),
    summarize: (root: string, msg: Message, text: string) =>
      execute(summarizeProgram(root, msg, text)),
    invalidateSummary,
    row,
    enabledFor,
    existing,
    findRoot,
    existingClaim,
    claimExisting,
    setSnapshot,
    confirmExisting,
    matchesFiled,
  };
}
