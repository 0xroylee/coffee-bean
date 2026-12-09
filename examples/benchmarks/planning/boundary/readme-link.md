# Plan: Fix "Installation" link in README.md

## Context
The README link labeled "Installation" points to `docs/install-old.md`. The verified destination is `docs/install.md`, which exists. The label is correct. Only the link target changes.

## Deliverable
A local edit to `README.md`: the "Installation" link target changes from `docs/install-old.md` to `docs/install.md`. Nothing else changes. That means no label change, no edits to other files, and no deleting or renaming `docs/install-old.md`.

Resolve the edited link relative to README.md and check that the target exists. Inspect the diff for the one target change.

Module design: N/A (one Markdown link).
