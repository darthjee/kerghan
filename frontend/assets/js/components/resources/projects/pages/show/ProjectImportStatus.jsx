import IMPORT_FAILURE_MESSAGES, { GENERIC_IMPORT_FAILURE } from './importFailureMessages.js';

const HEADINGS = new Map([
  ['running', 'Importing open issues…'],
  ['done', 'Import finished.'],
]);

/**
 * The sentences describing a run: what happened, the counts, the cap and the retry time.
 *
 * @param {{state: string, imported: number, skipped: number, capReached: boolean,
 *   failureReason: (string|null), retryAt: (string|null)}} run - The run.
 * @returns {Array<string>} The sentences.
 */
function sentencesOf(run) {
  const failed = run.state === 'failed';
  const heading = failed
    ? IMPORT_FAILURE_MESSAGES.get(run.failureReason) ?? GENERIC_IMPORT_FAILURE
    : HEADINGS.get(run.state);

  return [
    heading,
    `${run.imported} imported, ${run.skipped} skipped.`,
    run.capReached ? 'The project\'s issue limit was reached; the remaining issues were not imported.' : null,
    failed && run.retryAt ? `Try again after ${new Date(run.retryAt).toLocaleString()}.` : null,
  ].filter(Boolean);
}

/**
 * The state of the project's bulk import.
 *
 * @param {{run: (object|null)}} props - The `import` object, `null` when never run.
 * @returns {(React.ReactElement|null)} The notice, or `null` without a run.
 */
export default function ProjectImportStatus({ run }) {
  if (!run) {
    return null;
  }

  return (
    <div className={`alert alert-${run.state === 'failed' ? 'warning' : 'info'} py-1 mt-2 mb-0`} role="status">
      {sentencesOf(run).join(' ')}
    </div>
  );
}
