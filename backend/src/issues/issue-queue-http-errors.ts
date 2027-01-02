import { NotFoundException } from '@nestjs/common';

/** One message for a missing queue or another user's. */
export const QUEUE_NOT_FOUND_MESSAGE = 'Queue not found';

/**
 * 404 `NOT_FOUND`: the single answer for a queue that is missing or another user's.
 * @returns {NotFoundException} The exception.
 */
export function queueNotFound(): NotFoundException {
  return new NotFoundException(QUEUE_NOT_FOUND_MESSAGE);
}
