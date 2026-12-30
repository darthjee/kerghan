import IssuesClient from '../../../../assets/js/client/IssuesClient.js';
import { fetchSequence } from '../../../support/fetchSequence.js';
import { buildFailure, ISSUE_ID, PROJECT_ID } from '../../../support/issuesBuilders.js';

describe('IssuesClient', () => {
  let originalFetch;

  const base = `/projects/${PROJECT_ID}/issues/${ISSUE_ID}`;
  const blockingIssueId = '99999999-9999-4999-8999-999999999999';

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

  describe('dependency routes', () => {
    const calls = [
      ['blockedBy', 'blocked-by.json', {}, () => IssuesClient.blockedBy(PROJECT_ID, ISSUE_ID)],
      ['blocking', 'blocking.json', {}, () => IssuesClient.blocking(PROJECT_ID, ISSUE_ID)],
      ['addBlockedBy', 'blocked-by/add.json', { blockingIssueId },
        () => IssuesClient.addBlockedBy(PROJECT_ID, ISSUE_ID, { blockingIssueId })],
      ['removeBlockedBy', 'blocked-by/remove.json', { blockingIssueId },
        () => IssuesClient.removeBlockedBy(PROJECT_ID, ISSUE_ID, { blockingIssueId })],
    ];

    calls.forEach(([name, path, body, call]) => {
      it(`${name} posts to ${path} and resolves the answer`, async () => {
        answer({ ok: name });

        const response = await call();

        expect(sentPath()).toBe(`${base}/${path}`);
        expect(sentBody()).toEqual(body);
        expect(response).toEqual({ ok: name });
      });
    });

    it('rejects with the API error code', async () => {
      globalThis.fetch = fetchSequence([buildFailure(409, 'ISSUE_DEPENDENCY_ALREADY_EXISTS')]);

      await expectAsync(IssuesClient.addBlockedBy(PROJECT_ID, ISSUE_ID, { blockingIssueId }))
        .toBeRejectedWith(jasmine.objectContaining({ status: 409, code: 'ISSUE_DEPENDENCY_ALREADY_EXISTS' }));
    });
  });

  describe('.search', () => {
    it('posts the search and paging to the cross-project search route', async () => {
      const result = { issues: [], pagination: {} };

      answer(result);

      const response = await IssuesClient.search({ search: 'bug', page: 1, perPage: 20 });

      expect(sentPath()).toBe('/issues/search.json');
      expect(sentBody()).toEqual({ search: 'bug', page: 1, perPage: 20 });
      expect(response).toEqual(result);
    });

    it('omits an empty search', async () => {
      answer();

      await IssuesClient.search({ search: '', perPage: 20 });

      expect(sentBody()).toEqual({ perPage: 20 });
    });

    it('sends an empty body without options', async () => {
      answer();

      await IssuesClient.search();

      expect(sentBody()).toEqual({});
    });
  });
});
