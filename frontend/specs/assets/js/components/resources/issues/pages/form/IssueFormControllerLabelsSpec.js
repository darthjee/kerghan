import IssueFormController from '../../../../../../../../assets/js/components/resources/issues/pages/form/IssueFormController.js';
import { buildIssue, ISSUE_ID, PROJECT_ID } from '../../../../../../../support/issuesBuilders.js';

describe('IssueFormController', () => {
  let client;
  let controller;
  const forceLeave = () => undefined;
  const fields = (overrides) => ({
    title: 'Fix the login', body: 'Steps', state: 'open', ...overrides,
  });

  beforeEach(() => {
    client = jasmine.createSpyObj('client', ['create', 'edit']);
    client.create.and.resolveTo(undefined);
    client.edit.and.resolveTo(undefined);
    controller = new IssueFormController({
      setFieldErrors: () => undefined, setFormError: () => undefined, setSubmitting: () => undefined,
    }, () => undefined, client);
  });

  describe('labels', () => {
    const baseline = { labels: ['Bug', 'ready'] };
    const save = async (labels) => {
      await controller.save(PROJECT_ID, ISSUE_ID, fields({ labels }), forceLeave, baseline);

      return client.edit.calls.mostRecent().args[2].labels;
    };

    it('sends no labels on an unchanged, reordered or case-only set', async () => {
      expect(await save(['Bug', 'ready'])).toBeUndefined();
      expect(await save(['ready', 'Bug'])).toBeUndefined();
      expect(await save(['bug', 'Ready'])).toBeUndefined();
    });

    it('sends the full set when it changed, and [] when it was cleared', async () => {
      expect(await save(['Bug', 'done'])).toEqual(['Bug', 'done']);
      expect(await save([])).toEqual([]);
    });

    it('sends labels on create only when there are some', async () => {
      await controller.create(PROJECT_ID, fields({ labels: [] }), forceLeave);
      expect(client.create.calls.mostRecent().args[1].labels).toBeUndefined();

      await controller.create(PROJECT_ID, fields({ labels: ['bug'] }), forceLeave);
      expect(client.create.calls.mostRecent().args[1].labels).toEqual(['bug']);
    });

    it('counts a changed set as dirty, not a reordered one', () => {
      const initial = fields({ labels: ['a', 'b'] });

      expect(IssueFormController.isDirty(fields({ labels: ['b', 'A'] }), initial)).toBe(false);
      expect(IssueFormController.isDirty(fields({ labels: ['a'] }), initial)).toBe(true);
    });

    it('takes the fresh labels on reload (U10)', () => {
      expect(IssueFormController.reloaded(buildIssue({ labels: ['bug'] })).fields.labels).toEqual(['bug']);
    });
  });
});
