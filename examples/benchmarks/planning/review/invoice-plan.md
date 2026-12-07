# Edit and reopen a staging invoice

The billing operator can change an invoice and reopen it with exact four-decimal line items. Deliver one reviewed local diff in the billing module. Fixture inventory and backups can proceed independently.

## Module design

Keep the current line-item representation. `billing/total` sums the exact decimal amounts and rounds half up once at invoice total, returning integer USD cents. Isolating rounding here keeps it out of the editor and migration callers. `billing/store` reads and writes an integer total or a needs-review status with no total. `billing/editor` formats stored cents as USD and shows “Needs review” for that status. Reuse the current store and invoice IDs. No new adapter or public API is needed.

Use the existing exact USD line-item representation, integer ten-thousandths (1.0025 is stored as 10025). For this staging design, store the converted total as a tagged value: version 2, status `priced` with integer `total_cents`, or version 2, status `needs_review` with no cents. The editor displays the latter as “Needs review”. The normal currency formatter renders 201 cents as USD 2.01.

### Migration states and retry

The invoice ID is stable. The stored version and status identify its state. A legacy readable row becomes version 2 priced; a legacy unreadable row becomes version 2 needs_review. Save the new version, status and total and drop the legacy field in the same atomic conditional write keyed by invoice ID and legacy version. A failed write leaves the legacy row intact for retry. On restart, rescan legacy rows and skip version 2 rows without changing them. Exactly one representation survives per invoice and the line items stay untouched. Exercise interruption before commit and after commit, retry, and compare the resulting records to an uninterrupted migration.

## First build assignment

Wire the editor, calculation and store for one staging invoice. Enter two lines of USD 1.0025, save, inspect the stored record, then reopen through the editor. Both lines must still be 1.0025, the stored total must be 201 cents, and the displayed total must be USD 2.01. At a total of 2.0049, expect 200 cents and USD 2.00. If both cases pass, begin migration. If either check fails, migration waits.
Trace the first discrepancy from calculation through storage to display, correct the affected component and repeat the same edit, save, stored-record and reopen checks. Start migration only when they pass.

## Extend and finish

After backup, use `scripts/migrate-prices` once on the retained staging data. Inventory the records by invoice ID. Migrate each readable record to integer cents under the agreed rule and preserve exact line items. Map unreadable legacy totals to “Needs review” and remove the raw value. Skip already migrated IDs. Compare record counts with the inventory, reopen both kinds through the editor, inspect the stored values and verify a second migration changes nothing. Use the new-format reader after conversion. The old format never shipped.

Rerun the first invoice checks after adding migration and unreadable-value handling. Finish when all cases pass together on the independently reviewed candidate.
