import IssuePickerController from '../../../../../../../assets/js/components/resources/issues/picker/IssuePickerController.js';
import { flushMicrotasks } from '../../../../../../support/flushMicrotasks.js';

describe('IssuePickerController', () => {
  let state;
  let client;
  let controller;
  const answer = (title) => ({ issues: [{ id: title, title }], pagination: {} });

  beforeEach(() => {
    jasmine.clock().install();
    state = {
      search: '', results: null, loadError: null, pickError: null, picking: false,
    };
    client = jasmine.createSpyObj('client', ['search']);
    client.search.and.callFake(async ({ search }) => answer(search));
    controller = new IssuePickerController({
      setSearch: (value) => { state.search = value; },
      setResults: (value) => { state.results = value; },
      setLoadError: (value) => { state.loadError = value; },
      setPickError: (value) => { state.pickError = value; },
      setPicking: (value) => { state.picking = value; },
    }, client);
  });

  afterEach(() => {
    controller.dispose();
    jasmine.clock().uninstall();
  });

  describe('searching', () => {
    it('loads the newest issues on start', async () => {
      await controller.start();

      expect(client.search).toHaveBeenCalledOnceWith({ search: '', perPage: 20 });
      expect(state.results.length).toBe(1);
    });

    it('debounces the keystrokes for 300 ms', async () => {
      controller.changeSearch('b');
      jasmine.clock().tick(299);
      controller.changeSearch('bu');
      jasmine.clock().tick(299);

      expect(client.search).not.toHaveBeenCalled();

      jasmine.clock().tick(1);
      await flushMicrotasks();

      expect(client.search).toHaveBeenCalledOnceWith({ search: 'bu', perPage: 20 });
      expect(state.search).toBe('bu');
    });

    it('ignores an answer arriving out of order', async () => {
      let late;

      client.search.and.returnValue(new Promise((resolve) => { late = resolve; }));
      const first = controller.start();

      client.search.and.resolveTo(answer('newer'));
      controller.changeSearch('newer');
      jasmine.clock().tick(300);
      await flushMicrotasks();
      late(answer('older'));
      await first;

      expect(state.results[0].title).toBe('newer');
    });

    it('shows a failed search', async () => {
      client.search.and.rejectWith(new Error('boom'));
      await controller.start();

      expect(state.loadError).toBe('boom');
    });

    it('changes nothing on an undefined answer', async () => {
      client.search.and.resolveTo(undefined);
      await controller.start();

      expect(state.results).toBeNull();
    });

    it('clears the timer and ignores late answers on dispose', async () => {
      const pending = controller.start();

      controller.changeSearch('x');
      controller.dispose();
      jasmine.clock().tick(1000);
      await pending;

      expect(client.search).toHaveBeenCalledTimes(1);
      expect(state.results).toBeNull();
    });

    it('searches again when started after dispose', async () => {
      controller.dispose();
      await controller.start();

      expect(state.results).not.toBeNull();
    });
  });

  describe('#pick', () => {
    const issue = { id: 'a' };
    const describeError = (error) => ({ message: `mapped ${error.message}` });

    it('runs the given action with the issue', async () => {
      const onPick = jasmine.createSpy('onPick').and.resolveTo();

      await controller.pick(issue, onPick, describeError);

      expect(onPick).toHaveBeenCalledOnceWith(issue);
      expect(state.pickError).toBeNull();
      expect(state.picking).toBeFalse();
    });

    it('shows a failure through the given mapping', async () => {
      await controller.pick(issue, async () => { throw new Error('nope'); }, describeError);

      expect(state.pickError).toEqual({ message: 'mapped nope' });
      expect(state.picking).toBeFalse();
    });

    it('ignores a second pick while one is in flight', async () => {
      const onPick = jasmine.createSpy('onPick').and.resolveTo();
      const first = controller.pick(issue, onPick, describeError);

      await controller.pick(issue, onPick, describeError);
      await first;

      expect(onPick).toHaveBeenCalledTimes(1);
    });

    it('ignores a failure after dispose', async () => {
      const pending = controller.pick(issue, async () => { throw new Error('nope'); }, describeError);

      controller.dispose();
      await pending;

      expect(state.pickError).toBeNull();
    });
  });
});
