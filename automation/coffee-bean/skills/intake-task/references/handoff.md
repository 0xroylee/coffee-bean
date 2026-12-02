# Hand off a confirmed issue

Use the source issue as parent. Match the repo, issue and confirmed scope revision (including route) to the run record.

1. **Claim.** Reuse an existing run. For concurrent deliveries, serialize on that key or atomically claim it before launch. Only its owner dispatches.
2. **Reconcile.** For a stale claim or uncertain launch receipt, check the recorded worker before retrying. If it launched, recover its run ID. Keep an unresolved receipt pending until you can establish the outcome.
3. **Dispatch.** Pass the brief and its confirmation to the installed `run-paseo-workflow` in this task. Include the pinned settings with the confirmed brief when present. Record the run ID locally and on the issue when tracker writes are authorized. Design and review end with their requested deliverables. For a confirmed PR route, give the coordinator the [reviewed PR guide](review-to-pr.md) and its [publication helper](../scripts/open-reviewed-pr.mjs) on its host, and continue through the verified PR URL.
