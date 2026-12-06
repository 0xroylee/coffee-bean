import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { Clock, Duration, Effect, Exit, Fiber, Schedule, Scope } from "effect";
import { openDatabase } from "../shared/sqlite.ts";
import { larkRequest } from "./http.ts";
import type { Tracker } from "./github.ts";
import type { Grill } from "./grill-flow.ts";
import type { DeliveryBackend } from "./delivery-queue.ts";
import { board } from "@vercel/board";
import { local } from "@vercel/board/backend-local";
import { Chat } from "chat";
import { createMemoryState } from "@chat-adapter/state-memory";
import { createLarkAdapter } from "@larksuite/vercel-chat-adapter";
import { createIntake } from "./intake.ts";
import { createIssueFlow } from "./github.ts";
import { createDeliveryQueue } from "./delivery-queue.ts";
import { createPaseoDelivery } from "./paseo-delivery.ts";

type BridgeOptions = {
  appId?: string | undefined;
  appSecret?: string | undefined;
  chatId?: string | undefined;
  stateDir?: string | undefined;
  request?: ((request: Request) => Promise<Response>) | undefined;
  channelFactory?:
    | NonNullable<Parameters<typeof createLarkAdapter>[0]>["channelFactory"]
    | undefined;
  tracker?: Tracker | undefined;
  githubRequester?: string | undefined;
  grill?: Grill | undefined;
  deliveryStateDir?: string | undefined;
  deliveryBackend?: DeliveryBackend | undefined;
};

type Incoming = {
  id: string;
  text: string;
  author: { userId: string; isMe: boolean };
  raw: {
    chatType: string;
    rawContentType: string;
    senderIsBot?: boolean | undefined;
    senderType?: string | undefined;
    mentionedBot?: boolean | undefined;
    createTime?: string | number;
    replyToMessageId?: string;
  };
};
type DeliveryRow = {
  body_hash: string;
  claimed: number;
  receipt: string | null;
  sent_at: number | null;
};

const digest = (...fields: unknown[]) =>
  createHash("sha256").update(JSON.stringify(fields)).digest("hex");
export function openBridge(
  {
    appId,
    appSecret,
    chatId,
    stateDir,
    request = fetch,
    channelFactory,
    tracker,
    githubRequester,
    grill,
    deliveryStateDir,
    deliveryBackend,
  }: BridgeOptions,
) {
  if (
    ![appId, appSecret, chatId, stateDir].every((v) =>
      typeof v === "string" && v.trim()
    )
  ) throw new Error("Missing Lark pilot settings.");
  const dir = join(stateDir!, digest(appId, chatId));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const scope = Scope.makeUnsafe();
  try {
    const opened = Effect.runSync(openDatabase(join(dir, "receipts.sqlite")).pipe(
      Scope.provide(scope),
      Effect.match({
        onFailure: (error) => ({ ok: false as const, error }),
        onSuccess: (value) => ({ ok: true as const, value }),
      }),
    ));
    if (!opened.ok) throw opened.error.cause;
    const db = opened.value;
    db.exec(`PRAGMA busy_timeout=5000;
      CREATE TABLE IF NOT EXISTS threads(root TEXT PRIMARY KEY, board_id TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS deliveries(id TEXT PRIMARY KEY, body_hash TEXT NOT NULL, ` +
      `claimed INTEGER NOT NULL DEFAULT 0, receipt TEXT);`);
    if (
      !db.prepare("PRAGMA table_info(deliveries)").all().some((column) =>
        column.name === "sent_at"
      )
    ) {
      db.exec("ALTER TABLE deliveries ADD COLUMN sent_at INTEGER");
    }
    const backend = local({ dir: join(dir, "board") });
    const team = board({ backend });
    const adapter = createLarkAdapter({
      appId: appId!,
      appSecret: appSecret!,
      domain: "lark",
      userName: "CoffeeBean",
      ...(channelFactory ? { channelFactory } : {}),
    });
    const chat = new Chat({
      userName: "CoffeeBean",
      // Queue every requester edit in ingest, including those sent while Pi is answering.
      concurrency: "concurrent",
      adapters: { lark: adapter },
      state: createMemoryState(),
      logger: "error",
    });
    const lookup = (root: string) =>
      (db.prepare("SELECT board_id FROM threads WHERE root=?").get(root) as
        { board_id: string } | undefined)?.board_id;
    const issues = createIssueFlow(
      db,
      status,
      tracker,
      githubRequester,
      digest(appId, chatId),
    );
    const intake = createIntake(db, status, issues, grill);
    const deliveryRepo = tracker?.repo ?? "";
    const queue = deliveryStateDir
      ? createDeliveryQueue({
        db,
        issues,
        requester: githubRequester,
        send: status,
        receipt: (root, event) => {
          const saved = db.prepare(
            "SELECT claimed,receipt FROM deliveries WHERE id=?",
          ).get(
            digest("status", appId, chatId, root, event),
          );
          return saved?.claimed ? (saved.receipt ? "sent" : "pending") : null;
        },
        stateDir: deliveryStateDir,
        backend: deliveryBackend ??
          {
            ...createPaseoDelivery({
              repo: deliveryRepo,
              stateDir: deliveryStateDir,
            }),
            repo: deliveryRepo,
          },
      })
      : null;
    let timer: Fiber.Fiber<void, never> | undefined;
    function startReconciliation() {
      if (!queue || timer) return;
      const tick = () => {
        queue.reconcile().catch((error) =>
          console.error("Delivery tick failed:", error.message)
        );
      };
      const clock = Effect.runSync(Clock.Clock);
      const unrefClock: Clock.Clock = {
        currentTimeMillisUnsafe: () => clock.currentTimeMillisUnsafe(),
        currentTimeMillis: clock.currentTimeMillis,
        currentTimeNanosUnsafe: () => clock.currentTimeNanosUnsafe(),
        currentTimeNanos: clock.currentTimeNanos,
        monotonicTimeNanosUnsafe: () => clock.monotonicTimeNanosUnsafe(),
        monotonicTimeNanos: clock.monotonicTimeNanos,
        sleep: (duration) => Effect.callback<void>((resume) => {
          const handle = setTimeout(() => resume(Effect.void), Duration.toMillis(duration));
          handle.unref();
          return Effect.sync(() => clearTimeout(handle));
        }),
      };
      timer = Effect.runFork(Effect.sync(tick).pipe(
        Effect.repeat(Schedule.spaced("5 seconds")),
        Effect.asVoid,
        Effect.provideService(Clock.Clock, unrefClock),
      ));
    }
    const pending = new Map<string, Promise<void>>();
    function ingest(thread: { id: string }, msg: Incoming) {
      const source = adapter.decodeThreadId(thread.id);
      if (
        source.chatId !== chatId || msg.raw.chatType !== "group" ||
        msg.raw.rawContentType !== "text" ||
        msg.author.isMe || msg.raw.senderIsBot ||
        (msg.raw.senderType && msg.raw.senderType !== "user") || !msg.text.trim()
      ) return;
      const root = source.rootId;
      // Keep a reply behind its root or preceding revision, including their Lark receipts.
      const previous = pending.get(root) ?? Promise.resolve();
      const next = previous.catch(() => {}).then(() => saveMessage(root, msg));
      pending.set(root, next);
      return next.finally(() => {
        if (pending.get(root) === next) pending.delete(root);
      });
    }
    async function saveMessage(root: string, msg: Incoming) {
      const id = digest("message", appId, chatId, msg.id);
      let saved;
      if (root === msg.id && msg.raw.mentionedBot) {
        saved = await team.post("requests", { id, text: msg.text, noSync: true });
        db.prepare("INSERT OR IGNORE INTO threads VALUES(?,?)").run(
          root,
          saved.id,
        );
      } else if (root !== msg.id && lookup(root)) {
        saved = await team.reply(lookup(root)!, {
          id,
          text: msg.text,
          noSync: true,
        });
      }
      if (saved) {
        const receipt = await acknowledge(root, saved.id);
        if (receipt.state === "pending") {
          console.error(
            "Lark acknowledgement has no delivery receipt for Board message",
            saved.id,
          );
        }
        if (root === msg.id) {
          const kind = msg.text.trim().toLowerCase() === "demo: readme install"
            ? "demo"
            : (issues.enabledFor(msg.author.userId) ? "github" : "goal");
          await intake.ask(root, msg.author.userId, kind, msg.text.trim(), msg);
        } else {
          if (queue && await queue.fromMessage(root, msg)) void queue.reconcile();
          else {
            const result = await intake.answer(root, msg);
            if (queue && result?.url && result.state === "sent") {
              await queue.guidance(root);
            }
          }
        }
      }
    }
    chat.onNewMention((thread, message) => ingest(thread, message as unknown as Incoming));
    chat.onNewMessage(/./s, (thread, message) => ingest(thread, message as unknown as Incoming));

    function acknowledge(root: string, boardMessageId: string) {
      const boardRoot = lookup(root);
      if (!boardRoot || !boardMessageId) {
        throw new Error("Unknown Board request or message.");
      }
      const text = boardMessageId === boardRoot
        ? "已收到，已在 Board 建立這項需求。"
        : "已收到，已把補充加進原本的需求。";
      return deliver(
        root,
        digest("received", appId, chatId, root, boardMessageId),
        text,
        false,
      );
    }
    async function status(root: string, event: string, text: string) {
      if (!lookup(root) || !event?.trim() || !text?.trim()) {
        throw new Error("Supply a known root, event key and status text.");
      }
      return deliver(
        root,
        digest("status", appId, chatId, root, event),
        text,
        true,
      );
    }
    // Tokens are fetched before claiming the external write. An auth failure is safe to retry.
    async function deliver(root: string, id: string, text: string, recordOnBoard: boolean) {
      const program = Effect.gen(function* () {
        const hash = digest(text);
        const read = () => db.prepare(
          "SELECT body_hash,claimed,receipt,sent_at FROM deliveries WHERE id=?",
        ).get(id) as DeliveryRow;
        function result(row: DeliveryRow) {
          if (row.body_hash !== hash) {
            throw new Error("This event key already has different text.");
          }
          return row.receipt
            ? { state: "sent", messageId: row.receipt, sentAt: row.sent_at }
            : { state: "pending" };
        }
        db.prepare("INSERT OR IGNORE INTO deliveries(id,body_hash) VALUES(?,?)").run(id, hash);
        const existing = read();
        if (existing.body_hash !== hash || existing.claimed) return result(existing);
        const auth = yield* larkRequest(
          request,
          "https://open.larksuite.com/open-apis/auth/v3/tenant_access_token/internal",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ app_id: appId, app_secret: appSecret }),
          },
          10000,
        ).pipe(Effect.mapError((error) => error.cause));
        const data = yield* Effect.tryPromise({ try: () => auth.json(), catch: (error) => error });
        if (!auth.ok || data.code !== 0 || !data.tenant_access_token) {
          throw new Error("Lark tenant authentication failed.");
        }
        if (recordOnBoard) {
          yield* Effect.tryPromise({
            try: () => team.reply(lookup(root)!, { id, text, noSync: true }),
            catch: (error) => error,
          });
        }
        if (!db.prepare("UPDATE deliveries SET claimed=1 WHERE id=? AND claimed=0")
          .run(id).changes) return result(read());
        yield* larkRequest(
          request,
          "https://open.larksuite.com/open-apis/im/v1/messages/" +
            encodeURIComponent(root) + "/reply",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: "Bearer " + data.tenant_access_token,
            },
            body: JSON.stringify({
              msg_type: "text",
              content: JSON.stringify({ text }),
              reply_in_thread: true,
            }),
          },
          15000,
        ).pipe(
          Effect.flatMap((response) => Effect.tryPromise({
            try: async () => ({ response, ack: await response.json() }),
            catch: (error) => error,
          })),
          Effect.flatMap((delivered) => Effect.sync(() => {
            if (
              delivered.response.ok && delivered.ack.code === 0 &&
              delivered.ack.data?.message_id
            ) {
              const stamp = Number(delivered.ack.data.create_time);
              const sentAt = delivered.ack.data.create_time &&
                  Number.isSafeInteger(stamp) && stamp > 0
                ? stamp
                : null;
              db.prepare("UPDATE deliveries SET receipt=?,sent_at=? WHERE id=?").run(
                delivered.ack.data.message_id,
                sentAt,
                id,
              );
            }
          })),
          // Reply may have landed; keep pending until operator reconciles it.
          Effect.catch(() => Effect.void),
          Effect.catchDefect(() => Effect.void),
        );
        return result(read());
      });
      const outcome = await Effect.runPromise(program.pipe(
        Effect.catchDefect((error) => Effect.fail(error)),
        Effect.match({
          onFailure: (error) => ({ ok: false as const, error }),
          onSuccess: (value) => ({ ok: true as const, value }),
        }),
      ));
      if (!outcome.ok) throw outcome.error;
      return outcome.value;
    }
    return {
      chat,
      adapter,
      team,
      lookup,
      status,
      acknowledge,
      ask: intake.ask,
      issueUrl: (root: string) => issues.row(root)?.url ?? null,
      deliveryStatus: (root: string) => queue?.status(root) ?? null,
      startDelivery: (root: string) => {
        if (!queue) throw new Error("Delivery is not configured.");
        return queue.resume(root);
      },
      reconcile: () => {
        if (!queue) throw new Error("Delivery is not configured.");
        return queue.reconcile();
      },
      startReconciliation,
      list: () =>
        db.prepare(
          "SELECT threads.root,threads.board_id,intake_questions.requester FROM threads " +
            "LEFT JOIN intake_questions USING(root) ORDER BY threads.rowid",
        ).all(),
      async close() {
        if (timer) await Effect.runPromise(Fiber.interrupt(timer));
        await Promise.allSettled(pending.values());
        await queue?.close();
        await backend.close();
        await Effect.runPromise(Scope.close(scope, Exit.void));
      },
    };
  } catch (error) {
    Effect.runSync(Scope.close(scope, Exit.void));
    throw error;
  }
}
