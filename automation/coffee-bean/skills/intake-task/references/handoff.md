# Hand off a confirmed issue

Match the source repo, issue, confirmed scope revision and delivery route to the existing run record. If a coordinator is already recorded, resume it. Reconcile any older pending launch from its record before adopting the helper. Use the existing kickoff procedure for an unmanaged coordinator.

## Claim a managed coordinator

For a new or retried managed GitHub handoff, invoke the [dispatch helper](../scripts/dispatch-once.mjs) on the controller with the confirmed coordinator model and effort. Both deliveries must use the same controller, persistent state directory and Paseo destination.

```sh
bun "$intake_skill/scripts/dispatch-once.mjs" \
  --repo "$repo" --issue "$issue_number" --revision "$confirmed_revision" --route "$route" \
  --workspace "$workspace_id" --model "$coordinator_model" --effort "$coordinator_effort"
```

Node also runs this command. Reuse the exact revision and route strings on retry. The helper records an attempt before starting the coordinator preflight. Its default state directory is `$XDG_STATE_HOME/coffee-bean/handoffs` or `~/.local/state/coffee-bean/handoffs`. Use `--state` for another persistent directory outside the product checkout. Retain the claim, receipt and handoff records together. Pass `--host` when targeting a named Paseo destination.

- **`verify-and-handoff`** gives one caller ownership of the initial assignment. Record the returned `runId`, title and token. Follow the workflow launch gate to verify that agent's READY response, actual route and workspace. Then use the assignment command below to send the confirmed brief, confirmation and any pinned settings. Record the run ID on the issue when tracker writes are authorized.
- **`resume`** returns the same coordinator. Reconcile its recorded stage or activity. If an assignment is pinned, the helper also reports its delivery status. A repeated confirmation alone never warrants sending that assignment again.
- **Missing receipt.** The helper looks up the persisted attempt title, including archived agents, and recovers a unique match. If no match appears within the wait window, retry the same command with the same state. An ambiguous result or lookup failure needs reconciliation. Keep the claim even if its owner died before sending the launch.

## Send the initial assignment

After verifying READY, model, effort and workspace, repeat the same dispatch command with `--verified-run "$run_id" --assignment "$packet_file"`. Only the first caller to pin the packet can send it. Keep the controller state private. It now contains the exact assignment text.

- **`received` (exit 0)** means the recorded coordinator's activity contains the exact assignment as one user message. Save the returned message ID. Track completion through the coordinator's stage reports.
- **`pending` (exit 2)** means activity is unavailable, ambiguous or does not yet show the exact packet. Retry the original dispatch command or append `--check-delivery` for an explicit read-only check. Both reuse the pinned packet. A previously confirmed message ID remains available after activity rotates out of the last 100 events.
- **Error (exit 1)** includes a changed assignment or a mismatched run ID. Reconcile the recorded run. A legacy handoff may already have sent its assignment manually. Inspect that coordinator's recorded activity before taking further action.

Design and review end with their requested deliverables. For a confirmed PR route, give the coordinator the [reviewed PR guide](review-to-pr.md) and [publication helper](../scripts/open-reviewed-pr.mjs), and continue through the verified PR URL.
