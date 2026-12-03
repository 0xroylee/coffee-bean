import { openBridge } from './bridge.mjs';
import { githubTracker } from './github.mjs';
const [cmd, ...args] = process.argv.slice(2);
if (
  !['listen', 'list', 'reply', 'status'].includes(cmd) ||
  args.length !== ({ listen: 0, list: 0, reply: 3, 'status': 1 }[cmd])
) {
  console.error(
    'Usage: node cli.mjs listen | list | reply ROOT_MESSAGE_ID EVENT_KEY "status text" | status ROOT_MESSAGE_ID',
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
});
try {
  if (cmd === 'listen') {
    await bridge.chat.initialize();
    console.log('Listening for mentions in the configured Lark group.');
    await new Promise((resolve) => {
      process.once('SIGTERM', resolve);
      process.once('SIGINT', resolve);
    });
    await bridge.chat.shutdown();
  } else if (cmd === 'status') {
    console.log(JSON.stringify({ url: bridge.issueUrl(args[0]) }));
  } else if (cmd === 'reply') {
    const result = await bridge.status(...args);
    console.log(JSON.stringify(result));
    if (result.state === 'pending') process.exitCode = 2;
  } else console.log(JSON.stringify(bridge.list(), null, 2));
} finally {
  await bridge.close();
}
