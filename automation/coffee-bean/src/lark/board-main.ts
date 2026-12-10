import { emitKeypressEvents } from "node:readline";
import type { Key } from "node:readline";
import { parseArgs } from "node:util";
import { readProjectConfig, routesForPreview } from "../intake-task/project-blueprint.ts";
import { findProjectBlueprint, projectRoot, readBlueprint } from "./board-blueprint.ts";
import type { Zoom } from "./board-flow.ts";
import { readHerdrSessions } from "./board-herdr.ts";
import { emptyBoard, readBoard } from "./board-view.ts";
import { groupDirectory } from "./state-paths.ts";
import {
  boardFrame,
  clean,
  pages,
  readBoardPolicy,
  snapshot,
  type FlowView,
} from "./board-layout.ts";
import { jobStatePath } from "../workers/runtime.ts";
import { readJobs } from "../workers/store.ts";

const usage = [
  "Usage: board [--scope GROUP_DIRECTORY] [--thread LARK_ROOT_ID] [--blueprint FILE] [--view NAME] [--herdr] [--snapshot]",
  "Views: " + pages.join(", ").toLowerCase() + ". A snapshot with --view prints only that page.",
  "Add --herdr to show matching open Pi sessions on the Workers page (read-only).",
  "With no scope, use COFFEE_LARK_STATE, LARK_APP_ID and COFFEE_LARK_CHAT_ID.",
  "With no settings, display the workflow blueprint. COFFEE_DELIVERY_STATE adds worker evidence.",
  "Blueprint source: --blueprint, COFFEE_BOARD_BLUEPRINT, project .coffee-bean/blueprint.yaml, then bundled.",
  "In Blueprint, +/- zoom, 0 fits, and Shift+arrows pan.",
].join("\n");
function run() {
  const { values } = parseArgs({
    options: {
      scope: { type: "string" },
      thread: { type: "string" },
      blueprint: { type: "string" },
      view: { type: "string" },
      herdr: { type: "boolean" },
      snapshot: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log(usage);
    return;
  }
  const selectedPage = pages.find((page) => page.toLowerCase() === values.view);
  if (values.view !== undefined && !selectedPage)
    throw new Error("Unknown view. Choose " + pages.join(", ").toLowerCase() + ".");
  const { COFFEE_LARK_STATE: state, LARK_APP_ID: app, COFFEE_LARK_CHAT_ID: chat } = process.env;
  let scope = values.scope;
  if (!scope && (state || app || chat)) {
    if (!state || !app || !chat)
      throw new Error("Set all three Lark settings or pass --scope GROUP_DIRECTORY.");
    scope = groupDirectory(state, app, chat);
  }
  const { stdin, stdout } = process;
  const printSnapshot = values.snapshot || !stdin.isTTY || !stdout.isTTY;
  let page = selectedPage ? pages.indexOf(selectedPage) : 0;
  const project = projectRoot(process.cwd());
  const blueprintPath = () =>
    values.blueprint ?? process.env.COFFEE_BOARD_BLUEPRINT ?? findProjectBlueprint(project);
  const preview = () => {
    try {
      return routesForPreview(project ? readProjectConfig(project) : { schemaVersion: 1 });
    } catch (cause) {
      view.notices.push("Project route preview unavailable · " + String(cause));
      return undefined;
    }
  };
  let root = values.thread;
  const load = () => {
    const showHerdr =
      values.herdr && (pages[page] === "Workers" || (printSnapshot && !selectedPage));
    const view = scope
      ? readBoard(scope, root, process.env.COFFEE_DELIVERY_STATE, undefined, showHerdr)
      : emptyBoard();
    if (!scope) view.notices.push("Blueprint only. Supply a group scope to see its threads.");
    if (root && !view.selected) throw new Error("Unknown thread in this group: " + root);
    if (showHerdr) view.herdr = readHerdrSessions(view);
    if (pages[page] === "Workers" || (printSnapshot && !selectedPage)) {
      try {
        const { jobs, notices } = readJobs(jobStatePath());
        view.localJobs = jobs;
        view.notices.push(...notices);
      } catch {
        view.localJobs = [];
        view.notices.push("Local job records unavailable. Saved data was retained.");
      }
    }
    return view;
  };
  let view = load();
  root = view.selected?.root;
  let policy = readBoardPolicy();
  let blueprint = readBlueprint(blueprintPath());
  const flow: FlowView = { zoom: 0, column: 0, routes: preview() };
  let focused: string | undefined;
  if (printSnapshot) {
    console.log(
      snapshot(view, policy, Boolean(values.thread), blueprint, selectedPage, flow.routes),
    );
    return;
  }
  let scroll = 0,
    error = "",
    closed = false;
  const render = () => {
    const frame = boardFrame(
      view,
      policy,
      pages[page]!,
      stdout.columns,
      stdout.rows,
      scroll,
      !process.env.NO_COLOR && process.env.TERM !== "dumb" && stdout.getColorDepth() > 1,
      error,
      blueprint,
      flow,
    );
    scroll = frame.offset;
    if (pages[page] === "Blueprint") {
      flow.column = frame.column;
      focused = frame.focus;
    }
    delete flow.focus;
    stdout.write("\x1b[H" + frame.lines.map((text) => text + "\x1b[K").join("\r\n"));
  };
  const refresh = () => {
    try {
      view = load();
      policy = readBoardPolicy();
      root = view.selected?.root;
      blueprint = readBlueprint(blueprintPath());
      flow.routes = preview();
      error = "";
    } catch (cause) {
      error = "Refresh failed · " + String(cause);
    }
    render();
  };
  const move = (delta: number) => {
    const current = view.threads.findIndex((row) => row.root === root);
    const next = view.threads[Math.max(0, Math.min(view.threads.length - 1, current + delta))];
    if (next && next.root !== root) {
      root = next.root;
      if (page !== 1) scroll = 0;
      refresh();
    }
  };
  const raw = stdin.isRaw;
  function close() {
    if (closed) return;
    closed = true;
    clearInterval(timer);
    stdin.off("keypress", keypress);
    stdout.off("resize", render);
    process.off("SIGTERM", close);
    process.off("SIGINT", close);
    process.off("exit", close);
    stdin.setRawMode(raw);
    stdin.pause();
    stdout.write("\x1b[?25h\x1b[?1049l");
  }
  function keypress(input: string, key: Key) {
    if (key.name === "q" || (key.ctrl && key.name === "c")) {
      close();
      return;
    }
    if (pages[page] === "Blueprint") {
      if (input === "+" || input === "=" || input === "-") {
        const zoom = Math.max(0, Math.min(2, flow.zoom + (input === "-" ? -1 : 1))) as Zoom;
        if (zoom !== flow.zoom) {
          flow.zoom = zoom;
          flow.focus = focused;
          render();
        }
        return;
      }
      if (input === "0") {
        flow.zoom = 0;
        flow.column = 0;
        scroll = 0;
        render();
        return;
      }
      if (key.shift) {
        if (key.name === "left" || key.name === "right") {
          flow.column += key.name === "left" ? -8 : 8;
          render();
          return;
        }
        if (key.name === "up" || key.name === "down") {
          scroll += key.name === "up" ? -3 : 3;
          render();
          return;
        }
      }
    }
    if (key.name === "left" || key.name === "right") {
      move(key.name === "left" ? -1 : 1);
      return;
    }
    if (key.name === "up" || key.name === "down") {
      const delta = key.name === "up" ? -1 : 1;
      if (page === 1) {
        move(delta);
        return;
      }
      scroll += delta;
    } else if (key.name === "r") {
      refresh();
      return;
    } else if (key.name === "tab") {
      page = (page + 1) % pages.length;
      scroll = 0;
    } else if (/^[1-5]$/.test(key.name ?? "")) {
      page = Number(key.name) - 1;
      scroll = 0;
    } else return;
    if (pages[page] === "Workers" && (!view.localJobs || (values.herdr && !view.herdr))) {
      refresh();
      return;
    }
    render();
  }
  emitKeypressEvents(stdin);
  const timer = setInterval(refresh, 3000);
  process.once("exit", close);
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  stdout.on("resize", render);
  stdin.setRawMode(true);
  stdin.on("keypress", keypress);
  stdin.resume();
  stdout.write("\x1b[?1049h\x1b[?25l\x1b[2J");
  render();
}

try {
  run();
} catch (cause) {
  console.error(clean(cause instanceof Error ? cause.message : String(cause)));
  process.exitCode = 1;
}
