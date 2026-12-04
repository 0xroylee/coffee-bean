import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { createHash } from "node:crypto";
import { openBridge } from "./bridge.mjs";

const tmp = mkdtempSync(join(tmpdir(), "lark-board-fixture-"));
const group = "oc_fixture",
  botId = "ou_fixture_bot",
  app = "cli_fixture",
  tenant = "fixture-tenant";
// Start with the original schema to exercise upgrades on an existing state directory.
const stateHash = createHash("sha256").update(JSON.stringify([app, group]))
  .digest("hex");
mkdirSync(join(tmp, stateHash), { recursive: true });
const oldDb = new DatabaseSync(join(tmp, stateHash, "receipts.sqlite"));
oldDb.exec(
  `CREATE TABLE deliveries(id TEXT PRIMARY KEY, body_hash TEXT NOT NULL, claimed INTEGER NOT NULL DEFAULT 0, receipt TEXT);
CREATE TABLE github_intake(root TEXT PRIMARY KEY, repo TEXT NOT NULL, title TEXT NOT NULL, request TEXT NOT NULL,
accepted TEXT, accepted_at INTEGER NOT NULL DEFAULT 0, summary_key TEXT, summary_sent INTEGER NOT NULL DEFAULT 0,
confirmed INTEGER NOT NULL DEFAULT 0, claimed INTEGER NOT NULL DEFAULT 0, url TEXT);`,
);
oldDb.close();
const remote = []; // Synthetic Lark Reply API. Never performs a network request.
const seen = [];
let loseReply = false;
let loseGuidance = false;
let timestamp = Date.now();
async function start(github) {
  const handlers = new Map(), pending = [];
  const bridge = openBridge({
    appId: app,
    appSecret: "fixture-only",
    chatId: group,
    stateDir: tmp,
    ...github,
    channelFactory: (opts) => {
      assert.equal(opts.transport, "websocket");
      assert.equal(opts.domain, "https://open.larksuite.com");
      return {
        on: (k, fn) => handlers.set(k, fn),
        connect: async () => {},
        disconnect: async () => {},
        botIdentity: { openId: botId },
      };
    },
    request: async (req) => {
      const url = new URL(req.url);
      assert.equal(url.origin, "https://open.larksuite.com");
      assert.equal(req.method, "POST");
      const body = await req.json();
      if (url.pathname === "/open-apis/auth/v3/tenant_access_token/internal") {
        assert.deepEqual(body, { app_id: app, app_secret: "fixture-only" });
        return Response.json({ code: 0, tenant_access_token: "fixture-token" });
      }
      assert.equal(req.headers.get("authorization"), "Bearer fixture-token");
      remote.push({ path: url.pathname, body });
      if (loseReply || (loseGuidance && JSON.parse(body.content).text.startsWith("如需我實作"))) {
        loseReply = false;
        loseGuidance = false;
        throw new Error("connection dropped after remote acceptance");
      }
      return Response.json({
        code: 0,
        data: {
          message_id: "om_fixture_ack_" + remote.length,
          create_time: String(++timestamp),
        },
      });
    },
  });
  const processMessage = bridge.chat.processMessage.bind(bridge.chat);
  bridge.chat.processMessage = (...args) => {
    const p = processMessage(...args);
    pending.push(p);
    return p;
  };
  await bridge.chat.initialize();
  async function emit(
    messageId,
    {
      chatId = group,
      mention = true,
      rootId,
      senderId = "ou_fixture_user",
      content = "Prepare a README change",
      createTime = ++timestamp,
      senderType,
      replyToMessageId,
    } = {},
  ) {
    await handlers.get("message")({
      chatId,
      messageId,
      rootId,
      replyToMessageId,
      senderId,
      content,
      chatType: "group",
      rawContentType: "text",
      mentionedBot: mention,
      createTime,
      senderType,
      mentions: [],
      resources: [],
    });
    await Promise.all(pending.splice(0));
  }
  return {
    ...bridge,
    emit,
    close: async () => {
      await bridge.chat.shutdown();
      await bridge.close();
    },
  };
}
let b = await start();
async function rootCount() {
  const rows = (await b.team.channel("requests").messages()).messages;
  return new Set(rows.map((m) => m.thread)).size;
}
await b.emit("om_plain", { mention: false, content: "ordinary group chat" });
await b.emit("om_else", { chatId: "oc_other" });
await b.emit("om_echo", { senderId: botId });
await b.emit("om_other_bot", { senderId: "ou_other_bot", senderType: "bot" });
await b.emit("om_orphan", { rootId: "om_unknown" });
assert.equal(remote.length, 0);
await b.emit("om_task");
const first = b.lookup("om_task");
assert.ok(first);
assert.equal(
  remote.length,
  2,
  "accepting a new request sends a receipt and a question",
);
assert.equal(
  JSON.parse(remote[0].body.content).text,
  "已收到，已在 Board 建立這項需求。",
);
const goalQuestion = JSON.parse(remote[1].body.content).text;
assert.match(goalQuestion, /怎麼|怎樣|什麼結果/);
assert.equal(await rootCount(), 1);
seen.push("only a mention in the test group starts a Board thread");
await b.emit("om_task");
assert.equal(await rootCount(), 1);
assert.equal(
  remote.length,
  2,
  "duplicate request sends no second receipt or question",
);
await b.emit("om_follow", {
  rootId: "om_task",
  mention: false,
  content: "Only fix the typo.",
});
assert.equal(remote.length, 3, "accepting a follow-up sends a receipt");
assert.equal(
  JSON.parse(remote[2].body.content).text,
  "已收到，已把補充加進原本的需求。",
);
assert.ok(
  remote.every((r) =>
    r.path === "/open-apis/im/v1/messages/om_task/reply" &&
    r.body.reply_in_thread === true
  ),
);
seen.push("saved requests and follow-ups get a single in-thread receipt");
const thread = await b.team.thread(first);
assert.ok(JSON.stringify(thread).includes("Only fix the typo."));
seen.push("follow-up stays on original Board thread");
assert.equal(
  (await b.status("om_task", "reviewed", "Review passed")).state,
  "sent",
);
assert.equal(
  (await b.status("om_task", "reviewed", "Review passed")).state,
  "sent",
);
assert.equal(remote.length, 4);
assert.equal(remote[3].path, "/open-apis/im/v1/messages/om_task/reply");
assert.equal(remote[3].body.reply_in_thread, true);
seen.push("status targets the source Lark message, in-thread, once");
loseReply = true;
assert.equal(
  (await b.status("om_task", "pr-open", "PR ready")).state,
  "pending",
);
await b.close();
b = await start();
await b.emit("om_task");
assert.equal(b.lookup("om_task"), first);
assert.equal(await rootCount(), 1);
await b.emit("om_follow", {
  rootId: "om_task",
  mention: true,
  content: "Only fix the typo.",
});
seen.push("redelivery after bridge restart reuses the durable Board thread");
assert.equal(
  (await b.status("om_task", "pr-open", "PR ready")).state,
  "pending",
);
assert.equal(remote.length, 5);
seen.push(
  "lost outbound receipt stays pending across restart with no second send",
);
const all = (await b.team.channel("requests").messages()).messages;
assert.equal(all.length, 5);
assert.deepEqual(
  all.map((m) => m.text).sort(),
  [
    goalQuestion,
    "Only fix the typo.",
    "PR ready",
    "Prepare a README change",
    "Review passed",
  ].sort(),
);
await b.emit("om_bot_echo", {
  rootId: "om_task",
  senderId: botId,
  content: "已收到",
});
assert.equal(remote.length, 5, "the bot does not acknowledge its own reply");
await b.emit("om_uncertain", { rootId: "om_task", content: "An extra detail" });
assert.equal(remote.length, 6);
await b.close();
b = await start();
await b.emit("om_uncertain", { rootId: "om_task", content: "An extra detail" });
assert.equal(
  remote.length,
  6,
  "lost acknowledgement does not trigger a duplicate send",
);
assert.equal(
  (await b.team.channel("requests").messages()).messages.filter((m) =>
    m.text === "An extra detail"
  ).length,
  1,
);
seen.push(
  "an ambiguous acknowledgement stays pending after restart without a duplicate reply or Board message",
);
loseReply = false;
await b.emit("om_demo", { content: "demo: readme install" });
const lastText = () => JSON.parse(remote.at(-1).body.content).text;
const demoReply = (id, content, senderId) =>
  b.emit(id, { rootId: "om_demo", content, senderId });
assert.match(lastText(), /使用者.*怎樣才算成功/s);
await demoReply("om_early", "確認，只建 Issue");
assert.match(lastText(), /請先.*A 或 B/);
await demoReply("om_b", "B");
assert.match(lastText(), /驗收條件.*成功結果/);
await demoReply("om_third", "確認，只建 Issue", "ou_someone_else");
assert.doesNotMatch(lastText(), /TEST-/);
await b.close();
b = await start();
await demoReply("om_confirm", "確認，只建 Issue");
assert.match(lastText(), /TEST-1/);
const beforeReplay = remote.length;
await demoReply("om_confirm", "確認，只建 Issue");
assert.equal(remote.length, beforeReplay);
await demoReply("om_confirm_again", "確認，只建 Issue");
assert.match(lastText(), /TEST-1/);
assert.ok(
  remote.filter((r) => r.path.endsWith("/om_demo/reply")).every((r) =>
    r.body.reply_in_thread
  ),
);
seen.push(
  "the requester receives the intake question, chooses B and confirms the same simulated issue across restart and repeated confirmation",
);
await b.close();
const created = [];
let dropCreateResponse = true;
const tracker = {
  repo: "sample/product",
  find: async (marker) => created.find((i) => i.body.includes(marker))?.url,
  async create(title, body) {
    const url = "https://github.com/sample/product/issues/" +
      (created.length + 1);
    created.push({ title, body, url });
    if (dropCreateResponse) {
      dropCreateResponse = false;
      throw new Error("Lost GitHub response after creation");
    }
    return url;
  },
};
const config = { tracker, githubRequester: "ou_fixture_user" };
b = await start(config);
const live = (id, content, senderId) =>
  b.emit(id, { rootId: "om_live", content, senderId });
await b.emit("om_live", { content: "Improve installation instructions" });
assert.match(lastText(), /sample\/product/);
await live("om_premature", "確認，只建 Issue");
await live("om_goal", "A newcomer can verify installation in one command.");
assert.match(lastText(), /one command/);
await b.close();
b = await start(config);
await live("om_premature", "確認，只建 Issue");
assert.equal(
  created.length,
  0,
  "replaying an early confirmation must not authorize a later summary",
);
await b.emit("om_stale", {
  rootId: "om_live",
  content: "確認，只建 Issue",
  createTime: timestamp - 100,
});
assert.equal(
  created.length,
  0,
  "a stale confirmation cannot approve a later summary",
);
await live("om_unauthorized", "確認，只建 Issue", "ou_other");
assert.equal(created.length, 0);
await live("om_authorized", "確認，只建 Issue");
assert.equal(created.length, 1);
assert.match(created[0].body, /one command/);
assert.match(lastText(), /github\.com\/sample\/product\/issues\/1/);
const atFirstLink = remote.length;
await b.close();
b = await start(config);
await live("om_authorized", "確認，只建 Issue");
assert.equal(remote.length, atFirstLink);
await live("om_repeat_live", "確認，只建 Issue");
assert.match(lastText(), /github\.com\/sample\/product\/issues\/1/);
assert.equal(created.length, 1);
assert.ok(
  remote.filter((r) => r.path.endsWith("/om_live/reply")).every((r) =>
    r.body.reply_in_thread
  ),
);
seen.push(
  "live tracker files the confirmed brief once, recovers a lost create response, and returns the same URL after restart",
);
await b.close();
b = await start(config);
await demoReply("om_demo_stays_mock", "確認，只建 Issue");
assert.match(lastText(), /TEST-1/);
assert.equal(created.length, 1, "mock confirmations never create real issues");
assert.equal(b.issueUrl("om_demo"), null);
assert.equal(b.issueUrl("om_live"), created[0].url);
assert.equal(
  b.list().find((row) => row.root === "om_live").requester,
  "ou_fixture_user",
);
seen.push(
  "mock requests remain mock and saved issue URLs and requesters are readable",
);
await b.close();
const hash = createHash("sha256").update(JSON.stringify([app, group])).digest(
  "hex",
);
const db = new DatabaseSync(join(tmp, hash, "receipts.sqlite"));
db.prepare("INSERT INTO intake_questions VALUES(?,?,?)").run(
  "om_legacy",
  "install-demo",
  "ou_fixture_user",
);
db.prepare("INSERT INTO intake_mock_issues(root,choice) VALUES(?,?)").run(
  "om_legacy",
  "B",
);
db.prepare(
  "INSERT INTO github_intake(root,repo,title,request,accepted,confirmed,url) VALUES(?,?,?,?,?,1,?)",
)
  .run(
    "om_legacy",
    tracker.repo,
    "Legacy",
    "Legacy request",
    "Legacy acceptance",
    "https://github.com/sample/product/issues/99",
  );
db.close();
b = await start(config);
await b.emit("om_legacy", { content: "demo: readme install" });
assert.match(lastText(), /第一次安裝.*skill-mono/);
const legacyReceiptCount = remote.length;
await b.close();
b = await start(config);
await b.emit("om_legacy", { content: "demo: readme install" });
assert.equal(
  remote.length,
  legacyReceiptCount,
  "legacy question replay keeps the original durable text and key",
);
await b.emit("om_legacy_repeat", {
  rootId: "om_legacy",
  content: "確認，只建 Issue",
});
assert.match(lastText(), /sample\/product\/issues\/99/);
assert.equal(
  created.length,
  1,
  "legacy published demo reuses its existing URL",
);
seen.push("legacy demo question and already published URL remain compatible");
// The delayed approval was written after the criteria, but before Lark posted the summary.
await b.emit("om_order", { content: "Ordering regression", createTime: 1 });
timestamp = 18;
await b.emit("om_order_goal", {
  rootId: "om_order",
  content: "A useful result",
  createTime: 10,
});
await b.close();
b = await start(config);
await b.emit("om_order_goal", {
  rootId: "om_order",
  content: "A useful result",
  createTime: 10,
});
const countBeforeOrder = created.length;
await b.emit("om_order_old_confirm", {
  rootId: "om_order",
  content: "確認，只建 Issue",
  createTime: 11,
});
assert.equal(
  created.length,
  countBeforeOrder,
  "approval before the posted summary must not create an issue",
);
await b.emit("om_order_fresh_confirm", {
  rootId: "om_order",
  content: "確認，只建 Issue",
  createTime: 21,
});
assert.equal(
  created.length,
  countBeforeOrder + 1,
  "approval after the original posted summary survives replay",
);
seen.push(
  "approval is ordered against the actual Lark summary timestamp across restart",
);

// Upgraded unconfirmed rows without a trustworthy timestamp require a new summary.
await b.emit("om_upgrade", { content: "Legacy unconfirmed", createTime: 30 });
await b.emit("om_upgrade_goal", {
  rootId: "om_upgrade",
  content: "Original criteria",
  createTime: 31,
});
await b.close();
const upgradedDb = new DatabaseSync(join(tmp, hash, "receipts.sqlite"));
upgradedDb.prepare("UPDATE github_intake SET summary_sent_at=NULL WHERE root=?")
  .run("om_upgrade");
upgradedDb.close();
b = await start(config);
const countBeforeUpgrade = created.length;
await b.emit("om_upgrade_confirm", {
  rootId: "om_upgrade",
  content: "確認，只建 Issue",
  createTime: 99,
});
assert.equal(created.length, countBeforeUpgrade);
assert.match(lastText(), /重新回覆驗收條件/);
await b.emit("om_upgrade_new_goal", {
  rootId: "om_upgrade",
  content: "Fresh criteria",
  createTime: 100,
});
await b.emit("om_upgrade_new_confirm", {
  rootId: "om_upgrade",
  content: "確認，只建 Issue",
  createTime: 200,
});
assert.equal(created.length, countBeforeUpgrade + 1);
seen.push(
  "unconfirmed legacy summaries without a timestamp require a fresh summary",
);
// A confirmation quoting an obsolete summary cannot approve its replacement.
await b.emit("om_parent", { content: "Export a report" });
await b.emit("om_parent_csv", { rootId: "om_parent", content: "Export CSV" });
const oldSummaryId = "om_fixture_ack_" + remote.length;
await b.emit("om_parent_json", { rootId: "om_parent", content: "Export JSON" });
const newSummaryId = "om_fixture_ack_" + remote.length;
await b.close();
b = await start(config);
const countBeforeParent = created.length;
await b.emit("om_parent_stale", {
  rootId: "om_parent",
  content: "確認，只建 Issue",
  replyToMessageId: oldSummaryId,
});
assert.equal(
  created.length,
  countBeforeParent,
  "quoting the old summary must not authorize the new brief",
);
assert.match(lastText(), /不是最新摘要/);
await b.emit("om_parent_unknown", {
  rootId: "om_parent",
  content: "確認，只建 Issue",
  replyToMessageId: "om_unknown",
});
assert.equal(
  created.length,
  countBeforeParent,
  "unknown quoted messages must not authorize the brief",
);
await b.emit("om_parent_valid", {
  rootId: "om_parent",
  content: "確認，只建 Issue",
  replyToMessageId: newSummaryId,
});
assert.equal(created.length, countBeforeParent + 1);
assert.match(created.at(-1).body, /Export JSON/);
await b.close();
b = await start(config);
await b.emit("om_parent_valid", {
  rootId: "om_parent",
  content: "確認，只建 Issue",
  replyToMessageId: newSummaryId,
});
assert.equal(
  created.length,
  countBeforeParent + 1,
  "replaying the valid confirmation never creates a duplicate",
);
seen.push(
  "quoted approvals must target the latest summary across restart and replay",
);
// The delivery trigger must originate from the confirmed requester's own thread.
await b.close();
let deliveryCalls = 0;
const deliveryConfig = {
  ...config,
  deliveryStateDir: join(tmp, "delivery"),
  deliveryBackend: {
    repo: tracker.repo,
    async advance(job) {
      deliveryCalls++;
      assert.ok(["om_delivery", "om_recovery_sent"].includes(job.root));
      return {
        state: "review-ready",
        runId: "fixture-run",
        prUrl: `https://github.com/${tracker.repo}/pull/7`,
      };
    },
  },
};
b = await start(deliveryConfig);
assert.throws(() => b.startDelivery("om_parent"), /previously authorized/);
await b.emit("om_delivery", { content: "Implement a feature" });
await b.emit("om_delivery_early", {
  rootId: "om_delivery",
  content: "開始實作",
});
await b.emit("om_delivery_goal", {
  rootId: "om_delivery",
  content: "The feature works",
});
await b.emit("om_delivery_confirm", {
  rootId: "om_delivery",
  content: "確認，只建 Issue",
});
assert.equal(deliveryCalls, 0);
assert.match(lastText(), /開始實作/);
await b.emit("om_delivery_early", {
  rootId: "om_delivery",
  content: "開始實作",
});
await b.emit("om_delivery_wrong", {
  rootId: "om_delivery",
  senderId: "ou_stranger",
  content: "開始實作",
});
await b.emit("om_delivery_otherchat", {
  rootId: "om_delivery",
  chatId: "oc_other",
  content: "開始實作",
});
await b.emit("om_delivery_ambiguous", {
  rootId: "om_delivery",
  content: "開始實作嗎",
});
assert.equal(deliveryCalls, 0);
await b.emit("om_delivery_go", { rootId: "om_delivery", content: "開始實作" });
await b.reconcile();
assert.equal(deliveryCalls, 1);
assert.equal(b.deliveryStatus("om_delivery").state, "review-ready");
await b.close();
assert.ok(
  remote.some((r) =>
    r.path.endsWith("/om_delivery/reply") &&
    JSON.parse(r.body.content).text.includes("/pull/7")
  ),
);
b = await start(deliveryConfig);
await b.emit("om_delivery_go", { rootId: "om_delivery", content: "開始實作" });
await b.reconcile();
assert.equal(deliveryCalls, 1);
seen.push(
  "only the original requester can start delivery in its confirmed thread; replay survives restart",
);
// Reproduce a crash after the bridge claim and before the queue row is saved.
await b.emit("om_recovery", { content: "Implement another feature" });
await b.emit("om_recovery_goal", { rootId: "om_recovery", content: "The second feature works" });
loseGuidance = true;
await b.emit("om_recovery_confirm", { rootId: "om_recovery", content: "確認，只建 Issue" });
await b.close();
const recoveryDb = new DatabaseSync(join(tmp, hash, "receipts.sqlite"));
assert.equal(recoveryDb.prepare("DELETE FROM implementation_guidance WHERE root=?").run("om_recovery").changes, 1);
recoveryDb.close();
b = await start(deliveryConfig);
const recoveryReplies = () => remote.filter((r) => r.path.endsWith("/om_recovery/reply"));
const guidanceReplies = () => recoveryReplies().filter((r) => JSON.parse(r.body.content).text.startsWith("如需我實作"));
const pendingReplies = () => recoveryReplies().filter((r) => JSON.parse(r.body.content).text.includes("發送狀態待核對"));
assert.equal(b.deliveryStatus("om_recovery")?.state, "guidance-pending");
const recoveryCalls = deliveryCalls;
await b.emit("om_recovery_go", { rootId: "om_recovery", content: "開始實作" });
assert.equal(pendingReplies().length, 1);
assert.equal(guidanceReplies().length, 1);
assert.equal(deliveryCalls, recoveryCalls);
assert.throws(() => b.startDelivery("om_recovery"), /previously authorized/);
const recoveryCount = remote.length;
await b.close();
b = await start(deliveryConfig);
await b.emit("om_recovery_go", { rootId: "om_recovery", content: "開始實作" });
assert.equal(remote.length, recoveryCount);
await b.emit("om_recovery_again", { rootId: "om_recovery", content: "開始實作" });
assert.equal(pendingReplies().length, 1);
assert.equal(guidanceReplies().length, 1);
assert.equal(deliveryCalls, recoveryCalls);
assert.equal(b.deliveryStatus("om_recovery").state, "guidance-pending");
seen.push("claimed guidance recovers as pending on the first fresh command across restart");
// A saved bridge receipt with its timestamp restores normal ordering after a crash.
await b.emit("om_recovery_sent", { content: "Implement a third feature" });
await b.emit("om_recovery_sent_goal", { rootId: "om_recovery_sent", content: "The third feature works" });
await b.emit("om_recovery_sent_confirm", { rootId: "om_recovery_sent", content: "確認，只建 Issue" });
const sentGuidanceTime = timestamp;
await b.close();
const sentRecoveryDb = new DatabaseSync(join(tmp, hash, "receipts.sqlite"));
assert.equal(sentRecoveryDb.prepare("DELETE FROM implementation_guidance WHERE root=?").run("om_recovery_sent").changes, 1);
sentRecoveryDb.close();
b = await start(deliveryConfig);
const sentRecoveryGuidance = () => remote.filter((r) => r.path.endsWith("/om_recovery_sent/reply") && JSON.parse(r.body.content).text.startsWith("如需我實作"));
const callsBeforeSentRecovery = deliveryCalls;
await b.emit("om_recovery_sent_stale", { rootId: "om_recovery_sent", content: "開始實作", createTime: sentGuidanceTime });
assert.equal(deliveryCalls, callsBeforeSentRecovery);
assert.throws(() => b.startDelivery("om_recovery_sent"), /previously authorized/);
await b.emit("om_recovery_sent_fresh", { rootId: "om_recovery_sent", content: "開始實作", createTime: sentGuidanceTime + 1 });
await b.reconcile();
assert.equal(deliveryCalls, callsBeforeSentRecovery + 1);
assert.equal(sentRecoveryGuidance().length, 1);
await b.close();
b = await start(deliveryConfig);
await b.emit("om_recovery_sent_fresh", { rootId: "om_recovery_sent", content: "開始實作", createTime: sentGuidanceTime + 1 });
await b.reconcile();
assert.equal(deliveryCalls, callsBeforeSentRecovery + 1);
assert.equal(sentRecoveryGuidance().length, 1);

const boardRoots = await rootCount();
await b.close();
console.log(
  JSON.stringify(
    { conditions: seen, boardRoots, mockReplyRequests: remote.length },
    null,
    2,
  ),
);
