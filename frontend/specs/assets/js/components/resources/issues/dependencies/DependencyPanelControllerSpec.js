import ApiError from '../../../../../../../assets/js/client/ApiError.js';
import DependencyPanelController from '../../../../../../../assets/js/components/resources/issues/dependencies/DependencyPanelController.js';
import { buildDependency, ISSUE_ID, OTHER_ISSUE_ID, PROJECT_ID } from '../../../../../../support/dependenciesBuilders.js';

describe('DependencyPanelController', () => {
  let state;
  let client;
  let onNotFound;
  let controller;
  const refused = (status, code, message = 'nope') => new ApiError(status, message, code);
  const load = () => controller.load(PROJECT_ID, ISSUE_ID);
  const remove = () => controller.remove(PROJECT_ID, ISSUE_ID, OTHER_ISSUE_ID);

  beforeEach(() => {
    state = {
      lists: null, loadError: null, busy: false, error: null, retryAfter: null,
    };
    client = jasmine.createSpyObj('client', ['blockedBy', 'blocking', 'addBlockedBy', 'removeBlockedBy']);
    client.blockedBy.and.resolveTo({ blockedBy: [buildDependency()] });
    client.blocking.and.resolveTo({ blocking: [] });
    client.removeBlockedBy.and.resolveTo({ blockedBy: [], blockedByCount: 0 });
    onNotFound = jasmine.createSpy('onNotFound');
    controller = new DependencyPanelController({
      setLists: (next) => { state.lists = typeof next === 'function' ? next(state.lists) : next; },
      setLoadError: (value) => { state.loadError = value; },
      setBusy: (value) => { state.busy = value; },
      setError: (value) => { state.error = value; },
      setRetryAfter: (value) => { state.retryAfter = value; },
      onNotFound,
    }, client);
  });

  describe('#load', () => {
    it('reads both lists', async () => {
      await load();

      expect(client.blockedBy).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
      expect(client.blocking).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
      expect(state.lists).toEqual({ blockedBy: [buildDependency()], blocking: [] });
    });

    it('shows a failure, and clears it on retry', async () => {
      client.blocking.and.rejectWith(refused(500, undefined, 'boom'));
      await load();

      expect(state.loadError).toBe('boom');
      expect(state.lists).toBeNull();

      client.blocking.and.resolveTo({ blocking: [] });
      await load();

      expect(state.loadError).toBeNull();
      expect(state.lists.blocking).toEqual([]);
    });

    it('keeps the lists when a re-read fails', async () => {
      await load();
      client.blocking.and.rejectWith(refused(500));
      await load();

      expect(state.loadError).toBeNull();
      expect(state.lists.blockedBy.length).toBe(1);
    });

    it('calls onNotFound for a 404', async () => {
      client.blockedBy.and.rejectWith(refused(404));
      await load();

      expect(onNotFound).toHaveBeenCalledTimes(1);
      expect(state.loadError).toBeNull();
    });

    it('changes nothing on an undefined answer', async () => {
      client.blockedBy.and.resolveTo(undefined);
      await load();

      expect(state.lists).toBeNull();
    });

    it('ignores a stale answer', async () => {
      let answer;

      client.blockedBy.and.returnValue(new Promise((resolve) => { answer = resolve; }));
      const first = load();

      client.blockedBy.and.resolveTo({ blockedBy: [] });
      await load();
      answer({ blockedBy: [buildDependency()] });
      await first;

      expect(state.lists.blockedBy).toEqual([]);
    });

    it('ignores answers after dispose', async () => {
      const pending = load();

      controller.dispose();
      await pending;

      expect(state.lists).toBeNull();
    });

    it('loads again after dispose (effects run twice in StrictMode)', async () => {
      controller.dispose();
      await load();

      expect(state.lists).not.toBeNull();
    });
  });

  describe('#add', () => {
    const add = () => controller.add(PROJECT_ID, ISSUE_ID, OTHER_ISSUE_ID);
    const added = buildDependency({}, { title: 'Added' });

    beforeEach(async () => {
      client.addBlockedBy.and.resolveTo({ blockedBy: [added], blockedByCount: 1 });
      await load();
    });

    it('adopts the answered list without a second read', async () => {
      await add();

      expect(client.addBlockedBy).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, { blockingIssueId: OTHER_ISSUE_ID });
      expect(state.lists.blockedBy).toEqual([added]);
      expect(client.blockedBy).toHaveBeenCalledTimes(1);
      expect(state.busy).toBeFalse();
    });

    it('shares the one write at a time with Remove', async () => {
      const first = add();

      await remove();
      await first;

      expect(client.removeBlockedBy).not.toHaveBeenCalled();
    });

    ['ISSUE_DEPENDENCY_ALREADY_EXISTS', 'NOT_FOUND'].forEach((code) => {
      it(`re-reads the lists and passes on ${code}`, async () => {
        const error = refused(code === 'NOT_FOUND' ? 404 : 409, code);

        client.addBlockedBy.and.rejectWith(error);

        await expectAsync(add()).toBeRejectedWith(error);
        expect(client.blockedBy).toHaveBeenCalledTimes(2);
        expect(state.busy).toBeFalse();
        expect(state.error).toBeNull();
      });
    });

    it('records a rate limit and passes it on without re-reading', async () => {
      client.addBlockedBy.and.rejectWith(new ApiError(429, 'Slow', 'ISSUE_EDIT_RATE_LIMITED', undefined, 5, 9));

      await expectAsync(add()).toBeRejected();
      expect(state.retryAfter).toBe(9);
      expect(client.blockedBy).toHaveBeenCalledTimes(1);
    });

    it('ignores a failure after dispose', async () => {
      client.addBlockedBy.and.rejectWith(refused(409, 'ISSUE_DEPENDENCY_ALREADY_EXISTS'));
      const pending = add();

      controller.dispose();

      await expectAsync(pending).toBeResolved();
      expect(client.blockedBy).toHaveBeenCalledTimes(1);
    });
  });

  describe('#remove', () => {
    beforeEach(async () => {
      await load();
    });

    it('adopts the answered list', async () => {
      await remove();

      expect(client.removeBlockedBy).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, { blockingIssueId: OTHER_ISSUE_ID });
      expect(state.lists).toEqual({ blockedBy: [], blocking: [] });
      expect(state.busy).toBeFalse();
    });

    it('runs one write at a time', async () => {
      const first = remove();
      await remove();
      await first;

      expect(client.removeBlockedBy).toHaveBeenCalledTimes(1);
    });

    it('drops the row silently when the dependency is already gone', async () => {
      client.removeBlockedBy.and.rejectWith(refused(409, 'ISSUE_DEPENDENCY_NOT_FOUND'));
      await remove();

      expect(state.lists.blockedBy).toEqual([]);
      expect(state.error).toBeNull();
    });

    it('shows a 404 and re-reads the lists', async () => {
      client.removeBlockedBy.and.rejectWith(refused(404, 'NOT_FOUND', 'Issue not found'));
      await remove();

      expect(state.error.message).toBe('Issue not found');
      expect(client.blockedBy).toHaveBeenCalledTimes(2);
      expect(onNotFound).not.toHaveBeenCalled();
    });

    it('calls onNotFound when the re-read after a 404 also answers 404', async () => {
      client.removeBlockedBy.and.rejectWith(refused(404));
      client.blockedBy.and.rejectWith(refused(404));
      await remove();

      expect(onNotFound).toHaveBeenCalledTimes(1);
    });

    it('shows a rate limit with its retryAfterSeconds', async () => {
      client.removeBlockedBy.and.rejectWith(new ApiError(429, 'Slow', 'ISSUE_EDIT_RATE_LIMITED', undefined, 5, 9));
      await remove();

      expect(state.error).toEqual({ message: 'Slow', retryAfterSeconds: 9 });
      expect(state.retryAfter).toBe(9);
      expect(state.lists.blockedBy.length).toBe(1);
    });

    it('changes nothing on an undefined answer', async () => {
      client.removeBlockedBy.and.resolveTo(undefined);
      await remove();

      expect(state.lists.blockedBy.length).toBe(1);
    });

    it('ignores the answer after dispose', async () => {
      client.removeBlockedBy.and.rejectWith(refused(500));
      const pending = remove();

      controller.dispose();
      await pending;

      expect(state.error).toBeNull();
    });
  });
});
