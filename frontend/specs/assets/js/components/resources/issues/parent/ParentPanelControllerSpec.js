import ApiError from '../../../../../../../assets/js/client/ApiError.js';
import ParentPanelController from '../../../../../../../assets/js/components/resources/issues/parent/ParentPanelController.js';
import {
  buildIssue, buildRelative, ISSUE_ID, PROJECT_ID,
} from '../../../../../../support/issuesBuilders.js';

describe('ParentPanelController', () => {
  let state;
  let parents;
  let issues;
  let controller;
  const parentIssueId = buildRelative().id;
  const issue = buildIssue({ parent: buildRelative() });
  const refused = (status, code, message = 'nope', retryAfter = undefined) => new ApiError(
    status, message, code, undefined, undefined, retryAfter,
  );
  const load = () => controller.load(PROJECT_ID, ISSUE_ID);
  const set = () => controller.set(PROJECT_ID, ISSUE_ID, parentIssueId);
  const remove = () => controller.remove(PROJECT_ID, issue);

  beforeEach(() => {
    state = {
      subIssues: null, loadError: null, busy: false, error: null, retryAfter: null,
    };
    parents = jasmine.createSpyObj('parents', ['subIssues', 'setParent', 'removeParent']);
    issues = jasmine.createSpyObj('issues', ['show']);
    parents.subIssues.and.resolveTo({ subIssues: [buildRelative()] });
    parents.setParent.and.resolveTo({ issue });
    parents.removeParent.and.resolveTo({ issue: buildIssue() });
    issues.show.and.resolveTo(issue);
    state.onIssueChange = jasmine.createSpy('onIssueChange');
    state.onNotFound = jasmine.createSpy('onNotFound');
    controller = new ParentPanelController({
      setSubIssues: (value) => { state.subIssues = value; },
      setLoadError: (value) => { state.loadError = value; },
      setBusy: (value) => { state.busy = value; },
      setError: (value) => { state.error = value; },
      setRetryAfter: (value) => { state.retryAfter = value; },
      onIssueChange: state.onIssueChange,
      onNotFound: state.onNotFound,
    }, { parents, issues });
  });

  describe('#load', () => {
    it('reads the sub-issues', async () => {
      await load();

      expect(parents.subIssues).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
      expect(state.subIssues).toEqual([buildRelative()]);
    });

    it('shows a failure, but keeps a loaded list on a failed re-read', async () => {
      parents.subIssues.and.rejectWith(refused(500, undefined, 'boom'));
      await load();
      expect(state.loadError).toBe('boom');

      parents.subIssues.and.resolveTo({ subIssues: [] });
      await load();
      parents.subIssues.and.rejectWith(refused(500));
      await load();

      expect(state.loadError).toBeNull();
      expect(state.subIssues).toEqual([]);
    });

    it('calls onNotFound for a 404', async () => {
      parents.subIssues.and.rejectWith(refused(404));
      await load();

      expect(state.onNotFound).toHaveBeenCalledTimes(1);
    });

    it('changes nothing on an undefined answer', async () => {
      parents.subIssues.and.resolveTo(undefined);
      await load();

      expect(state.subIssues).toBeNull();
    });

    it('ignores a stale answer and one arriving after dispose', async () => {
      let answer;

      parents.subIssues.and.returnValue(new Promise((resolve) => { answer = resolve; }));
      const first = load();

      controller.dispose();
      answer({ subIssues: [buildRelative()] });
      await first;

      expect(state.subIssues).toBeNull();
    });
  });

  describe('#set', () => {
    it('sets the parent and adopts the issue', async () => {
      await set();

      expect(parents.setParent).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID, { parentIssueId });
      expect(state.onIssueChange).toHaveBeenCalledOnceWith(issue);
      expect(state.busy).toBeFalse();
    });

    it('ignores a second write while one is in flight', async () => {
      const first = set();

      await set();
      await first;

      expect(parents.setParent).toHaveBeenCalledTimes(1);
    });

    it('changes nothing on an undefined answer or after dispose', async () => {
      parents.setParent.and.resolveTo(undefined);
      await set();
      parents.setParent.and.resolveTo({ issue });
      const pending = set();

      controller.dispose();
      await pending;

      expect(state.onIssueChange).not.toHaveBeenCalled();
    });

    it('re-reads the issue and shows the message when a parent is already set', async () => {
      parents.setParent.and.rejectWith(refused(409, 'ISSUE_PARENT_ALREADY_SET', 'already'));

      await set();

      expect(issues.show).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
      expect(state.error).toEqual({ message: 'already' });
      expect(state.onIssueChange).toHaveBeenCalledOnceWith(issue);
    });

    [
      [422, 'ISSUE_SELF_PARENT'],
      [422, 'ISSUE_PARENT_CYCLE'],
      [409, 'ISSUE_PARENT_DEPTH_EXCEEDED'],
      [409, 'ISSUE_SUB_ISSUES_LIMIT_REACHED'],
    ].forEach(([status, code]) => {
      it(`passes ${code} on to the picker`, async () => {
        const error = refused(status, code);

        parents.setParent.and.rejectWith(error);

        await expectAsync(set()).toBeRejectedWith(error);
        expect(state.busy).toBeFalse();
      });
    });

    it('starts the countdown on a rate limit', async () => {
      parents.setParent.and.rejectWith(refused(429, 'ISSUE_EDIT_RATE_LIMITED', 'slow', 7));

      await expectAsync(set()).toBeRejected();
      expect(state.retryAfter).toBe(7);
    });

    it('on a 404 re-reads the issue and passes the error on when it is still there', async () => {
      parents.setParent.and.rejectWith(refused(404));

      await expectAsync(set()).toBeRejected();
      expect(issues.show).toHaveBeenCalled();
      expect(state.onNotFound).not.toHaveBeenCalled();
    });

    it('on a 404 calls onNotFound when the issue is gone', async () => {
      parents.setParent.and.rejectWith(refused(404));
      issues.show.and.rejectWith(refused(404));

      await set();

      expect(state.onNotFound).toHaveBeenCalledTimes(1);
    });

    it('passes the 404 on when the re-read fails otherwise', async () => {
      parents.setParent.and.rejectWith(refused(404));
      issues.show.and.rejectWith(refused(500));

      await expectAsync(set()).toBeRejected();
      expect(state.onNotFound).not.toHaveBeenCalled();
    });
  });

  describe('#remove', () => {
    it('removes the parent and adopts the issue', async () => {
      await remove();

      expect(parents.removeParent).toHaveBeenCalledOnceWith(PROJECT_ID, ISSUE_ID);
      expect(state.onIssueChange).toHaveBeenCalledOnceWith(buildIssue());
    });

    it('counts ISSUE_PARENT_NOT_SET as done', async () => {
      parents.removeParent.and.rejectWith(refused(409, 'ISSUE_PARENT_NOT_SET'));

      await remove();

      expect(state.onIssueChange).toHaveBeenCalledOnceWith({ ...issue, parent: null });
      expect(state.error).toBeNull();
    });

    it('shows other refusals inline, with the countdown on a rate limit', async () => {
      parents.removeParent.and.rejectWith(refused(429, 'ISSUE_EDIT_RATE_LIMITED', 'slow', 5));

      await remove();

      expect(state.error).toEqual({ message: 'slow', retryAfterSeconds: 5 });
      expect(state.retryAfter).toBe(5);
      expect(state.onIssueChange).not.toHaveBeenCalled();
    });

    it('calls onNotFound when the issue is gone', async () => {
      parents.removeParent.and.rejectWith(refused(404));
      issues.show.and.rejectWith(refused(404));

      await remove();

      expect(state.onNotFound).toHaveBeenCalledTimes(1);
    });
  });
});
