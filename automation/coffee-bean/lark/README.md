# Run Coffee Bean in Lark

A group member mentions Coffee Bean to describe a task. With the intake interview enabled, the bot asks about missing product decisions or shows a brief immediately when the task is clear. The configured requester can file a new GitHub issue, clarify an existing issue, or start work on an open issue in the configured repo. Group members can check progress and read reports.

## Install the listener

Use Git, Bun 1.4.4 or newer, and Node.js 24 or newer on the computer that will run the bot. If you already have a checkout, start at the `cd` step with its path.

```sh
git clone https://github.com/0xroylee/skill-mono.git
cd skill-mono/automation/coffee-bean
bun install --frozen-lockfile
```

Run the listener commands below from this directory. For a new installation, create the settings file once. For an existing group, use its current file and state directories so the bot can find earlier requests.

```sh
mkdir -p "$HOME/.config/coffee-bean"
(umask 077 && cp -n lark/.env.example "$HOME/.config/coffee-bean/lark.env")
```

For a Bun-free listener, install its Node dependencies instead: from `automation/coffee-bean`, run `cd lark && npm ci`. Run the Node examples below from `automation/coffee-bean/lark`.

## Connect your group

1. In the [Lark Developer Console](https://open.larksuite.com/app), create a custom app and add the **Bot** capability. Enable `im:message.group_at_msg:readonly`, `im:message:send_as_bot`, `im:resource` to download files and images, and `im:message.group_msg` to receive thread replies without a mention.
2. Edit `~/.config/coffee-bean/lark.env`. Fill in `LARK_APP_ID`, `LARK_APP_SECRET`, and `COFFEE_LARK_CHAT_ID`. Find the chat ID in the group's **… → Settings**. Set `COFFEE_LARK_STATE` to a full, private path outside the checkout. For example, use the output of `echo "$HOME/.local/state/coffee-bean/lark-intake"`.
3. Start the listener and leave this terminal open. Wait for `Listening for mentions in the configured Lark group.`

   ```sh
   bun --env-file="$HOME/.config/coffee-bean/lark.env" src/lark/cli-main.ts listen
   ```

   You can also run `bun --env-file="$HOME/.config/coffee-bean/lark.env" run start`. With the Node-only installation, run `node --env-file="$HOME/.config/coffee-bean/lark.env" cli.mjs listen` from `lark/`.

4. In **Events & Callbacks**, choose **long connection** and subscribe to `im.message.receive_v1`. Publish the app, complete approval if your organization requires it, and add the bot to the group. [Lark event setup](https://open.larksuite.com/document/uAjLw4CM/ukTMukTMukTM/event-subscription-guide/event-subscriptions/faq)
5. In a new group message, select Coffee Bean from the **@** menu and send `demo: readme install`. Open the bot's reply thread. Mention the bot on each reply, choose `A` or `B`, then send **確認，只建 Issue**. A reply such as `TEST-1` confirms the connection using a local test issue.

## Configure the intake interview

To let Coffee Bean ask about the specific task, sign in to your model provider in Pi on the listener host. Check that your Pi CLI supports `--no-tools` and `--no-mcp`. From the package directory, copy the [example settings](grill.example.json).

```sh
cp -n lark/grill.example.json "$HOME/.config/coffee-bean/grill.json"
```

Set `COFFEE_LARK_GRILL_CONFIG` in `lark.env` to the **full path** of that JSON file. Restart the listener. New requests now use the interview. With this setting empty, new requests use the original fixed question. Existing threads keep their original intake flow.

| Setting | What to change |
| --- | --- |
| `focus` | List product decisions that matter to your team, such as eligibility, scope, or what the user sees after a failure. |
| `prompt` or `promptFile` | Add instructions inline or point to a trusted local Markdown file, such as your team's product interview guide. Relative paths start at the JSON file's directory. |
| `maxQuestions` | Set 1, 2, or 3 questions per reply. Clear requests go straight to a brief. |
| `skills` | The bot loads `intake-task`. Add installed, [allowlisted intake skills](../skills/intake-task/references/skill-policy.json) such as `grilling` or `design-automation-flow`. For pinned upstream skills, use `skillCheckouts`, for example `{"pstack":"/path/to/cursor-plugins"}`. |
| `model` | Set a Pi provider/model ID available on this host. The example uses `openai-codex/gpt-6.2-sol`. |

Each model call receives the task, this interview's earlier replies and decisions, and the selected instructions. Tools and MCP are off. Team members can reply with option numbers or their own words, then send **確認需求** to save their own brief on the Board. Only the configured GitHub requester can file an issue from their own thread. If the model is unavailable, reply **重試** in the thread after service returns.

## Send files and rich text

Reply with rich text just as you would with text. In a request thread, the requester can attach `.eml`, `.txt`, `.md`, `.csv`, PDF, and images. The bot acknowledges each file; the next reply's interview reads the attachments. Images go to the model when it accepts images. Images inside an `.eml`, inline or attached, are saved beside the email, named `<email> › <image>`, and count toward the limits below. Other unsupported files are listed by name. Only the original requester's attachments count.

Keep each file within 25 MB and each request within 20 attachments. The bot replies when a file cannot be processed. A file that cannot be downloaded or read is marked **Needs review (需检查)**; a file over a limit is listed as not processed. Originals stay on the host under `COFFEE_LARK_STATE/<group hash>/attachments/` and are never uploaded. The issue includes full extracted text, in comments when the body would exceed GitHub's limit.

Install Poppler for PDF text extraction, for example with `brew install poppler`. Without `pdftotext`, PDFs are marked Needs review. Attachments in a thread linked to an existing issue feed the interview but are not posted to that issue.

## Connect GitHub and file an issue

1. Run `gh auth login` on the listener host with an account that can file issues in the target repo.
2. In a second terminal in the `automation/coffee-bean` directory, run the command below. Find the demo thread's `requester` value. In the settings file, set `COFFEE_GITHUB_REQUESTER` to that value and `COFFEE_GITHUB_REPO` to `owner/repo`.

   ```sh
   bun --env-file="$HOME/.config/coffee-bean/lark.env" src/lark/cli-main.ts list
   ```

3. Restart the listener to load the settings. For a foreground listener, press Ctrl+C and rerun the `listen` command. For a macOS service, use the restart command below.
4. From that requester's Lark account, mention Coffee Bean in a **new group message** with a real task. In its reply thread, mention the bot and describe the result you expect. Read the repo, task, and acceptance condition in the summary. Reply **確認，只建 Issue** to receive the GitHub link. Repeating the confirmation returns the same issue.

## Take the issue to a reviewable PR

On the listener host, [install the delivery skills](../../../README.md#install-on-a-paseo-host), sign in to the model providers, and check that `paseo daemon status` reports a running daemon. The GitHub account needs permission to push a branch and open a PR. Set `COFFEE_DELIVERY_STATE` to a second full, private path in the settings file. If the repo takes feature PRs on a branch other than its default branch, set `COFFEE_GITHUB_BASE` to that branch, for example `integration`. Then restart the listener. A job keeps the base and baseline it started with.

After the issue link and the bot's invitation appear, the original requester can mention Coffee Bean and send **開始實作**. Coffee Bean implements the task, tests it, and gets an independent review. Open the PR link it posts in that thread. If the run ends without a PR, the thread gets its reason once: **等待決定：** when a person owes a decision, or **已結束，未開 PR：** when the run finished.

For an existing issue, mention Coffee Bean in a new group message and send **釐清 #123** or **開始實作 #123**. You can use the full GitHub issue URL in place of `#123`. Reply **確認需求** to save the brief for later, or reply **開始實作** after reviewing the latest brief to start the run. If the issue closes, kickoff stops. If the title or body changes, the bot asks you to check an updated brief.

## Check progress and reports

Mention Coffee Bean with any of these commands in the configured group.

| Command | Result |
| --- | --- |
| `進度` | Check the issue linked to the current thread. |
| `進度 #123` | Check a tracked issue from any thread. You can also use the full GitHub issue URL. |
| `工作清單` | View the queue, including issues awaiting clarification or kickoff and queued, running, or blocked work. |
| `日報` or `週報` | View Coffee Bean activity for the last completed day or Monday–Sunday week, plus the current queue. |

To schedule reports, set `COFFEE_LARK_REPORTS=1` in the listener's settings and restart it. The bot posts daily at 09:00 and weekly on Mondays at 09:05 in Hong Kong time. On restart it catches up the latest missed report of each kind. Existing issues and jobs appear in the queue. Report totals start when the updated listener begins recording activity.

If the log says `Lark report delivery needs reconciliation`, use the cadence, period boundary, and delivery ID in that entry to compare the report with the group's message history. An uncertain send is held across restarts. A verified send completes that period. If you confirm it was never sent and its period is still due, clear the claim for that delivery ID in the private `receipts.sqlite` database with the listener stopped, then restart it. Keep the saved body and delivery ID so the listener retries the same report.

To check progress from the host, use `list` to find the original message's `root` value. Replace `ROOT_MESSAGE_ID` below with that value.

```sh
bun --env-file="$HOME/.config/coffee-bean/lark.env" src/lark/cli-main.ts status ROOT_MESSAGE_ID
```

A completed job shows `review-ready` and its PR URL. If a reply is missing, check the original thread and the saved status. The listener checks outstanding jobs on restart. To check immediately, run `bun --env-file="$HOME/.config/coffee-bean/lark.env" src/lark/cli-main.ts reconcile`. With the Node-only installation, run the same commands from `lark/` using `node --env-file="$HOME/.config/coffee-bean/lark.env" cli.mjs` in place of the Bun entry.

## Run at login on macOS

Run one listener per group. If the `dev.coffeebean.lark` service is already installed, use the commands below to check it and read its log.

```sh
launchctl print "gui/$(id -u)/dev.coffeebean.lark"
tail -n 10 "$HOME/.local/state/coffee-bean/lark-logs/stdout.log"
```

Look for `state = running` and the listening message. Startup errors go to `stderr.log` in the same directory. After changing settings, restart the installed service with this command.

```sh
launchctl kickstart -k "gui/$(id -u)/dev.coffeebean.lark"
```

<details>
<summary>Install the login service on a new Mac</summary>

First verify the foreground listener, then stop it with Ctrl+C. The existing Node plist continues to work with the Node-only installation. From `automation/coffee-bean/lark`, after `npm ci`, run this once with Python 3. Keep the checkout at that path. The service uses the Node and command paths from this terminal.

```sh
python3 - <<'PY'
import os
import plistlib
import shutil
from pathlib import Path

home = Path.home()
package = Path.cwd()
node = shutil.which("node")
settings = home / ".config/coffee-bean/lark.env"
assert node and (package / "cli.mjs").is_file() and settings.is_file()
logs = home / ".local/state/coffee-bean/lark-logs"
logs.mkdir(mode=0o700, parents=True, exist_ok=True)
agent = home / "Library/LaunchAgents/dev.coffeebean.lark.plist"
agent.parent.mkdir(parents=True, exist_ok=True)
with agent.open("xb") as f:
    plistlib.dump(dict(
        Label="dev.coffeebean.lark",
        ProgramArguments=[node, f"--env-file={settings}", str(package / "cli.mjs"), "listen"],
        WorkingDirectory=str(package), EnvironmentVariables={"PATH": os.environ["PATH"]},
        RunAtLoad=True, KeepAlive=True, ThrottleInterval=20,
        StandardOutPath=str(logs / "stdout.log"), StandardErrorPath=str(logs / "stderr.log"),
    ), f)
PY
```

For a Bun-installed checkout, the optional Bun variant uses the package root as `WorkingDirectory` and these `ProgramArguments` in place of the Node arguments:

```python
ProgramArguments=[shutil.which("bun"), f"--env-file={settings}", str(package.parent / "src/lark/cli-main.ts"), "listen"]
```

Here `package` is the `lark` directory used in the script above; set `WorkingDirectory` to `str(package.parent)` and verify `shutil.which("bun")` is not `None`.

Start the service for your macOS account, then check its status above.

```sh
launchctl bootstrap "gui/$(id -u)" "$HOME/Library/LaunchAgents/dev.coffeebean.lark.plist"
```

To stop it for this login, run `launchctl bootout "gui/$(id -u)/dev.coffeebean.lark"`. The same `bootstrap` command starts it again.

</details>

## Develop and test locally

Work in a separate checkout when a listener is running. From the repo root, install the package and run its checks.

```sh
cd automation/coffee-bean
bun install --frozen-lockfile
bun run lint
bun run typecheck
bun test
bun run build
bun run check:bundles
bun run parity
bun run bench
```

`bun run lint` runs Oxlint on the TypeScript source, scripts, and tests. To lint one file, run `bun run lint src/lark/bridge.ts`. To check its formatting with Biome, run `bun run format src/lark/bridge.ts`. Add `--write` to apply the formatting.

A GitHub interview brief includes its proposed run length when you confirm it. With the interview disabled, you can end the acceptance text with `Run length: long` or `Run length: short`. For an unclassified brief, the coordinator checks the route at kickoff before detailed planning. By default, short runs use Sonnet 5.5 and long runs use Opus 5.5 as coordinator.

The tests simulate Lark, GitHub, and Paseo using temporary files. No bot credentials are needed. For a change to the conversation, start with [intake](../src/lark/intake.ts). For retries or PR notifications, start with the [delivery queue](../src/lark/delivery-queue.ts). The [Paseo worker](../src/lark/paseo-delivery.ts) starts or resumes an implementation run. The legacy `.mjs` entry points are generated bundles; edit the TypeScript sources and run `bun run build`. The parity command runs those bundles with Node and removes Bun from the child PATH.

For changes to the shared workflow, run the wider suite from the repo root.

```sh
node --test tests/*.test.mjs
```
