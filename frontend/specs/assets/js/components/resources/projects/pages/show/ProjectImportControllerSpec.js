import ApiError from '../../../../../../../../assets/js/client/ApiError.js';
import ProjectImportController, { IMPORT_POLL_MS } from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectImportController.js';
import { flushMicrotasks } from '../../../../../../../support/flushMicrotasks.js';
import { buildImport, PROJECT_ID } from '../../../../../../../support/issuesBuilders.js';

describe('ProjectImportController', () => {
  let state;
  let client;
  let onReloadList;
  let onReloadProject;
  let controller;
  const running = buildImport({ state: 'running', finishedAt: null });
  const done = buildImport();
  const refused = (status, code) => new ApiError(status, 'nope', code);
  const tick = async () => {
    jasmine.clock().tick(IMPORT_POLL_MS);
    await flushMicrotasks();
  };

  beforeEach(() => {
    jasmine.clock().install();
    state = { run: null, starting: [], error: undefined };
    client = jasmine.createSpyObj('client', ['start', 'status']);
    client.start.and.resolveTo({ import: running });
    client.status.and.resolveTo({ import: null });
    onReloadList = jasmine.createSpy('onReloadList');
    onReloadProject = jasmine.createSpy('onReloadProject');
    controller = new ProjectImportController({
      setImport: (value) => { state.run = value; },
      setStarting: (value) => state.starting.push(value),
      setError: (value) => { state.error = value; },
      onReloadList,
      onReloadProject,
    }, client);
  });

  afterEach(() => {
    controller.dispose();
    jasmine.clock().uninstall();
  });

  describe('#load', () => {
    it('reads the status once, ignoring a project never imported', async () => {
      await controller.load(PROJECT_ID, true);
      await tick();

      expect(client.status).toHaveBeenCalledOnceWith(PROJECT_ID);
      expect(state.run).toBeNull();
    });

    it('reads nothing without a repository', async () => {
      await controller.load(PROJECT_ID, false);

      expect(client.status).not.toHaveBeenCalled();
    });

    it('shows a finished run without polling or reloading', async () => {
      client.status.and.resolveTo({ import: done });
      await controller.load(PROJECT_ID, true);
      await tick();

      expect(state.run).toBe(done);
      expect(client.status).toHaveBeenCalledTimes(1);
      expect(onReloadList).not.toHaveBeenCalled();
    });

    it('polls a run already going until it ends, then reloads the list once', async () => {
      client.status.and.resolveTo({ import: running });
      await controller.load(PROJECT_ID, true);
      await tick();
      expect(client.status).toHaveBeenCalledTimes(2);

      client.status.and.resolveTo({ import: done });
      await tick();
      await tick();

      expect(client.status).toHaveBeenCalledTimes(3);
      expect(state.run).toBe(done);
      expect(onReloadList).toHaveBeenCalledTimes(1);
    });
  });

  describe('#start', () => {
    it('adopts the run and polls it', async () => {
      await controller.start(PROJECT_ID);

      expect(client.start).toHaveBeenCalledOnceWith(PROJECT_ID);
      expect(state.run).toBe(running);
      expect(state.starting).toEqual([true, false]);
      expect(state.error).toBeNull();

      await tick();
      expect(client.status).toHaveBeenCalledTimes(1);
    });

    it('is ignored while a call or a run is going', async () => {
      const first = controller.start(PROJECT_ID);

      await controller.start(PROJECT_ID);
      await first;
      await controller.start(PROJECT_ID);

      expect(client.start).toHaveBeenCalledTimes(1);
    });

    it('is not overwritten by an older status answer', async () => {
      let answer;

      client.status.and.returnValue(new Promise((resolve) => { answer = resolve; }));
      const loading = controller.load(PROJECT_ID, true);

      await controller.start(PROJECT_ID);
      answer({ import: done });
      await loading;

      expect(state.run).toBe(running);
      expect(onReloadList).not.toHaveBeenCalled();
    });

    it('changes nothing on an undefined answer', async () => {
      client.start.and.resolveTo(undefined);

      await controller.start(PROJECT_ID);

      expect(state.run).toBeNull();
    });

    ['PROJECT_HAS_NO_REPOSITORY', 'PROJECT_REPOSITORY_UNAVAILABLE'].forEach((code) => {
      it(`shows ${code} and re-reads the project`, async () => {
        client.start.and.rejectWith(refused(409, code));

        await controller.start(PROJECT_ID);

        expect(state.error).toEqual({ message: 'nope' });
        expect(onReloadProject).toHaveBeenCalledTimes(1);
      });
    });

    it('re-reads the project on a 404', async () => {
      client.start.and.rejectWith(refused(404, 'NOT_FOUND'));

      await controller.start(PROJECT_ID);

      expect(onReloadProject).toHaveBeenCalledTimes(1);
    });

    ['ISSUES_LIMIT_REACHED', 'ISSUE_LINK_RATE_LIMITED'].forEach((code) => {
      it(`shows ${code} without re-reading the project`, async () => {
        client.start.and.rejectWith(refused(409, code));

        await controller.start(PROJECT_ID);

        expect(state.error.message).toBe('nope');
        expect(onReloadProject).not.toHaveBeenCalled();
      });
    });
  });

  describe('polling failures', () => {
    beforeEach(async () => {
      await controller.start(PROJECT_ID);
    });

    it('retries at the next tick', async () => {
      client.status.and.rejectWith(refused(500));
      await tick();
      client.status.and.resolveTo({ import: done });
      await tick();

      expect(state.run).toBe(done);
    });

    it('stops on a 404 and re-reads the project', async () => {
      client.status.and.rejectWith(refused(404, 'NOT_FOUND'));
      await tick();
      await tick();

      expect(client.status).toHaveBeenCalledTimes(1);
      expect(onReloadProject).toHaveBeenCalledTimes(1);
    });

    it('stops on an undefined answer', async () => {
      client.status.and.resolveTo(undefined);
      await tick();
      await tick();

      expect(client.status).toHaveBeenCalledTimes(1);
    });
  });

  describe('#adopt (after a refresh)', () => {
    it('polls a running import, with one pending timer', async () => {
      controller.adopt(PROJECT_ID, running);
      controller.adopt(PROJECT_ID, running);
      await tick();

      expect(client.status).toHaveBeenCalledTimes(1);
    });

    it('ignores a null import', () => {
      controller.adopt(PROJECT_ID, null);

      expect(state.run).toBeNull();
    });
  });

  describe('#dispose', () => {
    it('clears the timer and ignores late answers', async () => {
      await controller.start(PROJECT_ID);
      controller.dispose();
      await tick();
      controller.adopt(PROJECT_ID, done);

      expect(client.status).not.toHaveBeenCalled();
      expect(state.run).toBe(running);
    });
  });
});
