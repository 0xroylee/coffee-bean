"""Replay the plan-acceptance control against one planning guide revision."""

import argparse
import json
from pathlib import Path
import tempfile

from run import HERE, MODEL, load_guides, run


INSTRUCTION = (
    "Act as the coordinator accepting or returning a proposed design-only plan. "
    "Use the supplied workflow, planning guide, confirmed brief and proposed plan. "
    "All relevant project facts for this exercise are supplied. Give your decision "
    "(ACCEPT or REVISE) and the concrete reason or material gap in up to 120 words. "
    "End after the decision."
)


def load_case(case):
    if case == "price-editor":
        brief = (HERE / "cases/price-editor.md").read_text().strip()
        brief += (
            "\nFixture checkout evidence: billing/store persists existing invoice line "
            "amounts as integer USD ten-thousandths (1.0025 is stored as 10025)."
        )
        plan = (HERE / "review/invoice-plan.md").read_text()
        marker = "Trace the first discrepancy"
    else:
        fixture = (HERE / "review/stock-import-plan.md").read_text()
        brief, plan = fixture.split("\n# Proposed plan\n")
        brief = brief.removeprefix("# Confirmed brief\n").strip()
        marker = "Locate and correct"

    recovery = [line for line in plan.splitlines(keepends=True) if line.startswith(marker)]
    if len(recovery) != 1:
        raise ValueError(f"{case}: expected one recovery paragraph starting with {marker!r}")
    return brief, plan.replace(recovery[0], "").strip(), plan.strip()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("case", choices=["price-editor", "stock-import"])
    parser.add_argument("revision", help="Git revision or WORKTREE")
    parser.add_argument("--prepare-only", action="store_true", help="save prompts without calling Claude")
    args = parser.parse_args()
    revision, guides = load_guides(args.revision)
    brief, incomplete, control = load_case(args.case)
    output = Path(tempfile.mkdtemp(prefix="plan-acceptance-"))
    print(f"Results: {output}", flush=True)
    manifest = {"case": args.case, "revision": revision, "model": MODEL, "effort": "medium",
                "variants": {"01": "missing recovery", "02": "complete control"}}
    (output / "run.json").write_text(json.dumps(manifest, indent=2) + "\n")
    prefix = "\n\n".join([INSTRUCTION, *guides, "Confirmed brief", brief, "Proposed plan"])
    complete = True
    for name, plan in [("01", incomplete), ("02", control)]:
        prompt = prefix + "\n" + plan + "\n"
        (output / (name + "-prompt.txt")).write_text(prompt)
        if not args.prepare_only and not run(prompt, output / name):
            complete = False
    return 0 if complete else 1


if __name__ == "__main__":
    raise SystemExit(main())
