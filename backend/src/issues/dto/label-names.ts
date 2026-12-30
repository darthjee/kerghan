import { ValidateBy } from 'class-validator';
import { codePointLength, trimString } from '../../core/code-points.validator.js';
import { isAddressableLabel, labelsByKey } from '../../core/label-key.js';

/** The most labels one request may set on an issue. */
export const MAX_LABELS = 100;
/** The longest label name a request may send, after trimming, in code points. */
export const MAX_LABEL_CODE_POINTS = 50;

/**
 * Trims every string of a list before validation; leaves anything else for the validator to reject.
 * @param {{ value: unknown }} params - class-transformer's transform params.
 * @returns {unknown} The list with trimmed strings, or the value unchanged.
 */
export function trimLabelNames({ value }: { value: unknown }): unknown {
  return Array.isArray(value) ? value.map((name: unknown) => trimString({ value: name })) : value;
}

/**
 * Whether a value is one valid label name.
 * @param {unknown} name - A trimmed list member.
 * @returns {boolean} `true` for a valid name.
 */
function isLabelName(name: unknown): name is string {
  return typeof name === 'string' && isAddressableLabel(name) && codePointLength(name) <= MAX_LABEL_CODE_POINTS;
}

/**
 * Whether a value is a valid label set: a list of at most `max` valid names with no duplicate by
 * `labelKey`.
 * @param {unknown} value - The trimmed value.
 * @param {number} max - The most names the list may hold.
 * @returns {boolean} `true` for a valid set.
 */
function isLabelSet(value: unknown, max: number): boolean {
  return Array.isArray(value) && value.length <= max && value.every(isLabelName)
    && labelsByKey(value).size === value.length;
}

/**
 * Fails unless the value is a valid label set. The message never echoes a value.
 * @param {number} [max] - The most names the list may hold (default 100).
 * @returns {PropertyDecorator} The decorator.
 */
export function IsLabelSet(max: number = MAX_LABELS): PropertyDecorator {
  return ValidateBy({
    name: 'isLabelSet',
    validator: {
      validate: (value: unknown): boolean => isLabelSet(value, max),
      defaultMessage: (): string => `$property must be a list of at most ${max} distinct names, `
        + `each of 1 to ${MAX_LABEL_CODE_POINTS} characters and other than "." or ".."`,
    },
  });
}
