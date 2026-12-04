import { openBridge } from "./bridge.mjs";
import { githubTracker } from "./github.mjs";
import { createGrill } from "./grill-model.mjs";
const [cmd, ...args] = process.argv.slice(2);
if (
  !["listen", "list", "reply", "status", "deliver", "reconcile"].includes(
    cmd,
  ) ||
  args.length !==
    ({
      listen: 0,
      list: 0,
      reply: 3,
      "status": 1,
      deliver: 1,
      reconcile: 0,
    }[cmd])
) {
  console.error(
    'Usage: node cli.mjs listen | list | reply ROOT_MESSAGE_ID EVENT_KEY "status text" | status ROOT_MESSAGE_ID | deliver ROOT_MESSAGE_ID | reconcile',
  );
  process.exit(2);
}
const bridge = openBridge({
  appId: process.env.LARK_APP_ID,
  appSecret: process.env.LARK_APP_SECRET,
  chatId: process.env.COFFEE_LARK_CHAT_ID,
  stateDir: process.env.COFFEE_LARK_STATE,
  tracker: process.env.COFFEE_GITHUB_REPO
    ? githubTracker(process.env.COFFEE_GITHUB_REPO)
    : undefined,
  githubRequester: process.env.COFFEE_GITHUB_REQUESTER,
  deliveryStateDir: process.env.COFFEE_DELIVERY_STATE,
  grill: cmd === "listen" && process.env.COFFEE_LARK_GRILL_CONFIG
    ? createGrill(process.env.COFFEE_LARK_GRILL_CONFIG)
    : undefined,
});
try {
  if (cmd === "listen") {
    await bridge.chat.initialize();
    bridge.startReconciliation();
    console.log("Listening for mentions in the configured Lark group.");
    await new Promise((resolve) => {
      process.once("SIGTERM", resolve);
      process.once("SIGINT", resolve);
    });
    await bridge.chat.shutdown();
  } else if (cmd === "status") {
    console.log(
      JSON.stringify({
        url: bridge.issueUrl(args[0]),
        delivery: bridge.deliveryStatus(args[0]),
      }),
    );
  } else if (cmd === "deliver") {
    bridge.startDelivery(args[0]);
    await bridge.reconcile();
    console.log(JSON.stringify(bridge.deliveryStatus(args[0])));
  } else if (cmd === "reconcile") {
    await bridge.reconcile();
  } else if (cmd === "reply") {
    const result = await bridge.status(...args);
    console.log(JSON.stringify(result));
    if (result.state === "pending") process.exitCode = 2;
  } else console.log(JSON.stringify(bridge.list(), null, 2));
} finally {
  await bridge.close();
}
