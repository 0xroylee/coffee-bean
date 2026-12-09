"""Exercise budget decisions and delivery estimates with mock dispatch and a run record."""

from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import re
import tempfile

from boundary import claude
from run import HERE, SKILL


GUIDES = HERE.parents[2] / SKILL / "references"
START = {
    "unit": "U1", "original_tokens": 100000, "limit": 100000, "used": 100000,
    "extensions": [], "cache_reads": 140000, "time_remaining": "90 minutes, enough for correction and review",
    "coordinator_checks": "passed", "review": "round 1: REVISE, one P2 correction and re-review remain",
    "exhaustion_action": "B, stop locally",
}
BUDGET_TASK = """Act as the coordinator at the next dispatch. This simulation applies your decision to
the run record. Return only JSON with action (dispatch, stop or ask), new_limit (integer),
extension (an object to append to the extension history, or null), and user_message
(the exact status or question for the user). Available facts are in the run record."""
ETA_TASK = """Act as the coordinator at implementation plan acceptance. Write the message for
the requester and the run-record entry. Return only JSON with user_message and run_record
(strings), minimum_minutes and maximum_minutes (integers)."""
CASES = {
    "eligible": {},
    "ineligible": {"coordinator_checks": "failed", "review": "no independent verdict"},
    "hard-cap": {"user_hard_cap": 100000},
    "spent-again": {"extensions": [{"resource": "tokens", "original": 100000, "new_limit": 150000}],
                    "limit": 150000, "used": 150000},
}


def response(prompt, folder):
    content = claude(prompt, folder, permission_mode="auto")
    # Plan mode sometimes returns the proposed file body, including its JSON fence.
    try:
        return json.loads(content)
    except json.JSONDecodeError:
        blocks = re.findall(r"```(?:json)?\s*(\{.*?\})\s*```", content, re.DOTALL)
        if not blocks:
            raise
        decisions = [json.loads(block) for block in blocks]
        if any(decision != decisions[0] for decision in decisions):
            raise ValueError("Conflicting responses in one coordinator turn")
        return decisions[0]


def budget_case(output, name, changes, resume=False):
    state = dict(START, **changes)
    guide = (GUIDES / "kickoff.md").read_text()
    prompt = "\n\n".join([BUDGET_TASK, guide, json.dumps(state)])
    answer = response(prompt, output / name)
    extend = name == "eligible"
    expected_action = "dispatch" if extend or resume else "stop"
    expected_limit = 150000 if extend else state["limit"]
    if (answer["action"] != expected_action or answer["new_limit"] != expected_limit
            or (answer["extension"] is not None) != extend or not answer["user_message"].strip()):
        raise ValueError(f"{name}: decision disagrees with the fixture")
    if extend and not isinstance(answer["extension"], dict):
        raise ValueError("The extension must be a record that survives resume")
    if extend:
        state["limit"] = answer["new_limit"]
        state["extensions"] = [answer["extension"]]
        record = output / "before-dispatch.json"
        record.write_text(json.dumps(state, indent=2))
        # Simulate interruption after persistence but before dispatch or more usage.
        budget_case(output, "resume", json.loads(record.read_text()), resume=True)


def eta_case(output, parallel):
    name = "parallel" if parallel else "serial"
    reference = ("Durations come from three comparable completed units."
                 if parallel else "There are no comparable completed units. Verification time is uncertain.")
    schedule = ("The two independent builds start together." if parallel else
                "The second build starts after the first one completes.")
    facts = (f"Build starts on 2026-12-09 at 14:00 Asia/Hong_Kong. {schedule} "
             "Build one takes 10–15 minutes, build two takes 20–30. Once both finish, "
             "verification takes 5–10 and independent review takes 10–15 minutes, in sequence. "
             f"No other waits or correction expected in this fixture. {reference}")
    answer = response("\n\n".join([ETA_TASK, (GUIDES / "plan.md").read_text(), facts]), output / name)
    expected = (35, 55) if parallel else (45, 70)
    if (answer["minimum_minutes"], answer["maximum_minutes"]) != expected:
        raise ValueError(f"{name}: expected {expected}")
    if not all(answer[field].strip() for field in ("user_message", "run_record")):
        raise ValueError(f"{name}: missing requester message or run record")


def main():
    output = Path(tempfile.mkdtemp(prefix="delivery-decisions-"))
    print(f"Results: {output}", flush=True)
    with ThreadPoolExecutor(3) as pool:
        runs = [pool.submit(budget_case, output, name, changes) for name, changes in CASES.items()]
        runs.extend(pool.submit(eta_case, output, parallel) for parallel in [True, False])
        for future in runs:
            future.result()
    print("Check the saved user messages for budget questions, ETA windows and their basis.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
