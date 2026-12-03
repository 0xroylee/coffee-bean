# Lark intake

Mention Coffee Bean in a Lark group to start a request. It saves the message on a local Board, acknowledges it in the same thread, and asks what success looks like. With GitHub enabled, your confirmation creates an issue and the bot replies with its link.

## Try it in a fresh checkout

Use Node.js 24 with npm. From the root of `skill-mono`, run:

```sh
cd automation/coffee-bean/lark
npm ci
npm test
```

The test runs the Chat SDK and Board against temporary local state. It simulates Lark and GitHub, including a lost reply and a repeated confirmation after restart. You can run it before creating a bot.

## Connect your group

1. Create a custom app in the [Lark Developer Console](https://open.larksuite.com/app). Add the **Bot** capability. Enable `im:message.group_at_msg:readonly` and `im:message:send_as_bot`.
2. Copy the settings file with `cp .env.example .env`. Fill in the app ID, app secret, and group Chat ID. You can find the Chat ID under **… → Settings** in your Lark group. For everyday use, set `COFFEE_LARK_STATE` to an absolute path in a private directory that will survive checkout changes.
3. Run `npm start` and leave it running. Under the app's **Events & Callbacks**, choose **long connection** and subscribe to `im.message.receive_v1`. Publish the app version, complete your organization's approval if prompted, and add the bot to the group. [Lark event setup](https://open.larksuite.com/document/uAjLw4CM/ukTMukTMukTM/event-subscription-guide/event-subscriptions/faq)
4. From the group, select the bot from the `@` menu and send a new message. Open its reply thread to see the receipt and question. Mention the bot in each follow-up so Lark delivers it with the group-mention permission.

To try the full conversation without filing on GitHub, mention the bot with `demo: readme install`. Choose A or B and confirm the summary. You should see a local issue number such as `TEST-1`.

## Connect GitHub and file an issue

1. Sign in with `gh auth login` on the host using an account that can file issues in the target repository.
2. In another terminal in this package, run `node --env-file=.env cli.mjs list`. Find your test request. Set `COFFEE_GITHUB_REQUESTER` in `.env` to its requester open ID (`ou_…`) and `COFFEE_GITHUB_REPO` to `owner/repo`. Restart the listener.
3. Mention the bot in a **new** group message with the task you want to file. In the thread, describe an observable success condition. Check the target repository, request and acceptance condition in the bot's summary.
4. In the same thread, mention the bot and reply **確認，只建 Issue**. The bot returns the GitHub Issue URL. If you quote a summary, quote the latest one. Repeating confirmation reuses that issue.

## Take the issue to a reviewable PR

On the listener host, sign in to the GitHub CLI and the model providers used by [Coffee Bean delivery](../README.md#start-a-task). Keep the local Paseo daemon running. Set `COFFEE_DELIVERY_STATE` to a private, absolute directory outside your checkout, then restart the listener.

1. File the issue in Lark and read the link in the original thread.
2. If you want it implemented, select the bot from the `@` menu in that thread and send **開始實作**. This authorizes a task branch, tests, independent review and opening a PR. Only the original Lark requester can start delivery from chat.
3. Open the PR link the bot returns in that thread. Review the diff and decide whether to merge.

The host keeps a checkout and run record per issue. Restart with the same state directories to resume. Failed reviews follow Coffee Bean's two-fix limit. From the package directory, `node --env-file=.env cli.mjs status ROOT_MESSAGE_ID` shows the issue, delivery state and verified PR URL. An operator who has received explicit implementation approval can run `node --env-file=.env cli.mjs deliver ROOT_MESSAGE_ID` for an already filed issue. Find the root ID with `list`.

Run one listener per group and keep its state directory between restarts. If a GitHub create response goes missing, repeat the confirmation. Coffee Bean looks for the request's identifier in open and closed issues. An unresolved write stays pending for inspection. If a Lark reply receipt goes missing, check the original thread before resending anything.
