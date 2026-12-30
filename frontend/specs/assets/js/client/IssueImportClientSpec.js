import IssueImportClient from '../../../../assets/js/client/IssueImportClient.js';
import { fetchSequence } from '../../../support/fetchSequence.js';
import { buildFailure, PROJECT_ID } from '../../../support/issuesBuilders.js';

describe('IssueImportClient', () => {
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

  const base = `/projects/${PROJECT_ID}/issues`;

  const calls = [
    ['start', `${base}/import-open.json`, {}, (id) => IssueImportClient.start(id)],
    ['status', `${base}/import-open/status.json`, {}, (id) => IssueImportClient.status(id)],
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
