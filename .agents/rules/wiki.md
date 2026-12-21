---
trigger: always_on
description: Keep the project wiki true and current after every change.
---

## Wiki upkeep

After any update, update the wiki to stay true and up to date; check and
synchronize affected wiki pages.

- Every agent checks whether its change affects wiki pages and records the
  affected pages in its handoff.
- Synchronize the exact affected pages. No duplicate or empty edits, no
  placeholder pages, and no no-op changes.
- The reviewer checks wiki accuracy and reports stale, missing, duplicated, or
  empty edits.
- The integrator owns wiki publishing and may publish only with explicit
  authorization; after publishing, the integrator verifies the wiki revision.
- Read-only roles stay read-only: they identify and verify wiki work without
  editing or publishing.
