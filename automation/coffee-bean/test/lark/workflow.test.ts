import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { test } from "bun:test";
import { openBridge } from "../../src/lark/bridge.ts";
import { reportPeriod } from "../../src/lark/progress.ts";

const repo = "fixture/product";
const appId = "cli_workflow";
const chatId = "oc_workflow";
const requester = "ou_requester";
const botId = "ou_coffee_bean";
const issueUrl = "https://github.com/" + repo + "/issues/7";
const prUrl = "https://github.com/" + repo + "/pull/8";
const local = (value: string) => Date.parse(value + "+08:00");

function fixture() {
  const dir = mkdtempSync(join(tmpdir(), "lark-workflow-"));
  const stateKey = createHash("sha256")
    .update(JSON.stringify([appId, chatId]))
    .digest("hex");
  const receipts = [] as { text: string; root: string; group: string | null }[];
  let accept = (text: string): Response | undefined => {
    void text;
    return undefined;
  };
  let stamp = 1000;
  let clock = local("2026-12-07T00:00:00");
  async function start(options: Partial<Parameters<typeof openBridge>[0]> = {}) {
    let onMessage: (event: unknown) => void | Promise<void>;
    const pending: Promise<unknown>[] = [];
    const bridge = openBridge({
      appId,
      appSecret: "fixture-secret",
      chatId,
      stateDir: dir,
      now: () => clock,
      ...options,
      channelFactory: () =>
        ({
          on: (name: string, handler: typeof onMessage) => {
            if (name === "message") onMessage = handler;
          },
          connect: async () => {},
          disconnect: async () => {},
          botIdentity: { openId: botId },
        }) as unknown as ReturnType<
          NonNullable<Parameters<typeof openBridge>[0]["channelFactory"]>
        >,
      request: async (request) => {
        const url = new URL(request.url);
        assert.equal(url.origin, "https://open.larksuite.com");
        if (url.pathname.endsWith("/tenant_access_token/internal")) {
          return Response.json({ code: 0, tenant_access_token: "fixture-token" });
        }
        const body = await request.json();
        const text = JSON.parse(body.content).text;
        const group = body.receive_id ?? null;
        if (group) assert.equal(url.searchParams.get("receive_id_type"), "chat_id");
        receipts.push({ text, root: url.pathname.split("/").at(-2)!, group });
        return (
          accept(text) ??
          Response.json({
            code: 0,
            data: { message_id: "om_ack_" + receipts.length, create_time: String(++stamp) },
          })
        );
      },
    });
    const process = bridge.chat.processMessage.bind(bridge.chat);
    bridge.chat.processMessage = (...args) => {
      const result = process(...args);
      pending.push(result);
      return result;
    };
    await bridge.chat.initialize();
    return {
      ...bridge,
      emit: async (
        messageId: string,
        content: string,
        opts: {
          rootId?: string;
          senderId?: string;
          createTime?: number;
          group?: string;
        } = {},
      ) => {
        await onMessage({
          messageId,
          rootId: opts.rootId,
          senderId: opts.senderId ?? requester,
          content,
          chatId: opts.group ?? chatId,
          chatType: "group",
          rawContentType: "text",
          mentionedBot: true,
          createTime: opts.createTime ?? ++stamp,
          mentions: [],
          resources: [],
        });
        await Promise.all(pending.splice(0));
      },
      close: async () => {
        await bridge.chat.shutdown();
        await bridge.close();
      },
    };
  }
  return {
    dir,
    receipts,
    start,
    setClock: (value: number) => {
      clock = value;
    },
    setSend: (fn: typeof accept) => {
      accept = fn;
    },
    db: () => new DatabaseSync(join(dir, stateKey, "receipts.sqlite")),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

test("a Lark requester clarifies and starts one existing issue after rechecking its current brief", async () => {
  const f = fixture();
  let body = "Original requirement";
  let open = true;
  let ready = false;
  let starts = 0;
  let reads = 0;
  const options: Partial<Parameters<typeof openBridge>[0]> = {
    githubRequester: requester,
    tracker: {
      repo,
      read: async (number) => {
        assert.equal(number, "7");
        reads++;
        return { title: "Issue title", body, open };
      },
      find: () => {
        throw new Error("Existing issue must skip the create flow");
      },
      create: () => {
        throw new Error("Existing issue must skip the create flow");
      },
    },
    grill: ({ request, answer }) =>
      request.includes("Original") && !answer
        ? { questions: [{ question: "Which result is expected?", options: ["A row", "A card"] }] }
        : { brief: request + "\nAcceptance: " + (answer ?? "Shows the new result") },
    deliveryStateDir: f.dir,
    deliveryBackend: {
      repo,
      advance: (job) => {
        assert.equal(job.issueUrl, issueUrl);
        assert.equal(job.root, "om_original");
        assert.match(job.accepted, /Changed requirement/);
        if (!job.expectedRunId) starts++;
        return ready
          ? { state: "review-ready", runId: "the-run", prUrl }
          : { state: "running", runId: "the-run" };
      },
    },
  };
  let bot = await f.start(options);
  try {
    await bot.emit("om_unauthorized", "開始實作 #7", { senderId: "other" });
    await bot.emit("om_other_group", "開始實作 #7", { group: "oc_other" });
    await bot.emit("om_invalid", "開始實作 https://github.com/another/repo/issues/7");
    assert.equal(reads, 0);
    assert.equal(bot.list().length, 0);

    await bot.emit("om_original", "釐清 " + issueUrl);
    assert.match(f.receipts.at(-1)!.text, /Which result is expected/);
    await bot.emit("om_progress_before", "進度 #7", { senderId: "other" });
    assert.match(f.receipts.at(-1)!.text, /待釐清/);
    await bot.emit("om_answer", "A card", { rootId: "om_original" });
    assert.match(f.receipts.at(-1)!.text, /Acceptance: A card/);
    await bot.emit("om_save", "確認需求", { rootId: "om_original" });
    assert.match(f.receipts.at(-1)!.text, /已儲存/);
    assert.equal(bot.deliveryStatus("om_original"), null);

    await bot.emit("om_guest_start", "開始實作", { rootId: "om_original", senderId: "other" });
    assert.equal(starts, 0);
    open = false;
    await bot.emit("om_closed", "開始實作", { rootId: "om_original" });
    assert.match(f.receipts.at(-1)!.text, /已關閉/);
    assert.equal(starts, 0);
    open = true;
    body = "Changed requirement";
    await bot.emit("om_stale", "開始實作", { rootId: "om_original" });
    assert.match(f.receipts.at(-1)!.text, /Changed requirement/);
    assert.equal(starts, 0);

    await bot.close();
    bot = await f.start(options);
    await bot.emit("om_stale", "開始實作", { rootId: "om_original" });
    assert.equal(starts, 0, "replayed approval cannot start the refreshed brief");
    await Promise.all([
      bot.emit("om_start", "開始實作", { rootId: "om_original" }),
      bot.emit("om_duplicate", "開始實作 #7"),
    ]);
    await bot.reconcile();
    assert.equal(starts, 1);
    assert.equal(bot.deliveryStatus("om_original")?.state, "running");
    assert.equal(bot.list().length, 1);
    await bot.emit("om_queue", "工作清單", { senderId: "other" });
    assert.match(f.receipts.at(-1)!.text, /實作中/);
    await bot.emit("om_new_link", "進度 #7", { senderId: "other" });
    const readsAfterStart = reads;
    ready = true;
    const db = f.db();
    try {
      bot.startDelivery("om_original");
      await bot.reconcile();
      await bot.reconcile();
      assert.equal(bot.deliveryStatus("om_original")?.state, "review-ready");
      await bot.emit("om_progress_thread", "進度", { rootId: "om_original", senderId: "other" });
      assert.match(f.receipts.at(-1)!.text, /PR 已就緒/);
      assert.ok(f.receipts.at(-1)!.text.includes(prUrl));
      assert.equal(
        f.receipts.filter(
          ({ text, root }) => root === "om_original" && text.startsWith("實作與驗證已完成"),
        ).length,
        1,
      );
      assert.equal(reads, readsAfterStart, "read commands use the saved state");
      assert.equal(f.receipts.filter(({ root }) => root === "om_new_link").length, 1);
      assert.deepEqual(
        db
          .prepare("SELECT kind FROM issue_activity ORDER BY id")
          .all()
          .map((event) => event.kind),
        ["linked", "started", "review-ready"],
      );
      db.exec("UPDATE implementation_jobs SET state='invalid-local-value'");
      await bot.emit("om_unreadable", "進度 #7", { senderId: "other" });
      assert.match(f.receipts.at(-1)!.text, /Needs review/);
      assert.ok(f.receipts.at(-1)!.text.includes(issueUrl));
      assert.doesNotMatch(f.receipts.at(-1)!.text, /invalid-local-value/);
    } finally {
      db.close();
    }
  } finally {
    await bot.close();
    f.cleanup();
  }
});

test("Hong Kong reporting periods use half-open days and Monday weeks", () => {
  const monday = local("2026-12-07T00:00:00");
  assert.deepEqual(reportPeriod("daily", monday), {
    start: local("2026-12-06T00:00:00"),
    end: monday,
    due: local("2026-12-07T09:00:00"),
  });
  assert.deepEqual(reportPeriod("weekly", monday), {
    start: local("2026-11-30T00:00:00"),
    end: monday,
    due: local("2026-12-07T09:05:00"),
  });
  assert.equal(
    reportPeriod("daily", local("2026-12-07T08:59:59"), true).end,
    local("2026-12-06T00:00:00"),
  );
  assert.equal(reportPeriod("daily", local("2026-12-07T09:00:00"), true).end, monday);
  assert.equal(
    reportPeriod("weekly", local("2026-12-07T09:04:59"), true).end,
    local("2026-11-30T00:00:00"),
  );
  assert.equal(reportPeriod("weekly", local("2026-12-07T09:05:00"), true).end, monday);
});

test("a fresh kickoff restores a reserved issue's original thread after interrupted setup", async () => {
  const f = fixture();
  const options = {
    githubRequester: requester,
    tracker: {
      repo,
      read: async () => ({ title: "Saved issue", body: "Requirement", open: true }),
      find: () => null,
      create: () => issueUrl,
    },
  };
  let bot = await f.start(options);
  try {
    const db = f.db();
    db.prepare("INSERT INTO github_existing_issues(root,url,source_text) VALUES(?,?,?)").run(
      "om_interrupted",
      issueUrl,
      "釐清 #7",
    );
    db.close();
    await bot.close();
    bot = await f.start(options);
    await bot.emit("om_new_attempt", "開始實作 #7");
    assert.deepEqual(
      bot.list().map((thread) => thread.root),
      ["om_interrupted"],
    );
    assert.ok(
      f.receipts.some(
        ({ root, text }) => root === "om_interrupted" && text.includes("Saved issue"),
      ),
    );
    await bot.emit("om_acceptance", "Shows the expected result", { rootId: "om_interrupted" });
    await bot.emit("om_confirm", "確認需求", { rootId: "om_interrupted" });
    assert.match(f.receipts.at(-1)!.text, /已儲存/);
  } finally {
    await bot.close();
    f.cleanup();
  }
});

test("a changed bot-filed issue gets a fresh fixed question when the interview is disabled", async () => {
  const f = fixture();
  let title = "";
  let body = "";
  let created = 0;
  let started = 0;
  const bot = await f.start({
    githubRequester: requester,
    tracker: {
      repo,
      read: async () => ({ title, body, open: true }),
      find: () => null,
      create: (newTitle, newBody) => {
        title = newTitle;
        body = newBody;
        created++;
        return issueUrl;
      },
    },
    deliveryStateDir: f.dir,
    deliveryBackend: {
      repo,
      advance: ({ accepted }) => {
        assert.equal(accepted, "Shows a replacement row");
        started++;
        return { state: "review-ready", runId: "confirmed-run", prUrl };
      },
    },
  });
  try {
    await bot.emit("om_new_issue", "Add a row to the report");
    await bot.emit("om_original_acceptance", "Shows a new row", { rootId: "om_new_issue" });
    await bot.emit("om_file", "確認，只建 Issue", { rootId: "om_new_issue" });
    assert.equal(created, 1);
    body = "Use a replacement row instead";
    await bot.emit("om_stale_filed", "開始實作", { rootId: "om_new_issue" });
    assert.match(f.receipts.at(-1)!.text, /正在釐清 GitHub Issue/);
    assert.equal(started, 0);
    await bot.emit("om_replacement", "Shows a replacement row", { rootId: "om_new_issue" });
    await bot.emit("om_fresh_filed", "開始實作", { rootId: "om_new_issue" });
    await bot.reconcile();
    assert.equal(started, 1);
    assert.equal(created, 1);
    assert.equal(bot.deliveryStatus("om_new_issue")?.prUrl, prUrl);
  } finally {
    await bot.close();
    f.cleanup();
  }
});

test("report schedules catch up once, retry a rejection, and hold a lost receipt across restart", async () => {
  const f = fixture();
  const options = {
    reportsEnabled: true,
    tracker: { repo, find: () => null, create: () => issueUrl },
  };
  let bot = await f.start(options);
  try {
    await bot.postDueReports();
    assert.equal(f.receipts.length, 0);
    await bot.emit("om_on_demand", "週報", { senderId: "other" });
    assert.match(f.receipts.at(-1)!.text, /週報 2026-11-30 至 2026-12-06/);
    assert.match(f.receipts.at(-1)!.text, /開始實作（0）/);
    const db = f.db();
    try {
      const add = db.prepare(
        "INSERT INTO issue_activity(occurred_at,kind,issue_url,pr_url) VALUES(?,?,?,?)",
      );
      add.run(local("2026-11-29T23:59:59"), "filed", issueUrl, null);
      add.run(local("2026-11-30T00:00:00"), "linked", issueUrl, null);
      add.run(local("2026-12-06T23:59:59"), "started", issueUrl, null);
      add.run(local("2026-12-07T00:00:00"), "review-ready", issueUrl, prUrl);
      await bot.emit("om_boundary", "週報", { senderId: "other" });
      const text = f.receipts.at(-1)!.text;
      assert.match(text, /建立 Issue（0）/);
      assert.match(text, /接收既有 Issue（1）/);
      assert.match(text, /開始實作（1）/);
      assert.match(text, /PR 已就緒（0）/);
      assert.ok(text.includes(issueUrl));
      assert.ok(!text.includes(prUrl));
    } finally {
      db.close();
    }
    assert.equal(bot.list().length, 0);
    await bot.close();
    f.setClock(local("2026-12-15T09:05:00"));
    const rejections = [
      new Response("", { status: 429 }),
      Response.json({ code: 230020 }, { status: 400 }),
    ];
    f.setSend((text) => {
      if (text.startsWith("週報")) throw new Error("fixture lost receipt after remote acceptance");
      return rejections.shift();
    });
    bot = await f.start(options);
    await bot.postDueReports();
    const reportPosts = () => f.receipts.filter(({ group }) => group === chatId);
    assert.equal(reportPosts().length, 2);
    assert.ok(reportPosts().some(({ text }) => text.startsWith("日報 2026-12-14")));
    assert.ok(reportPosts().some(({ text }) => text.startsWith("週報 2026-12-07 至 2026-12-13")));
    await bot.close();
    bot = await f.start(options);
    await bot.postDueReports();
    await bot.postDueReports();
    await bot.postDueReports();
    assert.equal(reportPosts().filter(({ text }) => text.startsWith("週報")).length, 1);
    assert.equal(reportPosts().filter(({ text }) => text.startsWith("日報")).length, 3);
  } finally {
    await bot.close();
    f.cleanup();
  }
});
