# Rewrite future.md and summary.md

`docs/agents/future.md`:

- Intro: "Each entry says what was deferred, why, and where it came from." becomes "Each entry says what was deferred and why." Also reword "consciously deferred during issue discussions" to drop the history, for example "consciously deferred".
- Persistence of background jobs, "Why deferred": "the first worker issue (#479) is infrastructure only; no real job exists yet" becomes "the worker infrastructure exists but no real job runs on it yet".
- Scheduling of periodic background jobs, "Why deferred": "the first worker issue (#479) only adds the in-process worker infrastructure, and its jobs are started by HTTP requests" becomes "only the in-process worker infrastructure exists, and jobs are started by HTTP requests". Keep the rest of the paragraph.
- Bounded retention, "Why deferred": "the first worker issue (#479) ships no job" becomes "no real job runs yet". Keep the `darthjee/navi#1006` upstream reference.
- Delete the three `- **Source:** issue #479.` lines.

`docs/agents/summary.md`, Mail entry: "First consumer: #39." becomes "Its consumer is the password-recovery email." (as `modules/mail.md` states).

## Files to Change
- `docs/agents/future.md` — intro, three "Why deferred" passages, three Source lines.
- `docs/agents/summary.md` — Mail entry.
