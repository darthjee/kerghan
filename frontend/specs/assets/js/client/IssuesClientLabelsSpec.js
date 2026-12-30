import IssuesClient from '../../../../assets/js/client/IssuesClient.js';
import { fetchSequence } from '../../../support/fetchSequence.js';
import { buildFailure, buildIssue, ISSUE_ID, PROJECT_ID } from '../../../support/issuesBuilders.js';

describe('IssuesClient', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const answer = (json = {}) => {
    globalThis.fetch = fetchSequence([{ ok: true, status: 200, json }]);
  };
  const sentPath = () => globalThis.fetch.calls.argsFor(0)[0];
  const sentBody = () => JSON.parse(globalThis.fetch.calls.argsFor(0)[1].body);

  describe('labels', () => {
    it('are sent on create and edit', async () => {
      answer();
      await IssuesClient.create(PROJECT_ID, { title: 'T', labels: ['bug'] });

      expect(sentBody()).toEqual({ title: 'T', labels: ['bug'] });

      answer();
      await IssuesClient.edit(PROJECT_ID, ISSUE_ID, { labels: [] });

      expect(sentBody()).toEqual({ labels: [] });
    });

    it('are omitted when undefined', async () => {
      answer();
      await IssuesClient.edit(PROJECT_ID, ISSUE_ID, { title: 'T' });

      expect(sentBody()).toEqual({ title: 'T' });
    });
  });

  describe('.release', () => {
    it('posts an empty body, with no claim id, and resolves the issue', async () => {
      answer(buildIssue());

      const response = await IssuesClient.release(PROJECT_ID, ISSUE_ID);

      expect(sentPath()).toBe(`/projects/${PROJECT_ID}/issues/${ISSUE_ID}/release.json`);
      expect(sentBody()).toEqual({});
      expect(response.id).toBe(ISSUE_ID);
    });

    it('rejects with the API error code', async () => {
      globalThis.fetch = fetchSequence([buildFailure(409, 'ISSUE_NOT_CLAIMED')]);

      await expectAsync(IssuesClient.release(PROJECT_ID, ISSUE_ID))
        .toBeRejectedWith(jasmine.objectContaining({ code: 'ISSUE_NOT_CLAIMED' }));
    });
  });
});
