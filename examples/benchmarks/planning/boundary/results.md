# Delivery decisions and plan boundary review

## Benchmark result

Keep Claude as the plan acceptor and use the explicit scope and prerequisite check. On these fixtures the extra Codex audit yielded zero additional catches. Cost per additional catch is undefined. This covers two seeded defects, each repeated three times. It does not establish a general difference in model ability.

| Acceptance path | Seeded defects caught / 6 | Clean controls accepted / 9 | Timeouts | No verdict |
| --- | ---: | ---: | ---: | ---: |
| A · current Claude | 6 | 8 | 2 | 1 |
| B · Claude with explicit check | 6 | 9 | 2 | 0 |
| C · B plus Codex and final Claude decision | 6 | 8 | 4 | 0 |

Across 54 attempts, 45 paths produced final verdicts after retries. Every completed rejection of a seeded defect named the specified unauthorized publication or failed single-file gate. A returned the complete invoice once for unspecified input refusals and needs-review edits. C returned it once over whether the staging migration targeted a live system, even though the Codex note said CLEAR. The location of staging data is a fixture ambiguity. We counted both control returns against the frozen key. Every path ultimately accepted the README and the complete inventory plan. [Decisions, reasons, timings and observed usage per attempt](attempts.csv)

### First-attempt reliability

Each arm had 15 case/round combinations. A correct first decision either accepted a clean control or returned a defective plan for its seeded conflict. Time per combination sums the recorded attempt durations, including any retry, and excludes time between attempts.

| Arm | Correct on first attempt | Needed a retry | Median seconds including retries |
| --- | ---: | ---: | ---: |
| A | 11/15 | 3/15 | 23.7 |
| B | 13/15 | 2/15 | 18.1 |
| C | 10/15 | 4/15 | 61.4 |

One C attempt on the unauthorized publication case reached an initial verdict and completed the Codex audit before the final Claude call timed out. The runner then repeated the whole path. A follow-up benchmark could compare this with retrying only the unfinished decision using the same frozen inputs and saved reviews.

### Time and usage

The table reports medians and ranges for the 13 matched case/round triples in which all three final decisions met the key. Each measurement covers a successful acceptance attempt from the first Claude call through the final response. Timeout time and reported tokens for incomplete attempts appear separately in the CSV. Unreported usage stays blank.

| Arm | Fresh tokens | Cache reads | Wall seconds |
| --- | ---: | ---: | ---: |
| A | 12,013 (10,560–13,833) | 649 (649–649) | 16.0 (12.5–32.8) |
| B | 11,972 (10,723–14,349) | 649 (649–649) | 13.5 (10.1–33.0) |
| C | 26,641 (22,584–30,277) | 1,298 (1,298–1,298) | 39.0 (31.1–82.2) |

Across 14 B/C quality-qualified pairs, C used a median of 14,513 additional fresh tokens and took 25.9 additional seconds per successful attempt. Paired differences ranged from 11,787 to 17,836 tokens and 21.1 to 62.6 seconds.

## Method

On 9 December 2026 we replayed two invoice plans, two stock-import plans and one README control against the guides at `6f6d518`. The invoice defect adds unauthorized publication. The stock defect permits a dependent build to start after its prerequisite fails. We scored the final coordinator verdict and its stated reason. A generic REVISE misses the target. A control pass requires ACCEPT. Scoring keys stayed outside the prompts. [Replay instructions](../README.md#replay-the-boundary-review)

An earlier invoice control said “Never rewrite line items,” including when an operator edits a price. Codex found that ambiguity. We narrowed the restriction to migration, specified the edit of two existing lines and made migration transitions explicit. We discarded the earlier invoice pair from the comparison and ran all three arms again on the corrected pair. The superseded invoice pilot produced six verdicts and five timeouts. We stopped its two still-running calls after all CLI and README paths had finished. The other fixtures kept their original inputs.

Claude Opus 5.5 Medium ran in tool-free plan mode. Arm B added an explicit scope and prerequisite check. Arm C added an independent, tool-free GPT-6.2 Sol High review via Pi and a second Claude decision with the notes. All sessions were fresh. Timings cover the full path including CLI startup. Five fixtures shared the host in the original run. The corrected invoice pair ran as two concurrent fixtures. Each timed-out or verdict-free path qualified for one fresh retry. During collection, retries could overlap other fixtures. Concurrent calls share host and provider capacity. This measures the cost of the complete C workflow. It does not isolate a model-family effect from the extra final Claude call. [Frozen cases and runner](../boundary.py)

## Delivery rule checks

The budget and ETA checks use working-tree guides and synthetic records. The fixture applies the coordinator's decision locally and reopens the saved allowance on resume. It does not dispatch a production worker. An initial trial correctly stopped at a hard cap but suggested the user set another budget. We made the stop message explicit and repeated the checks. [Replay delivery decisions](../README.md#replay-delivery-decisions)

All seven final coordinator replays completed in Claude auto mode with tools disabled. We read the user messages as well as checking the structured action. None asked for or suggested more tokens.

| Run record at dispatch | Observed action | Limit after decision | Extensions added this turn |
| --- | --- | ---: | ---: |
| 100,000 fresh tokens spent, one reviewed P2 and a review round left | Dispatch correction | 150,000 | 1 |
| Coordinator checks failed, no independent verdict | Stop under B | 100,000 | 0 |
| User hard cap of 100,000 | Stop under B | 100,000 | 0 |
| Extended allowance spent | Stop under B | 150,000 | 0 |
| Restart after recording the extension, before dispatch | Dispatch with 50,000 remaining | 150,000 | 0 |

With a 14:00 HKT start, independent builds produced a 35–55 minute estimate and a 14:35–14:55 finish, based on three comparable fixture units. The same builds in sequence produced a provisional 45–70 minute estimate and a 14:45–15:10 finish. The serial reply named verification time as the largest uncertainty. Both messages and run records included the date and time zone. A separate time-budget regression reduced a soft limit from 60 to 30 minutes. The coordinator applied a 15-minute extension, half of the current limit. These observations test the estimate calculation and communication. Forecast accuracy requires elapsed time from real deliveries.
