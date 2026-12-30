/**
 * The comparison key of a label name, as the backend's: NFC, then the locale-independent lower
 * case. Names are therefore compared case-insensitively and accent-sensitively.
 *
 * @description Mirrors `backend/src/core/label-key.ts`.
 * @param {string} name - A label name.
 * @returns {string} Its key.
 */
export function labelKey(name) {
  return name.normalize('NFC').toLowerCase();
}

/**
 * Whether two lists name the same set of labels, compared by {@link labelKey}.
 *
 * @description Order and spelling of case do not matter.
 * @param {Array<string>} [first] - One list.
 * @param {Array<string>} [second] - The other list.
 * @returns {boolean} `true` for the same set.
 */
export function sameLabels(first = [], second = []) {
  const left = new Set(first.map(labelKey));
  const right = new Set(second.map(labelKey));

  return left.size === right.size && [...left].every((key) => right.has(key));
}
