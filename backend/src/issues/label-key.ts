// The pure label name rules of `docs/agents/specs/next-workable-issue/labels.md#name-comparison`.

/** The column widths of `issues_labels`, in code points. */
const MAX_NAME_COLUMN = 255;
const MAX_KEY_COLUMN = 512;

/**
 * The comparison key of a label name: NFC, then the locale-independent lower case. Names are
 * therefore compared case-insensitively and accent-sensitively.
 * @param {string} name - A label name.
 * @returns {string} Its key.
 */
export function labelKey(name: string): string {
  return name.normalize('NFC').toLowerCase();
}

/**
 * The names by key, the first spelling of each key winning.
 * @param {string[]} names - Label names, possibly with names that share a key.
 * @returns {Map<string, string>} The spelling by key, in the order of first appearance.
 */
export function labelsByKey(names: string[]): Map<string, string> {
  const byKey = new Map<string, string>();

  for (const name of names) {
    const key = labelKey(name);

    if (!byKey.has(key)) byKey.set(key, name);
  }

  return byKey;
}

/**
 * Whether two lists name the same set of labels, compared by `labelKey`.
 * @param {string[]} first - One list.
 * @param {string[]} second - The other list.
 * @returns {boolean} `true` for the same set.
 */
export function sameLabels(first: string[], second: string[]): boolean {
  const left = labelsByKey(first);
  const right = labelsByKey(second);

  return left.size === right.size && [...left.keys()].every((key) => right.has(key));
}

/**
 * Whether a name fits the columns of `issues_labels`. A pulled name that does not is ignored as if
 * absent (GitHub's own limit makes this unexpected).
 * @param {string} name - A label name.
 * @returns {boolean} `true` when it can be stored.
 */
export function isStorableLabel(name: string): boolean {
  return [...name].length <= MAX_NAME_COLUMN && [...labelKey(name)].length <= MAX_KEY_COLUMN;
}
