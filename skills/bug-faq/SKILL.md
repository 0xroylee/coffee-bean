---
name: bug-faq
description: Find or record a known bug by symptom, with a verified fix, reproduction and prevention check. Use when investigating a recurrence or preserving what a confirmed incident taught the team.
---

# Bug FAQ

**Look up** when diagnosing a familiar symptom. Search the repo's troubleshooting guide by symptom, error text and affected feature ID. Check the entry's trigger and affected versions against the current checkout before recommending its fix. Report differences.

**Record** a confirmed incident in the existing troubleshooting guide, or create `docs/bug-faq.md`. Use one searchable question per failure mechanism. Give enough detail for another agent to distinguish it from a similar symptom.

- **What fails?** State the user action, affected feature or version, trigger, expected result and observed result.
- **How do we confirm it?** Give the smallest safe reproduction or existing evidence on the affected surface. Quote only the decisive output. Remove credentials and personal data.
- **Why, and what fixed it?** State the evidence that isolates the cause. Link the owning change or code path, and the original check on the fixed revision. Distinguish a temporary workaround from a verified fix.
- **How do we prevent a repeat?** Prefer an existing regression test, invariant, validation rule or reproducible check. Link it and state what failure it detects. Label a proposed guard as proposed until it exists.

When reproduction, cause or fix remains unverified, mark that field **unconfirmed**, give the next discriminating check, and keep any workaround qualified. Update the same entry as evidence arrives. Match entries by cause and trigger, preserve different causes that share an error string, and leave an accurate entry byte-identical. Validate links and redact raw logs. Keep lookup and diagnosis read-only. Write entries when recording is requested or included in the unit's ownership. Product fixes and new guards follow the task's scope.
