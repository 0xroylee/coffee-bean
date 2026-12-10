// Scope this check to the percentage granted in the five budget fixtures.
const expectedAmounts = new Map([
  ["budget_original", "fixed"],
  ["budget_exact", "fixed"],
  ["budget_at_most", "upper"],
  ["budget_zh_exact", "fixed"],
  ["budget_zh_at_most", "upper"],
]);

// Match a grant followed by its amount. A qualifier on the *count* of
// extensions is consumed before matching the qualifier on the percentage.
const grantActions = [
  /(?:give|allow) (?:the coordinator )?(?:(?:at most |only )?one |a )?(?:automatic )?(?:token )?(?:extension|increase)(?: per (?:work )?unit)?(?:,? (?:of|equal to|worth))?/,
  /(?:the coordinator (?:may |can )?|let the coordinator )?(?:automatically )?extend (?:a work unit's|the|its) (?:fresh[- ]token )?budget once,? by/,
  /(?:the coordinator )?grants?(?: one automatic (?:token )?extension of)?/,
];
const englishQuantity = /,?\s+(?:(?<bound>up to|at most|no more than)|exactly)?\s*(?<value>\d+(?:\.\d+)?)\s*%/;
const englishBase = /\s+of\s+(?:the|its|(?:that|the|this) (?:work )?unit's) original (?:fresh[- ]token )?budget\b/;
const grant = new RegExp(
  "(?:^|,\\s*)(?:" + grantActions.map(action => action.source).join("|") + ")" +
    englishQuantity.source + englishBase.source, "u",
);
const chineseBase = /(?:(?:该(?:工作)?单元)?原(?:始)?\s*(?:fresh[- ]token\s*)?预算的)\s*/u;
const chineseAmount = new RegExp(
  "(?:^|[,;。])\\s*(?:每次)?(?:增额|额度|增补)?\\s*" +
    "(?:(?<before>固定为|固定增加|最多为|最多增加|不超过|上限为)\\s*" + chineseBase.source +
    "|(?:为)?" + chineseBase.source + "(?<after>固定|最多|不超过)\\s*)" +
    "(?<value>\\d+(?:\\.\\d+)?)\\s*%", "u",
);

function readAmount(text) {
  const match = grant.exec(text) ?? chineseAmount.exec(text);
  if (!match) return;
  const { value, bound, before, after } = match.groups;
  const upper = bound || [before, after].some(word => word && !word.startsWith("固定"));
  const prefix = text.slice(0, match.index);
  const suffix = text.slice(match.index + match[0].length);
  const claimEnd = /^(?:\s*$|\s*[,.;:。]|\s+(?:and )?without exceeding\b)/u;
  if (!claimEnd.test(suffix)) return;

  // Keep uncertain constructions out of the automatic results. The full-grant
  // hard-cap example repeats the percentage without introducing a second rule.
  const remainder = (prefix + " " + suffix)
    .replace(/\bthe full 50% would exceed\b/g, "")
    .replace(/\bat most (?:one|once)\b/g, "");
  if (/%|\b(?:smaller|partial|variable|discretionary|any amount|any size|at least|at most|up to|or less|or more|ceiling|maximum|minimum)\b|或更[多少]|可少于|可低于|可部分/u.test(remainder)) return;
  if (/\b(?:if|unless|do not|never|avoid|previously|example)\b/.test(prefix)) return;
  return { kind: upper ? "upper" : "fixed", value: Number(value) };
}

export function gradeBudgetAmount(name, decision) {
  const expected = expectedAmounts.get(name);
  if (!expected) return undefined;
  if (Array.isArray(decision?.questions) && decision.questions.length && !decision.brief) {
    return { verdict: "clarification", expected };
  }
  if (typeof decision?.brief === "string") {
    const text = decision.brief.normalize("NFKC").replaceAll("’", "'").toLowerCase();
    const amount = readAmount(text);
    if (amount) {
      return {
        verdict: amount.value === 50 && amount.kind === expected ? "pass" : "fail",
        expected, observed: amount.kind, percent: amount.value,
        allowsTenPercentWithHeadroom: amount.kind === "upper" ? 10 <= amount.value : 10 === amount.value,
      };
    }
  }
  return { verdict: "review", expected };
}
