import ApiError from '../../../../../../../assets/js/client/ApiError.js';
import ClaimPanelController from '../../../../../../../assets/js/components/resources/issues/claim/ClaimPanelController.js';
import { fetchSequence } from '../../../../../../support/fetchSequence.js';
import { buildIssue, ISSUE_ID, PROJECT_ID } from '../../../../../../support/issuesBuilders.js';

describe('ClaimPanelController', () => {
  let handlers;
  let client;
  let controller;
  const issue = buildIssue({ claim: { expiresAt: '2999-01-01T00:00:00.000Z' } });
  const release = () => controller.release(PROJECT_ID, issue);
  const refused = (status, code, retryAfter) => new ApiError(status, 'nope', code, undefined, undefined, retryAfter);

  beforeEach(() => {
    handlers = jasmine.createSpyObj('handlers', ['setBusy', 'setError', 'setRetryAfter', 'onIssueChange', 'onNotFound']);
    client = jasmine.createSpyObj('client', ['release']);
    client.release.and.resolveTo(buildIssue());
    controller = new ClaimPanelController(handlers, client);
  });

  it('releases and adopts the returned issue', async () => {
    await release();

    expect(client.release).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
    expect(handlers.onIssueChange).toHaveBeenCalledOnceWith(buildIssue());
    expect(handlers.setBusy.calls.allArgs()).toEqual([[true], [false]]);
  });

  it('sends no claimId', async () => {
    const originalFetch = globalThis.fetch;

    globalThis.fetch = fetchSequence([{ ok: true, status: 200, json: buildIssue() }]);
    await new ClaimPanelController(handlers).release(PROJECT_ID, issue);

    expect(JSON.parse(globalThis.fetch.calls.argsFor(0)[1].body)).toEqual({});
    globalThis.fetch = originalFetch;
  });

  it('runs one call at a time', async () => {
    const first = release();

    await release();
    await first;

    expect(client.release).toHaveBeenCalledTimes(1);
  });

  it('counts ISSUE_NOT_CLAIMED as done', async () => {
    client.release.and.rejectWith(refused(409, 'ISSUE_NOT_CLAIMED'));

    await release();

    expect(handlers.onIssueChange).toHaveBeenCalledOnceWith({ ...issue, claim: null });
    expect(handlers.setError).toHaveBeenCalledOnceWith(null);
  });

  it('calls onNotFound for a 404', async () => {
    client.release.and.rejectWith(refused(404, 'NOT_FOUND'));

    await release();

    expect(handlers.onNotFound).toHaveBeenCalledTimes(1);
  });

  it('describes other errors, starting the countdown on a rate limit', async () => {
    client.release.and.rejectWith(refused(429, 'ISSUE_EDIT_RATE_LIMITED', 4));

    await release();

    expect(handlers.setRetryAfter).toHaveBeenCalledWith(4);
    expect(handlers.setError).toHaveBeenCalledWith({ message: 'nope', retryAfterSeconds: 4 });
    expect(handlers.onIssueChange).not.toHaveBeenCalled();
  });

  it('changes nothing on an undefined answer', async () => {
    client.release.and.resolveTo(undefined);

    await release();

    expect(handlers.onIssueChange).not.toHaveBeenCalled();
  });

  it('ignores answers after dispose, until started again', async () => {
    controller.dispose();
    await release();
    client.release.and.rejectWith(refused(409, 'ISSUE_NOT_CLAIMED'));
    await release();

    expect(handlers.onIssueChange).not.toHaveBeenCalled();

    controller.start();
    await release();

    expect(handlers.onIssueChange).toHaveBeenCalledTimes(1);
  });
});
