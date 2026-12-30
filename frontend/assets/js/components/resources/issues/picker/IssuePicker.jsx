import { useEffect, useMemo, useState } from 'react';
import IssuePickerController from './IssuePickerController.js';
import IssuePickerHelper from './IssuePickerHelper.jsx';

const NO_COUNTDOWN = { active: false, secondsLeft: 0, label: null };

/**
 * Build the mount-time effect: loads the unsearched list and returns a cleanup disposing the
 * controller's timer on unmount.
 *
 * @param {IssuePickerController} controller - The picker's controller.
 * @returns {Function} Effect callback, returning its cleanup.
 */
export function buildIssuePickerEffect(controller) {
  return () => {
    controller.start();
    return () => controller.dispose();
  };
}

/**
 * Leave the excluded issues out of the found ones.
 *
 * @param {(Array<{id: string}>|null)} results - The found issues, `null` before the first answer.
 * @param {Array<string>} excludedIds - The ids never offered.
 * @returns {(Array<{id: string}>|null)} The pickable issues, or `null`.
 */
export function pickableIssues(results, excludedIds) {
  return results && results.filter((issue) => !excludedIds.includes(issue.id));
}

/**
 * Inline picker of one of the caller's issues, searched by title across every project.
 *
 * @description It only searches and picks: what picking does (`onPick`), which issues are left
 * out (`excludedIds`) and how a failed pick reads (`describePickError`) are the caller's.
 * @param {{excludedIds: Array<string>, onPick: Function, describePickError: Function,
 *   onClose: Function, disabled: (boolean|undefined),
 *   countdown: ({active: boolean, label: (string|null)}|undefined)}} props - The ids never
 *   offered; the action receiving the picked `{id, title, state, projectId, projectName}` and
 *   rejecting on failure; the mapping of that rejection to `{message, link?}`; the close
 *   callback; whether picking is off; and a rate-limit countdown that turns picking off.
 * @returns {React.ReactElement} The rendered picker.
 */
export default function IssuePicker({
  excludedIds, onPick, describePickError, onClose, disabled = false, countdown = NO_COUNTDOWN,
}) {
  const [search, setSearch] = useState('');
  const [results, setResults] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [pickError, setPickError] = useState(null);
  const [picking, setPicking] = useState(false);

  const controller = useMemo(() => new IssuePickerController({
    setSearch, setResults, setLoadError, setPickError, setPicking,
  }), []);

  useEffect(() => buildIssuePickerEffect(controller)(), [controller]);

  return IssuePickerHelper.render(
    {
      search,
      results: pickableIssues(results, excludedIds),
      loadError,
      pickError,
      disabled: disabled || picking,
      countdown,
    },
    {
      onSearchChange: (event) => controller.changeSearch(event.target.value),
      onPick: (issue) => controller.pick(issue, onPick, describePickError),
      onClose,
    },
  );
}
