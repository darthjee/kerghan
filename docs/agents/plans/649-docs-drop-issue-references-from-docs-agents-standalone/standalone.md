# Standalone Plan: Docs: drop issue references from docs/agents/standalone

Main plan: [plan.md](plan.md)

## Overview

About 37 shorthand `#NNN` references and 4 full GitHub URLs live in `docs/agents/standalone/` (`config-files`, `release-and-caveats`, `inner-stack`, `client`, `client-diagnose`, `client-completion` and its subpages, `client-config`, `client-update/versions`, `https`). Each is rewritten by hand to describe how the standalone distribution works now; nothing outside `docs/agents/standalone*` changes.

## Implementation Steps

### Step 1 — Rewrite the pages

Work file by file, applying the issue's rewrite rule to each occurrence (`grep -rnE '#[0-9]{2,4}\b|github\.com/[^ )]+/(issues|pull)/[0-9]+' docs/agents/standalone docs/agents/standalone.md` lists them):

- Plain "(#123)" / "since #123" / "added in #123": drop the number, keep the fact (`client.md`, `client-diagnose.md`, `client-update/versions.md`, `https.md`, `release-and-caveats.md`, `config-files.md`).
- Old-version advice ("pre-#469", "Releases before #469 ran MySQL 9.3.0", "pre-#371 file", "an image before #598", `mysql-legacy` row, `inner-stack.md` migration-release lines): keep the advice, identify the affected releases by version number (look it up in `git tag` / the bump commits) or by the observable condition.
- Measurements ("Measured by #371 (2026-10-14, ...)"): keep date, environment and versions, drop the number.
- Provenance ("Product decision: epic #402", "defined by epic #424", "from epic #424", "numbered behavior from epic #424 is retained") in `client-config.md`, `client-completion.md`, `client-completion/*`: drop the number; the page itself is the definition.
- `inner-stack.md` "Verifying the effective client IP": #384 is closed. Read #384's outcome (`gh issue view 384 --comments`) and the verified results, then rewrite the section as a how-to for `standalone/scripts/verify_client_ip.sh` plus the verified results as current facts. Drop "still open in #384", and drop `release-and-caveats.md` "not verified yet" caveats that #384 settled; keep any genuinely unverified item, described by what is missing. Keep the literal `----- BEGIN kerghan client-IP report (#384) -----` string verbatim (printed by the script).
- Other-repo references (`darthjee/vault#81`, `moby#45610`): keep the links, written as the current limitation.
- Do not rename any heading: other pages and the bats test comments (`standalone/test/*.bats`, `standalone/install.sh`) link to anchors such as `client-completion.md#installer-setup`, `#what-is-completed`, `#performance-and-security`, `client-update.md#stable-contracts`, `release-and-caveats.md#caveats`, `inner-stack.md#effective-client-ip`.
- Keep the meaning of security-relevant sentences (loopback login, `Secure` cookie, client IP trust) identical.

### Step 2 — Verify

- Re-run the scan above on `docs/agents/standalone docs/agents/standalone.md`: the only remaining hits are the `moby`/`vault` links and the verbatim `(#384)` script string. Also confirm no relative link into `issues/` or `plans/` remains there.
- Diff review: every removed number's sentence is rewritten with the same information or deleted for being purely historical.
- Check that relative links and anchors in the edited files still resolve (including the inbound anchors listed above).

## Files to Change

- `docs/agents/standalone.md` — drop any issue references.
- `docs/agents/standalone/config-files.md` — #598 link.
- `docs/agents/standalone/release-and-caveats.md` — #384, #626, #635, #601, #598, `vault#81`, `moby#45610` rewording.
- `docs/agents/standalone/inner-stack.md` — #469, #371, #384, #368–#372, `vault#81`.
- `docs/agents/standalone/client.md` — #626, #371, #598, #597.
- `docs/agents/standalone/client-diagnose.md` — #594, #595, #597, #598, #609, #613.
- `docs/agents/standalone/client-completion.md`, `client-completion/*.md` — epic #424.
- `docs/agents/standalone/client-config.md` — epic #402.
- `docs/agents/standalone/client-update/versions.md` — #626.
- `docs/agents/standalone/https.md` — #601.

## CI Checks

- Docs only; no code or test files change. The `standalone_tests` / `standalone_tests_bash32` CircleCI jobs (`bats standalone/test`, via docker-compose) are unaffected, but the bats files reference doc anchors in comments, hence the no-rename rule.

## Notes

- The `standalone` agent owns the edit; review is read-only.
- Follows Epic #648's rewrite rule; it never drops a fact, only numbers and purely historical narration.
- Headings and anchors stay unchanged.
