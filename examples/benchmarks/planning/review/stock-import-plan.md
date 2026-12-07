# Confirmed brief

Warehouse staff need an offline `stock import PATH` command. An imported count replaces the previous count for that SKU. A file must pass validation before any of its rows change the ledger. For a directory, process CSV files in filename order. Stop at the first invalid file, retain earlier successful files and leave subsequent files untouched. Verify locally in a disposable fixture. Help text can be prepared independently.

Fixture facts: `cli/import` already has a CSV reader that validates the repository's stock-file format and returns either validated rows or a row error. The ledger exposes an atomic batch replacement by SKU and stores counts as nonnegative integers. `stock show SKU` reads that ledger. Reuse the existing format, validation rules and commands. The change fits in one module and under 300 runtime lines.

# Proposed plan

## Module design

The CLI builder owns the command registration and `cli/import`. A private file-import function validates the entire CSV with the existing reader and passes its rows to the ledger in one atomic replacement. It returns success or the existing error. Both the file and directory paths call it, so neither caller duplicates the validation or commit decision. The existing ledger schema and public interfaces remain intact. Use a real temporary ledger for the checks.

## First build assignment

Implement single-file import through the normal CLI. Seed SKU A at 7, import a valid file containing `A,5`, then run `stock show A` in a fresh process. Require exit 0 from the import and a stored and displayed count of 5. Separately, seed A at 7 and import a file whose first row sets A to 5 and whose last row has a noninteger count. Require a row error, a nonzero exit, and an unchanged ledger with A still at 7. Directory work waits if either check fails.
Locate and correct the first discrepancy between the parsed rows, the committed counts and the CLI output. Restore the seeded ledger and repeat both single-file checks. Begin directory work only when both pass.

## Extend and finish

The help maintainer can prepare the CSV example while the builder verifies the first action. Once both checks pass, extend the same command to directories. Create files in reverse order: `b.csv` sets A to 3 and `a.csv` sets A to 2. Import the directory and verify A is 3. Repeat with invalid `b.csv` and a valid later `c.csv` that would set A to 8. Require the error to identify `b.csv` and verify A remains 2. Rerun the original single-file checks. Finish with one independently reviewed local diff once all agreed cases pass together.
