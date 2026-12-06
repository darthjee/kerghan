## Description

Remove references to past issues and PRs from the standalone-distribution docs and rewrite the affected passages to describe the current behavior.

## Scope

Everything under `docs/agents/standalone/` and `docs/agents/standalone.md`: `inner-stack`, `release-and-caveats`, `client`, `client-diagnose`, `client-completion/*`, `client-update/*`, `client-config/*`, `https`, `config-files`, `install`. About 35 occurrences, including the full URLs in `config-files.md` (#598) and `release-and-caveats.md` (#384, #626). The `moby/moby#45610` link in `release-and-caveats.md` stays. Suggested reviewer: the `standalone` agent.

## Context

Part of Epic #648. `docs/agents` should describe the **current state** of the system. It currently carries references to past issues and PRs (full GitHub URLs, shorthand `#NNN` / `issue #N` / `epic #N` / `PR #N`, and relative links into `docs/agents/issues/` and `docs/agents/plans/`). Those belong to GitHub and git history, not to these pages.

## Rewrite rule

Rewrite each passage so it states how the system works **now**; the issue number only ever pointed at why/when.

- "X (#123)" / "added by #123": drop the reference, keep the statement of fact.
- "Before #123 X did Y" / "since #123 X does Z": state only the current behavior (Z). Keep a "before" sentence only when it is still actionable today (for example a developer who may still hold an old local image tag or an old client); then describe it by the observable condition or a version number, never by an issue number.
- "Decided by #NNN" / "Product decision: #NNN": drop the number and link to the doc that defines the rule (the spec entry or the module page), which becomes the only source.
- "Known gap until #NNN lands" / "first consumer: #39": rewrite as current state; if the work is still open, describe what is missing in `docs/agents/future.md` rather than citing the number.
- Purely historical passages (they only narrate how something came to be and have no effect on how the system works today): delete them.
- Never drop a fact: a sentence only goes if it carries no information about the present system.
- A table cell holding only an issue number: rename or drop that column. A reference that was the only pointer to where a rule is defined becomes a link to the defining doc.

## Out of scope (stay as they are)

- `docs/agents/issues/` and `docs/agents/plans/`: per-issue working artifacts, history by design.
- External references explaining a current caveat (for example `moby/moby#45610`, a Docker Engine bug). Keep them, written as the current condition ("Docker Engine < X has this bug") with the link as the source.
- Illustrative example data (for example the `"number": 12` / `.../issues/12` sample in `backend/routes/issues/github-link.md`), which is not a reference to issue #12.
- Code markers quoted verbatim, such as `TODO(#324-migration)`: the token is a literal string in the code and must stay greppable.
- Markdown anchors such as `#release-kerghan--the-production-image-on-docker-hub`.

## Testing strategy

Docs-only change, no code tests.

- Before/after scan of the area for `github.com/<repo>/(issues|pull)/N`, `#NNN`, `issue|epic|PR #N` and relative links into `issues/` and `plans/`; afterwards it returns nothing in the area except the exclusions above (anchors and verbatim code markers are filtered by eye).
- Review that no fact was lost: every removed number's sentence is rewritten with the same information or deleted for being purely historical.
- Relative links and anchors in the edited files still resolve.
- Run any tool through `docker-compose`; do not run package managers or language runtimes on the host.

## Findings in `docs/agents/standalone` (concrete cases)

About 37 shorthand references plus 4 full URLs, in `config-files`, `release-and-caveats`, `inner-stack`, `client`, `client-diagnose`, `client-completion*`, `client-config`, `client-update/versions`, `https`. Cases that need a decision, and the one taken:

- **Other-repo references** (`darthjee/vault#81` in `inner-stack.md` and `release-and-caveats.md`; `moby#45610`): external facts about a dependency's current limitation. They stay as links, written as the current condition (for example "the Vault container's own log is not bounded; set `log-opts` ..."), same as the moby link. Kerghan's own `#NNN` is what goes.
- **Literal script output** (`----- BEGIN kerghan client-IP report (#384) -----` in `inner-stack.md`): that string is printed by `standalone/scripts/verify_client_ip.sh`. It stays verbatim like a code marker (this issue is docs-only); the prose around it drops the number. Changing the script's marker is out of scope.
- **"Checks still open in #384" and the "not verified yet" caveats**: #384 is closed. Check the outcome recorded in #384 and in the repo, then rewrite the section as a how-to for `verify_client_ip.sh` plus the verified results (facts that are now current state). Remove any "not verified yet" caveat that #384 settled; keep the ones that are genuinely still unverified, described by what is missing, not by the number.
- **Migration/old-version passages** (`mysql-legacy` "pre-#469", "Releases before #469 ran MySQL 9.3.0", "pre-#371 file", "an image before #598"): keep the actionable advice, identify the affected releases by version number (look it up in the git tags/release notes) or by the observable condition, never by issue number.
- **Measurements** ("Measured by #371 (2026-10-14, Docker Desktop for macOS, arm64) with `vault:0.4.0`"): keep date, environment and versions, drop the number.
- **Provenance** ("Product decision: epic #402", "defined by epic #424", "Performance and security items 1–9 are from epic #424", "Out of scope (from epic #424)"): drop the number; the page itself defines the behavior. The `client-completion` pages say "the numbered behavior from epic #424 is retained": rewrite as just the numbered behavior.
- **Mentions of the standalone digest/loopback features** (#626, #635, #601, #598, #597, #595, #609, #613): plain behavior statements, drop the number, keep the fact.

## Topics

- **Scope boundaries:** only `docs/agents/standalone/` and `docs/agents/standalone.md`. No code, scripts, tests or other doc folders. In scope per the Epic's rules; out of scope are the exclusions listed above.
- **Alternative solutions:** a global search-and-replace was rejected because most sentences read wrong without the number (for example "since #598"). Each occurrence is rewritten by hand against the rule. A scripted check only verifies the result.
- **Backward compatibility:** none affected; docs only. Anchors and relative links between standalone pages must keep working (other docs link into `release-and-caveats.md#caveats` and `inner-stack.md#effective-client-ip`, so those headings are not renamed here).
- **Edge cases:** see the findings above; headings containing a number (if any) are renamed together with their inbound links.
- **Performance & security:** none, but do not reword security-relevant statements (loopback login, `Secure` cookie behavior, client IP trust) beyond dropping the number: the meaning must stay identical.
- **Testing strategy:** as in the Testing section above; additionally run the scan only on this area and confirm the only remaining hits are the documented exclusions (the `moby`/`vault` links and the verbatim `(#384)` script output string).
