# Client docs

Document the client behavior:

- released clients run the outer image by digest;
- unstamped (repository/dev) clients and `image-tag` overrides pull by tag;
- the drift and recreate rule for digest-only differences;
- the new `diagnose` info line.

## Files to Change
- `docs/agents/standalone/client.md` — image reference and `vault up --image` example (`<tag>[-offline][@sha256:<digest>]`).
- `docs/agents/standalone/client-diagnose.md` — the pinned/unpinned info line and the digest-aware "config wants image" check.
- `docs/agents/standalone/client-update/versions.md` (or `restart.md`, whichever owns the recreate rules) — digest-only recreate rule.
- `docs/agents/standalone/client-config/configure.md` — `image-tag` drops the digest pin.
- `docs/agents/standalone/release-and-caveats.md` — client-side paragraph under "Pins at release time" (infra owns the release-flow paragraph).
