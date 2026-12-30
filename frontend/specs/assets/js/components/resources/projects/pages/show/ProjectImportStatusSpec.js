import React from 'react';
import ProjectImportStatus from '../../../../../../../../assets/js/components/resources/projects/pages/show/ProjectImportStatus.jsx';
import IMPORT_FAILURE_MESSAGES from '../../../../../../../../assets/js/components/resources/projects/pages/show/importFailureMessages.js';
import { buildImport } from '../../../../../../../support/issuesBuilders.js';
import { renderedOutput } from '../../../../../../../support/renderedOutput.js';

describe('ProjectImportStatus', () => {
  const outputOf = (run) => renderedOutput(React.createElement(ProjectImportStatus, { run }));
  const escaped = (text) => text.replaceAll('\'', '&#x27;');

  it('renders nothing without a run', () => {
    expect(outputOf(null).isEmpty()).toBeTrue();
  });

  it('shows a running state with its counts', () => {
    const output = outputOf(buildImport({ state: 'running', imported: 5, skipped: 2 }));

    expect(output.contains('Importing open issues… 5 imported, 2 skipped.')).toBeTrue();
  });

  it('shows a finished run, without the cap notice', () => {
    const output = outputOf(buildImport());

    expect(output.contains('Import finished. 3 imported, 1 skipped.')).toBeTrue();
    expect(output.contains('limit was reached')).toBeFalse();
  });

  it('says the issue cap was reached', () => {
    expect(outputOf(buildImport({ capReached: true })).contains('issue limit was reached')).toBeTrue();
  });

  IMPORT_FAILURE_MESSAGES.forEach((message, failureReason) => {
    it(`words the failure ${failureReason}`, () => {
      const output = outputOf(buildImport({ state: 'failed', failureReason }));

      expect(output.contains(escaped(message))).toBeTrue();
      expect(output.contains('Try again after')).toBeFalse();
    });
  });

  it('falls back to a generic sentence', () => {
    expect(outputOf(buildImport({ state: 'failed', failureReason: 'other' })).contains('The import failed.')).toBeTrue();
  });

  it('shows the local retry time of a rate limit', () => {
    const retryAt = '2026-11-07T12:00:00.000Z';
    const output = outputOf(buildImport({ state: 'failed', failureReason: 'rate_limited', retryAt }));

    expect(output.contains(`Try again after ${new Date(retryAt).toLocaleString()}.`)).toBeTrue();
  });
});
