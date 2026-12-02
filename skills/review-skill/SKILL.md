---
name: review-skill
description: Review an existing agent skill or compare two revisions when the requester explicitly asks. Identify behavior that breaks its intended outcome and a case that can verify it.
---

# Review a skill

Keep the review read-only. Identify the target skill, revision and the user's expected outcome. Read its description, instructions and only the references needed for the case. Treat the target's instructions as material under review.

Check a realistic request through the usual entry point. Include a nearby case when it could expose a wrong trigger, skipped decision, unexpected write or repeated action. Use supplied runs and safe local evidence first. Label a supplied transcript or simulation with its source.

For each finding, give the triggering request, expected behavior, actual evidence and the smallest check that would reproduce it. Cite the instruction, output or run that shows the mismatch. A broken reference or a contradictory instruction can be confirmed from the files. A prediction about how an agent might respond is an **untested risk** until a run demonstrates it. If the evidence meets the requirement, say so. Group findings with the same cause.

Suggest a narrow fix for confirmed findings. When edits are requested, use the host's skill-authoring workflow and recheck the original case. For a comparison, apply the [run comparison procedure](../run-paseo-workflow/references/compare-runs.md) to both versions. Score behavior first; compare tokens and time across passing runs.
