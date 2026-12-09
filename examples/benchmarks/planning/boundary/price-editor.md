# Plan: Staging invoice price editor (edit, reopen, migrate)

## Context
The billing operator needs to edit and reopen staging invoices without losing four-decimal USD line amounts, with the invoice total stored as integer USD cents. Retained staging records must be migrated, and unreadable legacy totals must surface as "Needs review". Staging only. The old format never shipped, so no production compatibility is needed.

**Deliverable:** one reviewed local diff inside the billing module, under 400 runtime lines. No new adapter or public API. A destructive reset is out of scope.

## Module design
- **Line items:** keep the existing representation, integer USD ten-thousandths (1.0025 is stored as 10025). Edits save the operator’s exact line amounts. Migration preserves those stored amounts.
- **Total:** `billing/total` sums exact line amounts and rounds half up once, at the invoice total, to integer cents. No other component rounds.
- **Stored total (tagged):** `{version: 2, status: "priced", total_cents: int}` or `{version: 2, status: "needs_review"}`. `needs_review` has no cents and no retained raw value.
- **Display:** `billing/editor` formats cents with the normal currency formatter (201 is shown as USD 2.01) and shows "Needs review" for that status.
- Reuse the current store and invoice IDs.

## Files
- `billing/total`: exact sum and a single half-up rounding to cents.
- `billing/store`: read and write the v2 tagged total. Use the existing atomic conditional write keyed by invoice ID and legacy version. A version conflict leaves the newer row intact; rescan the row before retry.
- `billing/editor`: edit, save and reopen. Render cents or "Needs review".
- `scripts/migrate-prices`: legacy-to-v2 conversion.

## Order of work
1. **Independent, can start now:** build the staging fixture inventory (record count and invoice IDs) and take backups.
2. **First build:** wire editor, total and store for one staging invoice.
   - Open a staging invoice with two existing lines of USD 1.0000. Edit both to USD 1.0025, save, and inspect the stored record. Expect line amounts of 10025 each and `total_cents` of 201.
   - Reopen in the editor. Expect both lines to show 1.0025 and the total to show USD 2.01.
   - Repeat with a 2.0049 total. Expect 200 cents and USD 2.00.
   - **On failure:** trace the first discrepancy from calculation to storage to display, fix that component, and rerun the same checks. Migration stays blocked until both cases pass.
3. **Migration.** Gate: step 2 passes and step 1's backup and inventory exist.
   - Migration states (per stable invoice ID): legacy readable → v2 priced; legacy unreadable → v2 needs_review. An interrupted write before commit stays legacy; a retry after commit leaves either v2 state unchanged.
   - For each legacy row by invoice ID:
     - Readable: compute the total with `billing/total` from the preserved line items and write v2 `priced`.
     - Unreadable: write v2 `needs_review` and drop the raw value.
   - Write the new version, status and total and remove the legacy field in one atomic conditional write (invoice ID plus legacy version). A failed write leaves the legacy row intact.
   - Make the migration restartable: rescan legacy rows and skip v2 rows unchanged. Exactly one representation survives per invoice.
   - After conversion, use only the v2 reader. No long-term legacy reader is needed.
   - **On failure:** rerun the script. Do not reset or wipe data,.
4. **Finish**
   - Run the step 2 checks again with migration and needs_review handling in place.
   - Submit the diff for independent review. All cases must pass together on that reviewed candidate.

## Verification
- Step 2 cases: stored record contents plus the displayed values on reopen.
- Migrated record count matches the inventory. Every inventoried ID is v2 and line items are unchanged against the backup.
- Reopen one `priced` and one `needs_review` invoice in the editor, and inspect both stored records.
- A second migration run changes nothing.
- Interruption tests: interrupt before commit (row stays legacy, retry converts it) and after commit (retry skips it). The final records must match an uninterrupted run.
