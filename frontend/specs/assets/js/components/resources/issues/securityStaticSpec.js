import React from 'react';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import IssueFieldsHelper from '../../../../../../assets/js/components/resources/issues/pages/form/IssueFieldsHelper.jsx';
import IssueHeaderHelper from '../../../../../../assets/js/components/resources/issues/pages/show/IssueHeaderHelper.jsx';
import IssuesTableHelper from '../../../../../../assets/js/components/resources/issues/list/helpers/IssuesTableHelper.jsx';
import IssueFormController from '../../../../../../assets/js/components/resources/issues/pages/form/IssueFormController.js';
import LinkPanelHelper from '../../../../../../assets/js/components/resources/issues/link/LinkPanelHelper.jsx';
import LinkStatePresenter from '../../../../../../assets/js/components/resources/issues/link/linkStatePresenter.js';
import SavedIssueSignal from '../../../../../../assets/js/components/resources/issues/sync/savedIssueSignal.js';
import IssueActionsController from '../../../../../../assets/js/components/resources/issues/pages/show/IssueActionsController.js';
import { installFakeWindow, uninstallFakeWindow } from '../../../../../support/fakeWindow.js';
import {
  buildIssue, buildLink, buildProject, buildProjectRepository, ISSUE_ID, PROJECT_ID,
} from '../../../../../support/issuesBuilders.js';
import { renderedOutput } from '../../../../../support/renderedOutput.js';

const SOURCE_ROOT = fileURLToPath(new URL('../../../../../../assets/js/components/', import.meta.url));
const ISSUE_DIRECTORY = path.join(SOURCE_ROOT, 'resources/issues');
const COUNTDOWN_FILES = [
  'common/forms/RateLimitCountdownController.js',
  'common/forms/hooks/useRateLimitCountdown.js',
].map((file) => path.join(SOURCE_ROOT, file));

/**
 * List every source file under a directory, recursively.
 *
 * @param {string} directory - The absolute directory.
 * @returns {string[]} The absolute paths of its files.
 */
function filesUnder(directory) {
  return readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);

    return statSync(full).isDirectory() ? filesUnder(full) : [full];
  });
}

const issueFiles = filesUnder(ISSUE_DIRECTORY);
/** The only files that word the credential-unusable error (a code and a sentence; no data). */
const CREDENTIAL_WORDING_FILES = ['failureReasons.js'];
const checkedFiles = [...issueFiles, ...COUNTDOWN_FILES];
const readAll = (files) => files.map((file) => [path.relative(SOURCE_ROOT, file), readFileSync(file, 'utf8')]);
const offendersOf = (files, pattern) => readAll(files).filter(([, source]) => pattern.test(source)).map(([file]) => file);

describe('Issues security (static)', () => {
  it('finds the source files it checks, the link and sync folders included (#562)', () => {
    const relative = issueFiles.map((file) => path.relative(ISSUE_DIRECTORY, file));

    expect(relative.some((file) => file.startsWith('link/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('link/modals/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('sync/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('dependencies/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('picker/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('labels/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('parent/'))).toBe(true);
    expect(relative.some((file) => file.startsWith('claim/'))).toBe(true);
    expect(issueFiles.length).toBeGreaterThan(20);
    expect(checkedFiles.length).toBe(issueFiles.length + 2);
  });

  describe('S1: titles and bodies are text, never markup', () => {
    it('uses no dangerouslySetInnerHTML in the issue components or the countdown', () => {
      expect(offendersOf(checkedFiles, /dangerouslySetInnerHTML/)).toEqual([]);
    });

    it('sets no innerHTML or outerHTML either', () => {
      expect(offendersOf(checkedFiles, /\.(inner|outer)HTML\b/)).toEqual([]);
    });

    it('imports no rehype plugin (no raw HTML) under components/resources/issues', () => {
      expect(offendersOf(issueFiles, /(from|import)\s*\(?\s*['"][^'"]*rehype/)).toEqual([]);
    });

    describe('a title such as <b>x</b>', () => {
      const title = '<b>x</b>';

      it('shows as escaped text in the list', () => {
        const selection = { selected: [], onToggle: () => undefined, onToggleAll: () => undefined };
        const output = renderedOutput(IssuesTableHelper.render(PROJECT_ID, [buildIssue({ title })], selection));

        expect(output.contains('<b>')).toBe(false);
        expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
      });

      it('shows as escaped text on the issue page', () => {
        const output = renderedOutput(IssueHeaderHelper.render(buildProject(), buildIssue({ title })));

        expect(output.contains('<b>')).toBe(false);
        expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
      });

      it('shows as escaped text when it is a label name, in the list and on the page', () => {
        const selection = { selected: [], onToggle: () => undefined, onToggleAll: () => undefined };
        const issue = buildIssue({ labels: [title] });

        [
          IssuesTableHelper.render(PROJECT_ID, [issue], selection),
          IssueHeaderHelper.render(buildProject(), issue),
        ].forEach((element) => {
          const output = renderedOutput(React.createElement('div', null, element));

          expect(output.contains('<b>')).toBe(false);
          expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
        });
      });

      it('shows as an escaped value in the forms', () => {
        const state = {
          title, body: '', state: 'open', tab: 'write', fieldErrors: {},
        };
        const output = renderedOutput(React.createElement('div', null, IssueFieldsHelper.renderTitle(state, {
          onTitleChange: () => undefined,
        })));

        expect(output.contains('<b>')).toBe(false);
        expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
      });
    });
  });

  describe('S1: link panel and sync messages are text, never markup (#562)', () => {
    it('renders a hostile link url and message text as text only', () => {
      const link = buildLink({ url: 'javascript:alert(1)', state: 'sync_failed', states: ['sync_failed'], reason: '<b>x</b>' });
      const view = LinkStatePresenter.present(link, buildProjectRepository(), Date.now());
      const output = renderedOutput(LinkPanelHelper.render({
        view,
        activity: null,
        notice: null,
        error: { message: '<b>x</b>' },
        confirming: false,
        attaching: false,
        countdown: { active: false, secondsLeft: 0, label: null },
      }, {}));

      expect(output.contains('<b>')).toBe(false);
      expect(output.contains('javascript:')).toBe(false);
    });
  });

  describe('S4: no draft is saved to localStorage or sessionStorage', () => {
    it('S4: the saved-issue signal uses no storage API, in the file or at runtime', () => {
      const signal = path.join(ISSUE_DIRECTORY, 'sync/savedIssueSignal.js');

      expect(offendersOf([signal], /localStorage|sessionStorage|indexedDB|document\.cookie/)).toEqual([]);

      const fakeWindow = installFakeWindow(new EventTarget());

      fakeWindow.localStorage = jasmine.createSpyObj('localStorage', ['setItem']);
      fakeWindow.sessionStorage = jasmine.createSpyObj('sessionStorage', ['setItem']);
      SavedIssueSignal.record(ISSUE_ID, buildIssue());
      SavedIssueSignal.consume(ISSUE_ID);

      expect(fakeWindow.localStorage.setItem).not.toHaveBeenCalled();
      expect(fakeWindow.sessionStorage.setItem).not.toHaveBeenCalled();
      uninstallFakeWindow();
    });

    it('never uses either storage in the issue components or the countdown', () => {
      expect(offendersOf(checkedFiles, /\b(localStorage|sessionStorage)\s*[.[]/)).toEqual([]);
    });

    describe('at runtime', () => {
      let fakeWindow;

      beforeEach(() => {
        fakeWindow = installFakeWindow(new EventTarget());
        fakeWindow.location = { hash: `#/projects/${PROJECT_ID}/issues/new` };
        fakeWindow.localStorage = jasmine.createSpyObj('localStorage', ['setItem']);
        fakeWindow.sessionStorage = jasmine.createSpyObj('sessionStorage', ['setItem']);
      });

      afterEach(() => {
        uninstallFakeWindow();
      });

      it('the issue forms and actions never call setItem, on success or refusal', async () => {
        const client = jasmine.createSpyObj('client', ['create', 'edit', 'delete']);
        const setters = {
          setFieldErrors: () => undefined, setFormError: () => undefined, setSubmitting: () => undefined,
        };
        const fields = { title: 'Secret plans', body: 'Draft body', state: 'open' };

        client.create.and.resolveTo(buildIssue());
        client.edit.and.rejectWith(new Error('nope'));
        client.delete.and.resolveTo({});

        await new IssueFormController(setters, () => undefined, client).create(PROJECT_ID, fields, () => undefined);
        await new IssueFormController(setters, () => undefined, client).save(PROJECT_ID, ISSUE_ID, fields, () => undefined);
        await new IssueActionsController({
          setIssue: () => undefined, setBusy: () => undefined, setError: () => undefined, onNotFound: () => undefined,
        }, client, { push: () => undefined }).toggleState(PROJECT_ID, buildIssue());

        expect(fakeWindow.localStorage.setItem).not.toHaveBeenCalled();
        expect(fakeWindow.sessionStorage.setItem).not.toHaveBeenCalled();
      });
    });
  });

  describe('S5: no integration or credential data on the issue screens', () => {
    it('names no integration, credential or secret in the issue components', () => {
      expect(offendersOf(issueFiles.filter((file) => !CREDENTIAL_WORDING_FILES.includes(path.basename(file))), /integration|credential|secret|token/i)).toEqual([]);
    });
  });
});
