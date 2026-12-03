# Release docs

Document the digest stamping in the release flow:

- the standalone job writes the digests;
- the offline smoke test runs by digest;
- the workspace hand-over;
- the assets job stamps the staged client before `SHA256SUMS`;
- the repository client stays unstamped;
- what to re-run after a re-push.

## Files to Change
- `docs/agents/architecture/infra/releases.md` — release flow and re-run notes.
- `docs/agents/architecture/infra/ci-jobs.md` — the workspace link between `release-kerghan-standalone` and `release-kerghan-assets`.
- `docs/agents/standalone/release-and-caveats.md` — "Pins at release time": the outer image is now pinned by digest in released clients (coordinate the wording with the standalone agent's doc step; infra owns the release-flow paragraph).
