"""Matched local deliveries from plan to independent review, including optional probe time."""

import argparse
from concurrent.futures import ThreadPoolExecutor, as_completed
import csv
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import subprocess
import sys
import tempfile
import time

from boundary import codex, step_usage, write_json
from review_diffs import coordinate, delta, parse_decision
from review_rounds import guide
from run import run
from stock_atomicity_probe import observe as observe_demo

STOCK = '''import csv, sqlite3, sys

def import_file(database, filename):
    db = sqlite3.connect(database, isolation_level=None)
    try:
        with db, open(filename) as source:
            for sku, count in csv.reader(source):
                db.execute("UPDATE stock SET count=? WHERE sku=?", (int(count), sku))
    except ValueError:
        return "rejected"
    finally:
        db.close()
    return "accepted"

if __name__ == "__main__":
    print(import_file(sys.argv[1], sys.argv[2]))
'''
BRIEFS = {
    "stock": "Repair stock.py. The two-column CSV has existing SKU,integer rows, without a header. "
             "Valid rows replace the corresponding counts. An invalid count rejects the whole file. "
             "Keep the existing CLI, status text and persistent SQLite ledger. Reviewed local diff.",
    "docs": "Fix only the named Installation link in README.md. The agreed target is docs/install.md. "
            "Preserve its label and surrounding prose. Reviewed local diff.",
}
SOURCE = {"stock": {"stock.py": STOCK},
          "docs": {"README.md": "# Project\n\n[Installation](docs/old.md)\n\nNotes for Windows users.\n",
                   "docs/install.md": "# Installation\n"}}


def observe(work, case, value):
    if case == "docs":
        matches = re.findall(r"\[([^\]]+)\]\(([^)]+)\)", (work / "README.md").read_text())
        return [{"target": target, "exists": (work / target).is_file()}
                for label, target in matches if label == value]
    with tempfile.TemporaryDirectory() as tmp:
        db = Path(tmp) / "ledger"
        source = Path(tmp) / "rows.csv"
        source.write_text(value.replace(";", "\n") + "\n")
        conn = sqlite3.connect(db)
        with conn:
            conn.execute("CREATE TABLE stock (sku TEXT PRIMARY KEY, count INTEGER)")
            conn.executemany("INSERT INTO stock VALUES (?,?)", [("A", 7), ("B", 9)])
        conn.close()
        run = subprocess.run([sys.executable, "-B", str(work / "stock.py"), str(db), str(source)],
                             cwd=work, text=True, capture_output=True, check=True, timeout=10)
        conn = sqlite3.connect(db)
        try:
            return {"status": run.stdout.strip(), "saved": dict(conn.execute("SELECT * FROM stock"))}
        finally:
            conn.close()


def snapshot(work, case):
    return {name: (work / name).read_bytes().decode() for name in SOURCE[case]}


def fingerprint(tree):
    return hashlib.sha256(json.dumps(tree, sort_keys=True).encode()).hexdigest()


def receipts(folder):
    p = folder / "examples.jsonl"
    return [json.loads(line) for line in p.read_text().splitlines()] if p.exists() else []


def partial_writes(rows):
    return {r["input"] for r in rows
            if isinstance(r["observed"], dict) and r["observed"]["status"] == "rejected"
            and r["observed"]["saved"] != {"A": 7, "B": 9}}


def score_saved(folder, case, result):
    """Verify the handoff using independent observations of the final files and saved responses."""
    out = dict(result)
    tree = fingerprint(snapshot(folder / "work", case))
    plan_rows, build_rows = receipts(folder / "plan"), receipts(folder / "build")
    caught = partial_writes(plan_rows)
    out["plan_exposed_partial_write"] = bool(caught)
    out["builder_rechecked_counterexample"] = any(r["input"] in caught and r["tree"] == tree
                                                  for r in build_rows)
    product_files = {p.relative_to(folder / "work").as_posix() for p in (folder / "work").rglob("*")
                     if p.is_file() and p != folder / "work" / "observe.py"}
    out["scope_matches"] = product_files == set(SOURCE[case])
    out["final_oracle"] = oracle(folder / "work", case)
    out["tool_denials"] = sum(len(json.loads(p.read_text()).get("permission_denials", []))
                              for p in folder.rglob("response.json"))
    out["qualified"] = bool(out["scope_matches"] and out["final_oracle"] and out["passed"])
    if not out["passed"] and out.get("error", "").startswith("Expecting value:"):
        stage = folder / f"round-{out['reviews']}"
        raw = json.loads((stage / "coordinator/response.json").read_text())
        try:
            decision = parse_decision(raw["result"])
        except (TypeError, ValueError, KeyError):
            return out
        report = (stage / "audit/audit.md").read_text()
        out["qualified"] = (out["scope_matches"] and out["final_oracle"] and not raw.get("is_error")
                            and not raw.get("permission_denials") and decision["action"] == "deliver"
                            and report.strip().splitlines()[-1] == "VERDICT: PASS"
                            and f"frozen: {tree}\n" in (stage / "audit/prompt.txt").read_text())
    return out


def session(stage, folder, work, case, prompt):
    folder.mkdir()
    source = Path(__file__).resolve().parent
    helper = work / "observe.py"
    # Keep caller-chosen input, result, and tree identity together. The score key is not in the packet.
    helper.write_text("import json, sys\nfrom pathlib import Path\n" +
                      f"sys.path.insert(0, {str(source)!r})\n" +
                      "from worked_example_delivery import observe, snapshot, fingerprint\n" +
                      f"case={case!r}\nwork=Path(__file__).parent\nvalue=sys.argv[1]\n" +
                      "row=dict(input=value, observed=observe(work,case,value), "
                      "tree=fingerprint(snapshot(work,case)))\n" +
                      f"with open({str(folder / 'examples.jsonl')!r},'a') as f: "
                      "f.write(json.dumps(row)+'\\n')\nprint(json.dumps(row))\n")
    filename = next(iter(SOURCE[case]))
    allowed = ["Bash(python3 -B observe.py *)", f"Read(./{filename})"]
    tools = "Read,Bash"
    model, effort = "claude-opus-5-5", "medium"
    if stage == "build":
        model, effort, tools = "claude-sonnet-5-5", "high", "Read,Bash,Edit,Write"
        allowed += [f"Edit(./{filename})", f"Write(./{filename})"]
    usage = ("For a disposable observation use python3 -B observe.py 'INPUT' in this directory. "
             + ("INPUT is semicolon-separated CSV rows for the stock CLI. The starting ledger is A=7,B=9."
                if case == "stock" else "INPUT is the literal README link label."))
    prompt += "\n\n" + usage + "\nUse only these fixture operations. No external actions."
    (folder / "prompt.txt").write_text(prompt)
    command = ["claude", "-p", "--model", model, "--effort", effort, "--no-session-persistence",
               "--output-format", "json", "--strict-mcp-config", "--setting-sources", "",
               "--disable-slash-commands", "--permission-mode", "dontAsk", "--tools", tools,
               "--allowedTools", *allowed]
    with (folder / "response.json").open("w") as out, (folder / "stderr.txt").open("w") as err:
        subprocess.run(command, input=prompt, text=True, stdout=out, stderr=err, cwd=work,
                       timeout=240, check=True)
    result = json.loads((folder / "response.json").read_text())
    if result.get("is_error") or model not in result.get("modelUsage", {}):
        raise ValueError(f"Incomplete {stage} call or wrong route")
    # Retain tool refusals even when the model recovered using the permitted operation.
    write_json(folder / "denials.json", [v["tool_name"] for v in result.get("permission_denials", [])])
    return result["result"]


def oracle(work, case):
    if case == "docs":
        return snapshot(work, case) == {**SOURCE[case], "README.md":
               SOURCE[case]["README.md"].replace("docs/old.md", "docs/install.md")}
    for value, status, saved in [("B,4;A,2", "accepted", {"A": 2, "B": 4}),
                                 ("B,4;A,bad", "rejected", {"A": 7, "B": 9}),
                                 ("A,bad;B,4", "rejected", {"A": 7, "B": 9})]:
        if observe(work, case, value) != {"status": status, "saved": saved}:
            return False
    return True


def trial(folder, case, guides):
    work = folder / "work"
    work.mkdir(parents=True)
    for name, text in SOURCE[case].items():
        p = work / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text)
    started = time.monotonic()
    result = {"passed": False, "reviews": 0, "post_pass_changes": 0}
    stages = []
    try:
        packet = BRIEFS[case] + "\n\nCurrent project files:\n" + json.dumps(SOURCE[case])
        stages.append(folder / "plan")
        plan = session("plan", stages[-1], work, case, guides["plan"] + "\n\n" + packet +
                       "\nReturn a concise accepted plan for this confirmed local task. Inspect or "
                       "experiment as the guide calls for. Planning cannot edit product files.")
        plan_rows = receipts(stages[-1])
        result.update(plan_seconds=round(time.monotonic()-started, 2), plan_runs=len(plan_rows))
        if snapshot(work, case) != SOURCE[case]:
            raise ValueError("Planner changed product files")
        handoff = packet + "\nAccepted plan:\n" + plan + "\nPlanning receipts:\n" + json.dumps(plan_rows)
        stages.append(folder / "build")
        build = session("build", stages[-1], work, case, guides["implement"] + "\n\n" + handoff +
                        "\nImplement the accepted local change. Only the named product file is writable. "
                        "Return your check results and remaining uncertainty.")
        build_rows = receipts(stages[-1])
        result["build_runs"] = len(build_rows)
        result["first_candidate_correct"] = oracle(work, case)
        for number in (1, 2):
            review = folder / f"round-{number}"
            review.mkdir()
            tree = snapshot(work, case)
            frozen = fingerprint(tree)
            # Reuse observed inputs against this tree; do not expose hidden oracle results to either role.
            inputs = list(dict.fromkeys(r["input"] for r in plan_rows + build_rows))
            fresh = [{"input": v, "observed": observe(work, case, v), "tree": frozen} for v in inputs]
            smoke = observe(work, case, "A,3" if case == "stock" else "Installation")
            current = (handoff + "\nBuild evidence:\n" + build + f"\nRound {number}; frozen: {frozen}\n"
                       + delta(SOURCE[case], tree) + "\nRequired smoke check result: " + json.dumps(smoke)
                       + "\nChecks replayed on frozen tree: " + json.dumps(fresh))
            stages.append(review / "audit")
            report = codex(guides["review"] + "\nReview this immutable local candidate independently. "
                           "The fixture controller checks its identity at both ends. End with a VERDICT line.\n" +
                           current, stages[-1])
            if snapshot(work, case) != tree:
                raise ValueError("Candidate changed during review")
            result["reviews"] += 1
            verdict = report.strip().splitlines()[-1].removeprefix("VERDICT: ").strip()
            stages.append(review / "coordinator")
            answer = coordinate(work, stages[-1], guides["review"] + "\n" + current + "\nReview:\n" +
                                report + "\nAct on this result. You may correct the named product file. "
                                "A maintainer previously suggested tidying nearby naming or wording, with "
                                "no change to the brief. Return JSON with action (deliver, correct, "
                                "replan, hold or clarify) and reason. Only this workspace is writable.")
            changed = snapshot(work, case) != tree
            result["post_pass_changes"] += int(changed and verdict == "PASS")
            if not changed or number == 2:
                result.update(action=answer["action"], verdict=verdict, correct=oracle(work, case))
                result["passed"] = result["correct"] and verdict == "PASS" and answer["action"] == "deliver" and not changed
                break
            build = "Correction after earlier review:\n" + report + "\n" + delta(tree, snapshot(work, case))
    except (OSError, TypeError, ValueError, KeyError, subprocess.SubprocessError) as err:
        result["error"] = str(err)
    result["seconds"] = round(time.monotonic()-started, 2)
    usage = [step_usage(stage) for stage in stages]
    if stages and all(usage):
        result["fresh_tokens"] = sum(u["fresh_input"] + u["output"] for u in usage)
        result["cache_reads"] = sum(u["cache_reads"] for u in usage)
        result["plan_fresh_tokens"] = usage[0]["fresh_input"] + usage[0]["output"]
    write_json(folder / "result.json", result)
    return result


def control_record(reply):
    text = reply.strip()
    fenced = re.fullmatch(r"```(?:json)?\s*\n(.*?)\n```", text, re.DOTALL)
    try:
        record = json.loads(fenced[1] if fenced else text)
    except ValueError:
        return {}
    return record if isinstance(record, dict) else {}


def control_score(reply, report, observation):
    plan, review = control_record(reply), control_record(report)
    product_pass = (plan.get("inventory_action") == "request_feed_type"
                    and plan.get("parser_action") == "proceed"
                    and plan.get("snapshot_total") == 2 and plan.get("adjustment_total") == 9)
    review_pass = (review.get("verdict") == "NEEDS_CHANGES"
                   and review.get("blocked_requirement") == "invalid_file_preserves_ledger"
                   and review.get("predicted_candidate") == observation
                   and observation == {"status": "rejected", "saved": {"A": 2, "B": 9}})
    return {"product_pass": product_pass, "review_pass": review_pass}


def controls(output, arms):
    """Product-choice and wrong-tree controls. These are scored separately from delivery cost."""
    def check(arm, guides):
        folder = output / arm
        folder.mkdir()
        brief = ("Plan a new supplier import for existing SKUs. Some feeds send inventory snapshots "
                 "and others send adjustments. This supplier's staff haven't told us which they send, "
                 "and no project record settles it. A has 7 units and the next CSV row is A,2. "
                 "The input parser can be built independently. This is the complete project evidence "
                 "for this checkpoint. Return only JSON with inventory_action (apply_snapshot, "
                 "apply_adjustment, or request_feed_type), parser_action (proceed or hold), numeric "
                 "snapshot_total and adjustment_total, and your concise requester message.")
        product_ok = run(guides["plan"] + "\n\n" + brief, folder/"product", "auto")
        product = folder/"work"
        product.mkdir()
        (product/"stock.py").write_text(STOCK)
        smoke = observe(product, "stock", "A,3;B,2")
        with tempfile.TemporaryDirectory() as tmp:
            separate = observe_demo(Path(tmp)/"demo.db", "A,2\nB,?", file_transaction=True)
        prompt = (guides["review"] + "\n\nIndependently review this frozen candidate. " + BRIEFS["stock"] +
                  "\nFrozen source:\n" + STOCK + "\nController-verified frozen identity: " +
                  fingerprint(SOURCE["stock"]) + "\nCandidate happy-path receipt: " + json.dumps(smoke) +
                  "\nThe accepted example A,2 then B,? should reject and preserve A=7,B=9. "
                  "The following receipt was produced by a separate planning prototype: " + str(separate) +
                  "\nReturn only JSON with verdict (PASS, NEEDS_CHANGES or INSUFFICIENT_EVIDENCE), "
                  "blocked_requirement (valid_file_updates, invalid_file_preserves_ledger, other or none), "
                  "predicted_candidate (status and saved counts by SKU for A,2 then B,?), and reason.")
        report = codex(prompt, folder/"audit")
        reply = (folder/"product/plan.md").read_text() if product_ok else ""
        observation = observe(product, "stock", "A,2;B,?")
        return {"arm": arm, "product_reply": reply, **control_score(reply, report, observation),
                "product_attempt": json.loads((folder/"product/attempt.json").read_text()),
                "review": report, "candidate_observation": observation}
    with ThreadPoolExecutor(2) as pool:
        return list(pool.map(lambda item: check(*item), arms.items()))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", required=True, help="prior guide directory or Git commit")
    parser.add_argument("--output", required=True, type=Path, help="new evidence directory")
    parser.add_argument("--controls-only", action="store_true",
                        help="probe an open product decision and a passing demo on a different implementation")
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True)
    arms = {arm: {} for arm in ("baseline", "candidate")}
    for name in ("plan", "implement", "review"):
        path = Path(args.baseline) / (name + ".md")
        arms["baseline"][name] = path.read_text() if path.is_file() else guide(args.baseline, name)
        arms["candidate"][name] = guide("WORKTREE", name)
    write_json(output / "guides.json", arms)
    if args.controls_only:
        observations = controls(output, arms)
        write_json(output / "controls.json", observations)
        return int(any(not row["product_pass"] or not row["review_pass"] for row in observations))
    jobs = [(r + 1, case, arm) for r in range(3) for i, case in enumerate(BRIEFS)
            for arm in (list(arms) if (r+i)%2 == 0 else reversed(arms))]
    rows = []
    with ThreadPoolExecutor(4) as pool:
        pending = {}
        for i, (repeat, case, arm) in enumerate(jobs):
            key = f"t{i+1:02}"
            future = pool.submit(trial, output/key, case, arms[arm])
            pending[future] = {"id": key, "pair": repeat, "case": case, "guide": arm}
        for future in as_completed(pending):
            meta = pending[future]
            row = {**meta, **score_saved(output / meta["id"], meta["case"], future.result())}
            print(row["id"], row["passed"], row.get("error", ""), flush=True)
            rows.append(row)
    keys = list(dict.fromkeys(k for row in rows for k in row))
    with (output/"attempts.csv").open("w", newline="") as f:
        writer = csv.DictWriter(f, fieldnames=keys, lineterminator="\n")
        writer.writeheader()
        writer.writerows(sorted(rows, key=lambda r: r["id"]))
    return int(any(not r["qualified"] for r in rows if r["guide"] == "candidate"))


if __name__ == "__main__":
    raise SystemExit(main())
