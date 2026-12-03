import { isAbsolute } from "node:path";
import { createHash } from "node:crypto";

const WORKSPACE_AMBIGUITY =
  "Expected exactly one local Paseo workspace for the isolated checkout.";
const GUIDANCE_EVENT = "implementation-guidance-v1";
const GUIDANCE_TEXT = "如需我實作、驗證並建立 PR，請在此討論串回「開始實作」。";

// The delivery backend is responsible for reconciling its own durable external work.
export function createDeliveryQueue(
  { db, issues, requester, send, receipt, stateDir, backend },
) {
  if (!stateDir) return null;
  if (!isAbsolute(stateDir)) {
    throw new Error("COFFEE_DELIVERY_STATE must be an absolute path.");
  }
  db.exec(`CREATE TABLE IF NOT EXISTS implementation_jobs (
    root TEXT PRIMARY KEY, issue_url TEXT NOT NULL, request TEXT NOT NULL, accepted TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'queued', run_id TEXT, pr_url TEXT, reason TEXT, notified INTEGER NOT NULL DEFAULT 0,
    attempts INTEGER NOT NULL DEFAULT 0, next_at INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS implementation_events (id TEXT PRIMARY KEY);
    CREATE TABLE IF NOT EXISTS implementation_guidance (root TEXT PRIMARY KEY, sent_at INTEGER);`);
  if (
    !db.prepare("PRAGMA table_info(implementation_jobs)").all().some((c) =>
      c.name === "notified"
    )
  ) {
    db.exec(
      "ALTER TABLE implementation_jobs ADD COLUMN notified INTEGER NOT NULL DEFAULT 0",
    );
  }
  const columns = db.prepare("PRAGMA table_info(implementation_jobs)").all();
  if (!columns.some((c) => c.name === "start_notice")) {
    db.exec("ALTER TABLE implementation_jobs ADD COLUMN start_notice TEXT");
  }
  if (!columns.some((c) => c.name === "final_notice")) {
    db.exec(
      "ALTER TABLE implementation_jobs ADD COLUMN final_notice TEXT; UPDATE implementation_jobs SET final_notice='pending' WHERE notified=1",
    );
  }
  if (
    !db.prepare("PRAGMA table_info(implementation_guidance)").all().some((c) =>
      c.name === "state"
    )
  ) {
    db.exec(
      "ALTER TABLE implementation_guidance ADD COLUMN state TEXT NOT NULL DEFAULT 'sent'",
    );
  }
  // Older versions permanently stopped after sending this recoverable notice.
  // Existing jobs are the durable authorization; keep their run and receipts.
  db.prepare(`UPDATE implementation_jobs
    SET state='running', reason=NULL, notified=0, final_notice=NULL, next_at=0
    WHERE state='blocked' AND reason=? AND run_id IS NOT NULL AND trim(run_id)<>''
      AND notified=1 AND final_notice='sent'`).run(WORKSPACE_AMBIGUITY);
  const row = (root) =>
    db.prepare("SELECT * FROM implementation_jobs WHERE root=?").get(root);
  const active = new Map();
  let closed = false;
  function eligible(root) {
    const question = db.prepare("SELECT * FROM intake_questions WHERE root=?")
      .get(root);
    const task = issues.row(root);
    if (
      !question ||
      !["github", "install-demo", "demo"].includes(question.kind) ||
      question.requester !== requester ||
      !issues.enabledFor(requester) || !task?.confirmed || !task.accepted ||
      !task.url ||
      task.repo !== backend.repo
    ) {
      throw new Error(
        "No confirmed GitHub brief for the allowlisted requester.",
      );
    }
    let url;
    try {
      url = new URL(task.url);
    } catch {
      throw new Error("Invalid GitHub issue URL.");
    }
    if (
      url.origin !== "https://github.com" || url.username || url.password ||
      url.search || url.hash ||
      !new RegExp(
        "^/" + task.repo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") +
          "/issues/[1-9]\\d*$",
        "i",
      ).test(url.pathname)
    ) {
      throw new Error("Invalid GitHub issue URL.");
    }
    return task;
  }
  function enqueue(root) {
    const task = eligible(root);
    db.prepare(
      "INSERT OR IGNORE INTO implementation_jobs(root,issue_url,request,accepted) VALUES(?,?,?,?)",
    )
      .run(root, task.url, task.request, task.accepted);
    return row(root);
  }
  function resume(root) {
    const job = row(root);
    if (!job) {
      throw new Error("No previously authorized delivery for this root.");
    }
    if (!job.notified) {
      db.prepare("UPDATE implementation_jobs SET next_at=0 WHERE root=?").run(
        root,
      );
    }
    return row(root);
  }
  async function guidance(root) {
    try {
      eligible(root);
    } catch {
      return;
    }
    recordGuidance(root, await send(root, GUIDANCE_EVENT, GUIDANCE_TEXT));
  }
  function recordGuidance(root, receipt) {
    const timestamp = Number(receipt.sentAt);
    const confirmed = receipt.state === "sent" && Number.isFinite(timestamp) &&
      timestamp > 0;
    if (!["sent", "pending"].includes(receipt.state)) {
      throw new Error("Invalid guidance receipt.");
    }
    db.prepare(
      "INSERT OR IGNORE INTO implementation_guidance(root,sent_at,state) VALUES(?,?,?)",
    )
      .run(root, confirmed ? timestamp : null, confirmed ? "sent" : "pending");
  }
  async function loadGuide(root) {
    const getGuide = () =>
      db.prepare(
        "SELECT sent_at,state FROM implementation_guidance WHERE root=?",
      ).get(root);
    let guide = getGuide();
    if (!guide && receipt(root, GUIDANCE_EVENT)) {
      recordGuidance(root, await send(root, GUIDANCE_EVENT, GUIDANCE_TEXT));
      guide = getGuide();
    }
    return guide;
  }
  async function fromMessage(root, msg) {
    if (msg.text.trim().normalize("NFKC") !== "開始實作") return false;
    // Record rejected and early events too, so a replay cannot acquire authority later.
    if (
      !db.prepare("INSERT OR IGNORE INTO implementation_events VALUES(?)").run(
        msg.id,
      ).changes
    ) return true;
    const timestamp = Number(msg.raw.createTime);
    if (
      msg.author.userId !== requester ||
      !Number.isFinite(timestamp) || timestamp <= 0
    ) return true;
    const guide = await loadGuide(root);
    if (!guide) {
      // For older filed issues, ask for a fresh deliberate command after guidance.
      await guidance(root);
      return true;
    }
    if (guide.state === "pending") {
      await send(
        root,
        "implementation-guidance-pending-v1",
        "先前的實作指引訊息發送狀態待核對，目前尚未開始實作。請聯絡主機管理者人工核對 Lark 訊息紀錄；核對前不會啟動工作。",
      );
      return true;
    }
    if (timestamp <= guide.sent_at) return true;
    try {
      enqueue(root);
    } catch { /* A reserved command cannot change the brief. */ }
    return true;
  }
  function status(root) {
    const job = row(root);
    const guide = job ? null : db.prepare(
      "SELECT state FROM implementation_guidance WHERE root=?",
    ).get(root);
    return job
      ? {
        state: job.state,
        issueUrl: job.issue_url,
        runId: job.run_id,
        prUrl: job.pr_url,
        reason: job.reason,
        startNotification: job.start_notice,
        finalNotification: job.final_notice,
      }
      : (guide?.state === "pending" ||
          (!guide && receipt(root, GUIDANCE_EVENT) === "pending"))
      ? {
        state: "guidance-pending",
        issueUrl: issues.row(root)?.url ?? null,
        guidanceNotification: "pending",
      }
      : null;
  }
  async function startNotice(root) {
    const receipt = await send(
      root,
      "implementation-start-v1",
      "已開始實作，完成審查後會在這裡貼出 PR",
    );
    if (!["sent", "pending"].includes(receipt?.state)) {
      throw new Error("Invalid notification receipt.");
    }
    db.prepare("UPDATE implementation_jobs SET start_notice=? WHERE root=?")
      .run(receipt.state, root);
  }
  async function finalNotice(root, event, text) {
    const receipt = await send(root, event, text);
    if (!["sent", "pending"].includes(receipt?.state)) {
      throw new Error("Invalid notification receipt.");
    }
    db.prepare(
      "UPDATE implementation_jobs SET notified=1,final_notice=? WHERE root=?",
    ).run(receipt.state, root);
  }
  async function advance(root, verified = false) {
    let job = row(root);
    if (!job || closed) return;
    try {
      if (job.state === "review-ready" && !verified) {
        // A previous send may have landed before our queue row was updated.
        const existing = receipt(root, "implementation-pr-v1");
        if (existing) {
          db.prepare(
            "UPDATE implementation_jobs SET notified=1,final_notice=? WHERE root=?",
          ).run(existing, root);
          return;
        }
        // A definitely-unsent message needs fresh PR and reviewed-head evidence.
      } else if (job.state === "review-ready") {
        await finalNotice(
          root,
          "implementation-pr-v1",
          "實作與驗證已完成，PR 已準備好供審查：" + job.pr_url,
        );
        return;
      }
      if (job.state === "blocked") {
        const key = createHash("sha256").update(job.reason).digest("hex").slice(
          0,
          16,
        );
        await finalNotice(
          root,
          "implementation-blocked-" + key,
          "實作暫時受阻：" + job.reason,
        );
        return;
      }
      if (job.state === "running" && job.run_id && !job.start_notice) {
        await startNotice(root);
      }
      const result = await backend.advance({
        root,
        issueUrl: job.issue_url,
        request: job.request,
        accepted: job.accepted,
        ...(job.run_id ? { expectedRunId: job.run_id } : {}),
      });
      if (
        !result ||
        !["running", "review-ready", "blocked"].includes(result.state)
      ) throw new Error("Invalid delivery result.");
      if (
        result.runId != null &&
        (typeof result.runId !== "string" || !result.runId.trim())
      ) throw new Error("Invalid run ID.");
      if (job.run_id && result.runId != null && result.runId !== job.run_id) {
        throw new Error("Delivery backend returned a different run ID.");
      }
      if (result.state === "review-ready") {
        let url;
        try {
          url = new URL(result.prUrl);
        } catch {
          throw new Error("Invalid verified PR URL.");
        }
        const path = "/" + backend.repo + "/pull/";
        if (
          url.origin !== "https://github.com" || url.username || url.password ||
          url.search || url.hash ||
          !url.pathname.toLowerCase().startsWith(path.toLowerCase()) ||
          !/^[1-9]\d*$/.test(url.pathname.slice(path.length))
        ) throw new Error("Invalid verified PR URL.");
      }
      if (
        result.state === "blocked" &&
        (!result.reason || typeof result.reason !== "string")
      ) throw new Error("Missing blocked reason.");
      db.prepare(
        "UPDATE implementation_jobs SET state=?,run_id=COALESCE(?,run_id),pr_url=?,reason=?,attempts=0,next_at=? WHERE root=?",
      )
        .run(
          result.state,
          result.runId ?? null,
          result.prUrl ?? null,
          result.reason ?? null,
          Date.now() + 5000,
          root,
        );
      if (result.state !== "running") {
        await advance(root, result.state === "review-ready");
      } else if (result.runId && !row(root).start_notice) {
        await startNotice(root);
      }
    } catch (error) {
      job = row(root);
      const attempts = job.attempts + 1;
      db.prepare(
        "UPDATE implementation_jobs SET attempts=?,next_at=? WHERE root=?",
      )
        .run(
          attempts,
          Date.now() + Math.min(300000, 1000 * 2 ** Math.min(attempts, 8)),
          root,
        );
      console.error("Delivery reconciliation failed for", root, error.message);
    }
  }
  async function reconcile() {
    if (closed) return;
    const jobs = db.prepare(
      "SELECT root FROM implementation_jobs WHERE notified=0 AND next_at<=? ORDER BY next_at LIMIT 16",
    ).all(Date.now());
    await Promise.all(jobs.map(({ root }) => {
      if (!active.has(root)) {
        const pending = advance(root).finally(() => active.delete(root));
        active.set(root, pending);
      }
      return active.get(root);
    }));
  }
  async function close() {
    closed = true;
    await Promise.allSettled(active.values());
  }
  return { resume, fromMessage, guidance, reconcile, status, close };
}
