import IssueParentsClient from '../../../../assets/js/client/IssueParentsClient.js';
import { fetchSequence } from '../../../support/fetchSequence.js';
import { buildFailure, ISSUE_ID, PROJECT_ID } from '../../../support/issuesBuilders.js';

describe('IssueParentsClient', () => {
  let originalFetch;

  beforeEach(() => {
    originalFetch = globalThis.fetch;
    globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: { ok: true } }]);
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  const sentPath = () => globalThis.fetch.calls.argsFor(0)[0];
  const sentBody = () => JSON.parse(globalThis.fetch.calls.argsFor(0)[1].body);

  const base = `/projects/${PROJECT_ID}/issues/${ISSUE_ID}`;
  const parentIssueId = '99999999-9999-4999-8999-999999999999';

  const calls = [
    ['subIssues', `${base}/sub-issues.json`, {}, (id) => IssueParentsClient.subIssues(id, ISSUE_ID)],
    ['setParent', `${base}/parent/set.json`, { parentIssueId },
      (id) => IssueParentsClient.setParent(id, ISSUE_ID, { parentIssueId })],
    ['removeParent', `${base}/parent/remove.json`, {},
      (id) => IssueParentsClient.removeParent(id, ISSUE_ID)],
  ];

  calls.forEach(([method, path, body, call]) => {
    it(`${method} posts to ${path} and resolves the answer`, async () => {
      const response = await call(PROJECT_ID);

      expect(sentPath()).toBe(path);
      expect(sentBody()).toEqual(body);
      expect(response).toEqual({ ok: true });
    });

    it(`${method} sends no request for a bad id`, async () => {
      await expectAsync(call('../nope')).toBeRejectedWith(jasmine.objectContaining({ status: 404 }));
      expect(globalThis.fetch).not.toHaveBeenCalled();
    });
  });

  it('rejects with the API error code', async () => {
    globalThis.fetch = fetchSequence([buildFailure(409, 'PROJECT_HAS_NO_REPOSITORY')]);

    await expectAsync(calls[0][3](PROJECT_ID))
      .toBeRejectedWith(jasmine.objectContaining({ code: 'PROJECT_HAS_NO_REPOSITORY' }));
  });
});
