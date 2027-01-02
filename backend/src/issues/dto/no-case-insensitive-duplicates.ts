import { ValidateBy } from 'class-validator';

/**
 * Fails unless the value is an array whose strings are all distinct once lowercased. Anything that
 * is not an array, and non-string items, are left for the other validators to reject.
 * @returns {PropertyDecorator} The decorator.
 */
export function NoCaseInsensitiveDuplicates(): PropertyDecorator {
  return ValidateBy({
    name: 'noCaseInsensitiveDuplicates',
    validator: {
      validate: (value: unknown): boolean => {
        if (!Array.isArray(value)) {
          return true;
        }
        const lowered = value.map((item: unknown) => (typeof item === 'string' ? item.toLowerCase() : item));

        return new Set(lowered).size === lowered.length;
      },
      defaultMessage: (): string => '$property must not contain duplicate ids',
    },
  });
}
