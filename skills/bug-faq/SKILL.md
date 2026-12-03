---
name: bug-faq
description: Look up a recurring symptom in the bug FAQ or record a confirmed incident and its prevention check.
---

# Bug FAQ

**Look up** a familiar symptom by searching the troubleshooting guide for its error text, trigger or feature ID. Compare affected versions and conditions with this checkout. Report the matching fix or the difference that needs investigation. Lookup and diagnosis are read-only.

**Record** an incident when requested or assigned. Update the existing troubleshooting guide, or create `docs/bug-faq.md`. Match by cause and trigger. Keep distinct causes under separate searchable questions, even when the error text matches.

- **What fails?** State the user action, affected feature or version, trigger, expected result and observed result.
- **How do we confirm it?** Give the smallest safe reproduction or existing evidence on the affected surface. Quote only the decisive output. Remove credentials and personal data.
- **Why, and what fixed it?** State the evidence that isolates the cause. Link the owning change or code path, and the original check on the fixed revision. Distinguish a temporary workaround from a verified fix.
- **How do we prevent a repeat?** Prefer an existing regression test, invariant, validation rule or reproducible check. Link it and state what failure it detects. Label a proposed guard as proposed until it exists.

Mark an unverified reproduction, cause or fix **unconfirmed** and give the next check that could settle it. Update the entry as evidence arrives. Leave an accurate entry byte-identical. Validate links and redact raw logs. Product fixes and new guards follow the task's scope.
