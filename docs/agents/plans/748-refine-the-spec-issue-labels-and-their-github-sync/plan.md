# Plan: Refine the spec: issue labels and their GitHub sync

Issue: [748-refine-the-spec-issue-labels-and-their-github-sync.md](../../issues/748-refine-the-spec-issue-labels-and-their-github-sync.md)

## Overview
Write the decisions of the issue into the labels part of the next-workable-issue spec, and keep the frontend part and the hub consistent with them. Documentation only; no code changes.

## Context
The issue's `## Solution` section holds every decision; copy it faithfully and add no new ones.

Spec: [Spec: Next workable issue](docs/agents/specs/next-workable-issue/specs.md)
Spec revision: `sha256:588b75aa976e4a678ad9dbc3912a059f706df971caa3263e48a3a37a21cd73c1`
The spec wins on technical detail; the issue on scope.

## Implementation Steps

### Step 1 — Rewrite `labels.md`
Fold each decision of the issue into the section it belongs to, in the present tense and as rules rather than a discussion:

- **Storage:** `name_key` with `utf8mb4_0900_bin`, the unique index on (`issue_id`, `name_key`) replacing (`issue_id`, `name`), `name` as `varchar(255)`, `base_labels` as JSON, and `labelKey`.
- **GitHub sync:** the merge compares by `labelKey`; the two writer operations, their order, `404`, `301`, `etag`, partial failure, permissions, unknown labels, silent drop, `403`, `422` with `validation_failed`, rename and delete, and the accepted E7 limitation. Remove "the exact request shape is open".
- **Editing API:** response names are ordered by `labelKey`; a case-only edit is no change.
- **Limits and errors:** 50 code points, 100 per issue, `.` and `..` rejected, duplicates by `labelKey`, no new error code. Remove the "open" sentence.
- **Required tests:** add those the issue lists.
- **Open questions:** keep the heading, with "None.", so the Fold map row stays valid.

Relies on: [labels.md](../../specs/next-workable-issue/labels.md)

### Step 2 — Align `frontend.md` and the hub
- `frontend.md`: under Labels, add the panel message and actions for `sync_failed` with reason `validation_failed`, following the existing [link states table](../../modules/issues/frontend/linking-and-sync.md#link-and-sync-states) (retry sync and unlink; the message says GitHub rejected a label and asks to remove it). Add the matching test line, and the input limits to the labels input.
- `specs.md`, `## Revisited decisions`: widen the write allowlist row (two label endpoints, three to five) and add a row for the fifth `sync_failed` reason, linking [sync](../../modules/issues/sync.md#retries-and-sync_failed).
- Check that the `## Fold map` still covers every part and section. Leave `Status` as `Drafting`: #749 and #750 are still open (verify before writing).

Relies on: [specs.md](../../specs/next-workable-issue/specs.md), [frontend.md](../../specs/next-workable-issue/frontend.md)

## Files to Change
- `docs/agents/specs/next-workable-issue/labels.md` — the decisions.
- `docs/agents/specs/next-workable-issue/frontend.md` — the new link reason and input limits.
- `docs/agents/specs/next-workable-issue/specs.md` — revisited decisions.

## Notes
- The 50 and 100 limits, auto-creation of unknown labels and name case handling are not in GitHub's documentation. The spec must say so and leave them to the contract spec to record.
- The permanent docs under `modules/` are not edited here; the fold issue (#752) does that.
