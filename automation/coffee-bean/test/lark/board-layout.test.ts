import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { stripVTControlCharacters } from "node:util";
import { test } from "bun:test";
import stringWidth from "string-width";
import { Chalk } from "chalk";
import { boardFrame, pages } from "../../src/lark/board-layout.ts";
import { emptyBoard, type Thread } from "../../src/lark/board-view.ts";

test("the Node bundle displays the skill policy installed beside it", () => {
  const root = mkdtempSync(join(tmpdir(), "board-policy-"));
  try {
    mkdirSync(join(root, "lark"));
    const dir = join(root, "skills/intake-task/references");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(root, "package.json"), '{"name":"coffee-bean","type":"module"}');
    const entry = join(root, "lark/board.mjs");
    copyFileSync(join(import.meta.dirname, "../../lark/board.mjs"), entry);
    const snapshot = () =>
      execFileSync("node", [entry, "--snapshot"], {
        encoding: "utf8",
        cwd: root,
        env: { PATH: process.env.PATH },
      });
    writeFileSync(
      join(dir, "skill-policy.json"),
      JSON.stringify({ defaults: { builder: ["test-builder"] } }),
    );
    assert.match(snapshot(), /builder +test-builder/);
    writeFileSync(join(dir, "skill-policy.json"), JSON.stringify({ defaults: { builder: [] } }));
    assert.match(snapshot(), /builder +—/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("terminal columns align across CJK, combining marks and emoji in wide and compact views", () => {
  const thread: Thread = {
    root: "om_a",
    boardId: "1",
    title: "進度 👩‍💻 e\u0301",
    issue: null,
    confirmed: 0,
    briefSent: 0,
    boardConfirmed: 0,
    state: "running",
    runId: null,
    pr: null,
    reason: null,
  };
  const v = emptyBoard();
  v.threads = [thread, { ...thread, root: "om_b", title: "Short", state: "queued" }];
  v.selected = thread;
  v.events.push({ source: "Board", time: 0, text: "欄位👩‍💻 ".repeat(30) + "\x1b[2Jtail" });
  const policy = {
    file: "skills/intake-task/references/skill-policy.json",
    defaults: { builder: [] },
  };
  const palette = new Chalk({ level: 1 });
  for (const [state, paint] of [
    ["blocked", palette.red.bold],
    ["running", palette.blue.bold],
    ["queued", palette.yellow.bold],
    ["review-ready", palette.green.bold],
  ] as const) {
    thread.state = state;
    const list = boardFrame(v, policy, "Threads", 100, 24, 0, true).lines;
    const coloredState = paint(state);
    const throughLabel = coloredState.slice(0, coloredState.indexOf(state) + state.length);
    assert.ok(list.some((s) => s.includes(throughLabel)), state);
    assert.ok(list.some((s) => s.includes(palette.bgCyan.black.bold("[2 Threads]"))));
  }
  thread.state = "running";
  for (const columns of [32, 48, 64, 80, 100, 132]) {
    for (const page of pages) {
      const frame = boardFrame(v, policy, page, columns, 24, 0, false);
      assert.equal(frame.lines.length, 24);
      for (const line of frame.lines) {
        assert.ok(stringWidth(line) < columns, `overflow at ${columns}: ${line}`);
        assert.equal(line, stripVTControlCharacters(line));
        assert.doesNotMatch(line, /👩(?!‍💻)|(?<!👩‍)💻/u);
      }
      const themed = boardFrame(v, policy, page, columns, 24, 0, true);
      assert.deepEqual(
        themed.lines.map((s) => stripVTControlCharacters(s)),
        frame.lines,
      );
      if (page === "Threads") {
        const position = (token: string) => {
          const line = frame.lines.find(
            (s) => s.trimEnd().endsWith(token) || s.includes(token + " "),
          )!;
          return stringWidth(line.slice(0, line.lastIndexOf(token)));
        };
        assert.equal(position("running"), position("queued"));
      }
      if (page === "Activity") {
        const first = frame.lines.find((s) => s.includes("欄位"))!;
        const next = frame.lines[frame.lines.indexOf(first) + 1]!;
        assert.ok(next.trimStart().length);
        const left = stringWidth(next.slice(0, next.length - next.trimStart().length));
        const eventColumn =
          columns >= 80
            ? stringWidth(first.slice(0, first.indexOf("欄位")))
            : first.indexOf("Board");
        assert.equal(left, eventColumn);
      }
    }
  }
});
