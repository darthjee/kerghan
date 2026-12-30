import { labelKey } from '../labels/labelKey.js';
import { codePointLength } from './projectValidators.js';

/** Longest label name, in code points; mirrors the backend's limit. */
export const MAX_LABEL_LENGTH = 50;

/** Most labels one issue takes; mirrors the backend's limit. */
export const MAX_LABELS = 100;

const LONE_SURROGATE = /\p{Surrogate}/u;

/**
 * The message refusing a name on its own, whatever the issue already holds.
 *
 * @param {string} name - The trimmed name.
 * @returns {(string|null)} The message, `null` for a valid name.
 */
function nameError(name) {
  if (name === '') {
    return 'Label cannot be blank';
  }

  if (codePointLength(name) > MAX_LABEL_LENGTH) {
    return `Label must be at most ${MAX_LABEL_LENGTH} characters`;
  }

  if (name === '.' || name === '..') {
    return 'Label cannot be "." or ".."';
  }

  return LONE_SURROGATE.test(name) ? 'Label contains an invalid character' : null;
}

/**
 * The message refusing to add a valid name to the current set.
 *
 * @param {string} name - The trimmed name.
 * @param {Array<string>} labels - The current labels.
 * @returns {(string|null)} The message, `null` when it can be added.
 */
function setError(name, labels) {
  const key = labelKey(name);

  if (labels.some((label) => labelKey(label) === key)) {
    return 'The issue already has this label';
  }

  return labels.length >= MAX_LABELS ? `An issue takes at most ${MAX_LABELS} labels` : null;
}

/**
 * Check a label about to be added to an issue. Only the new name is checked: names already on
 * the issue may come from GitHub and break these limits. The server stays authoritative.
 *
 * @description Returns an error map so the result can be spread into a form's errors.
 * @param {string} name - The new name (trimmed here).
 * @param {Array<string>} labels - The current labels.
 * @param {string} [field] - The field name the error is keyed under.
 * @returns {object} `{ [field]: message }` when invalid, otherwise `{}`.
 */
export function validateNewLabel(name, labels, field = 'labels') {
  const trimmed = name.trim();
  const message = nameError(trimmed) ?? setError(trimmed, labels);

  return message === null ? {} : { [field]: message };
}
