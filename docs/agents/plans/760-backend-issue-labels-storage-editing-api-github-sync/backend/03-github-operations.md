# GitHub reads and writes
Read label names from the issue `GET`, `PATCH` and import answers, collapsing names that share a `labelKey` (first wins) and dropping names over 255 characters. Add `addLabels` and `removeLabel` to `IntegrationsGithubIssueWriter` (the name URL-encoded as one segment, `404` on removal is success, `301` is `unavailable{redirect}`, `422` is a validation failure), with `{ issues: write }`. Extend the fake and the contract spec, with the live mode opt-in.

Relies on: [labels.md](../../../specs/next-workable-issue/labels.md#writes)

## Files to Change
- `backend/src/integrations/` — issue parsing, request building, the writer, the write allowlist, the fake and contract specs
