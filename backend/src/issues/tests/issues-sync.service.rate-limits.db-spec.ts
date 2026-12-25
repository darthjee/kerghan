import { rateLimited } from '../../integrations/tests/support/github-builders.js';
import { IssueRateLimitPauses } from '../issue-rate-limit-pauses.js';
import { useReconcileHarness } from './support/reconcile-harness.js';
import { githubCase, scriptGet, SYNC_INTEGRATION, SYNC_NUMBER } from './support/sync-fixture.js';

// The reconcile of `docs/agents/modules/issues/sync.md#reconcile` on real MySQL, with a scripted GitHub: rate limits.
describe('IssuesSyncService rate limits (real MySQL)', () => {
  const { harness, world, run, state, fieldCalls: calls } = useReconcileHarness();

  describe('rate limits', () => {
    const RESET = () => new Date(harness.clock.now().getTime() + 120_000);

    it('E17: a rate-limited GET pauses the integration, joins the waiting set and keeps the marker and the state', async () => {
      const w = await world({ marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, rateLimited(RESET()));

      const outcome = await run(w);

      expect(outcome).toEqual({ kind: 'rate_limited', until: new Date(Math.floor(RESET().getTime() / 1000) * 1000) });
      expect(harness.get(IssueRateLimitPauses).isPaused(SYNC_INTEGRATION)).toBe(true);
      expect(harness.get(IssueRateLimitPauses).untilFor([w.linkId]).has(w.linkId)).toBe(true);
      expect((await state(w)).link.status).toBe('linked');
      expect((await state(w)).marker).not.toBeNull();
    });

    it('makes no call while paused, and the pause falls back to 60 seconds when GitHub gave no reset', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, { kind: 'rate_limited', resetAt: null });
      const first = await run(w);

      expect(first).toEqual({ kind: 'rate_limited', until: new Date(harness.clock.now().getTime() + 60_000) });

      const before = calls().length;

      expect(await run(w)).toEqual(first);
      expect(calls()).toHaveLength(before);
    });

    it('enqueues the waiting link again at the reset, then a fresh reconcile may run', async () => {
      const w = await world();

      scriptGet(harness, SYNC_INTEGRATION, { kind: 'rate_limited', resetAt: null });
      await run(w);
      harness.scheduler.advance(60_000);
      scriptGet(harness, SYNC_INTEGRATION, githubCase());

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(harness.get(IssueRateLimitPauses).untilFor([w.linkId]).size).toBe(0);
    });

    it('a rate limit on a PATCH keeps the marker and the base, and pauses', async () => {
      const w = await world({ local: { title: 'L' }, base: {}, marker: {} });

      scriptGet(harness, SYNC_INTEGRATION, githubCase());
      harness.github.script(SYNC_INTEGRATION, 'updateIssue', SYNC_NUMBER, { kind: 'rate_limited', resetAt: null });

      expect((await run(w)).kind).toBe('rate_limited');
      expect((await state(w)).link.baseTitle).toBe('T');
      expect((await state(w)).marker).not.toBeNull();
    });

    it('a pause on one integration leaves another working, and never falls back after a limit', async () => {
      const w = await world({ integrations: [41, 42] });

      harness.get(IssueRateLimitPauses).pause(41, new Date(harness.clock.now().getTime() + 600_000));
      scriptGet(harness, 42, githubCase());

      expect(await run(w)).toEqual({ kind: 'done' });
      expect(calls().map((call) => call.integrationId)).toEqual([42]);
    });

    it('when every candidate is paused the link joins the set of the earliest reset, with no call', async () => {
      const w = await world({ integrations: [41, 42] });
      const now = harness.clock.now().getTime();

      harness.get(IssueRateLimitPauses).pause(41, new Date(now + 900_000));
      harness.get(IssueRateLimitPauses).pause(42, new Date(now + 300_000));

      expect(await run(w)).toEqual({ kind: 'rate_limited', until: new Date(now + 300_000) });
      expect(calls()).toEqual([]);
    });
  });
});
