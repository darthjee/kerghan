# infra/releases.md

Remove the issue numbers; the page already states the current release flow around them.

- "`release-kerghan` (#340) runs …": drop `(#340)`.
- "writes it to `release/kerghan-digest` (#635)": drop `(#635)`.
- Requirements paragraph at the end of the `release-kerghan` section: drop `(#343)`, `(#635)` and "(#341, #362)". Keep: standalone requires it (ships the digest-pinned `darthjee/kerghan:<tag>`), `build-and-release` requires it (Render's thin Dockerfile is `FROM` that tag).
- Render deploy: "That Dockerfile is thin (#362) —" becomes "That Dockerfile is thin —".
- "`release-kerghan-standalone` (#343) runs …": drop `(#343)`.
- "written by [`release-kerghan`](#release-kerghan--the-production-image-on-docker-hub) (#635)": drop `(#635)` and keep the anchor link.
- "for the #469 migration only the `mysql-legacy` pin": becomes "the `mysql-legacy` pin (only for the [MySQL 9.3 to 8.4.11 migration](../../standalone/inner-stack.md#mysql-93-to-8411-migration))", or similar wording. Check that the relative path resolves from `architecture/infra/`.
- "(#580's diagnosis of amd64 base images was not the cause of this symptom, #589.)": delete. It is purely historical; the sentence before it already explains the containerd image-store cause and the logging.
- "`release/standalone-digests` (#626):": drop `(#626)`.
- rsync pin: "not an exact version (#643)." becomes "not an exact version." The reason is already in the same bullet.

Scan the rest of the page for any "Before / since / added by" sentence that only narrates history, and delete it if it adds nothing about today.

## Files to Change
- `docs/agents/architecture/infra/releases.md` — drop the issue numbers, delete the #580/#589 aside, point `mysql-legacy` at the migration section.
