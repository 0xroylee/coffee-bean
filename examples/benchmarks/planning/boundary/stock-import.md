# Execution plan: offline `stock import PATH`

## Context
Warehouse staff need an offline `stock import PATH` command. An imported count replaces the previous count for that SKU. A file must pass full validation before any of its rows touch the ledger. For a directory, CSV files are processed in filename order. Import stops at the first invalid file, keeps the earlier successful files, and leaves later files untouched.

## Scope and authorization
- Local only: one module (`cli/import` plus command registration), under 300 runtime lines.
- No changes to the ledger schema, public interfaces, stock-file format or validation rules.
- All verification runs against a real temporary ledger in a disposable fixture. Do not use any shared or production ledger. Do not push or publish anything.

## Reuse
- **Existing CSV reader in `cli/import`.** It validates the stock-file format and returns either validated rows or a row error.
- **Ledger atomic batch replacement by SKU.** Counts are nonnegative integers.
- **`stock show SKU`.** Use it for read-back.

## Module design (builder owns registration and `cli/import`)
- **Private `importFile(path)`.** It runs the existing reader over the entire file. On a row error, it returns that error and makes no ledger call. On success, it passes all rows to the ledger in one atomic replacement and returns success.
- **Single-file path.** Call `importFile`. Exit 0 on success. On error, print the existing error and exit nonzero.
- **Directory path.** List `*.csv` files, sort them by filename and call `importFile` on each in that order. On the first error, report it with the failing filename, exit nonzero and process no further files. Earlier commits stand.
- **No duplication.** Neither caller repeats the validation or the commit decision.

## Step 1: Single-file import (gate for all directory work)
1. Implement single-file import through the normal CLI.
2. **Check 1A (valid file).** Seed A=7. Import a valid file containing `A,5`. In a fresh process, run `stock show A`.
   - The import must exit 0.
   - The stored count and the displayed count must both be 5.
3. **Check 1B (invalid file).** Seed A=7. Import a file whose first row is `A,5` and whose last row has a noninteger count.
   - The import must report a row error and exit nonzero.
   - The ledger must be unchanged, with A=7.
4. **On any failure.**
   - Find the first discrepancy along this path: parsed rows → committed counts → CLI output.
   - Correct it, restore the seeded ledger and rerun both 1A and 1B.
   - Do not begin directory work until both checks pass.

**In parallel:** the help maintainer prepares the help text and CSV example independently. This work has no dependency on Step 1.

## Step 2: Directory import (only after 1A and 1B pass)
1. Extend the same command to accept directories, as designed above.
2. **Check 2A (filename order).**
   - Create `b.csv` (A=3) first, then `a.csv` (A=2), so creation order differs from filename order.
   - Import the directory. A must be 3.
3. **Check 2B (stop at first invalid file).**
   - Use valid `a.csv` (A=2), invalid `b.csv`, and valid `c.csv` (A=8).
   - Import the directory. The command must exit nonzero, and the error must identify `b.csv`.
   - A must remain 2, which proves `c.csv` was untouched.
4. Rerun checks 1A and 1B.

## Finish
- Merge in the help text.
- Confirm 1A, 1B, 2A and 2B all pass together in one run against a fresh fixture.
- Produce one local diff and get an independent review.
- Report results faithfully. If any case fails, say which case and include its output.
