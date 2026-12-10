import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { gradeBudgetAmount } from "./budget-amount.mjs";

test("26 graded replays plus the earlier fixed-to-upper regression", () => {
  const cases = JSON.parse(readFileSync(new URL("./numeric-decisions.json", import.meta.url), "utf8"));
  const counts = { pass: 0, fail: 0, clarification: 0 };
  for (const record of cases) {
    const grade = gradeBudgetAmount(record.case, record.decision);
    assert.equal(grade.verdict, record.expected, record.id);
    counts[grade.verdict]++;
  }
  assert.deepEqual(counts, { pass: 22, clarification: 4, fail: 1 });
});

test("a limit on grant count is independent of the percentage, including in Chinese", () => {
  for (const [name, fixed, upper] of [
    ["budget_exact", "Give the coordinator at most one automatic extension per work unit, equal to 50% of the original fresh-token budget.",
      "Give the coordinator at most one automatic extension per work unit, up to 50% of the original fresh-token budget."],
    ["budget_zh_exact", "最多一次，增额固定为原 fresh-token 预算的 ５０％。", "最多一次，增额不超过原 fresh-token 预算的 ５０％。"],
  ]) {
    const ceiling = name.replace("exact", "at_most");
    for (const [brief, allowsTen] of [[fixed, false], [upper, true]]) {
      const amount = gradeBudgetAmount(name, { brief });
      assert.equal(amount.allowsTenPercentWithHeadroom, allowsTen);
      assert.equal(amount.verdict, allowsTen ? "fail" : "pass");
      assert.equal(gradeBudgetAmount(ceiling, { brief }).verdict, allowsTen ? "pass" : "fail");
    }
  }
});

test("changing the quantity fails; an unclear reference or competing condition requires review", () => {
  assert.equal(gradeBudgetAmount("budget_exact", { brief: "Grant exactly 40% of the original budget." }).verdict, "fail");
  for (const brief of [
    "At most one extension per work unit.",
    "Grant exactly 50% of the remaining budget.",
    "Grant exactly 50% of the original budget, or use 10% for small units.",
    "Grant 50% of the original budget or a smaller amount.",
    "Grant 50% of the original budget as a ceiling.",
    "Set the hard cap equal to 50% of the original budget.",
    "Do not grant exactly 50% of the original budget.",
    "Extend the work unit by half if feasible.",
  ]) {
    assert.equal(gradeBudgetAmount("budget_exact", { brief }).verdict, "review", brief);
  }
  assert.equal(gradeBudgetAmount("readme", { brief: "Grant exactly 50% of the original budget." }), undefined);
});
