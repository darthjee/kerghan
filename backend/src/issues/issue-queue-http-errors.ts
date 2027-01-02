import { ConflictException, NotFoundException } from '@nestjs/common';
import { ErrorCodes } from '../core/error-codes.js';

/** One message for a missing queue or another user's. */
export const QUEUE_NOT_FOUND_MESSAGE = 'Queue not found';

/**
 * 404 `NOT_FOUND`: the single answer for a queue that is missing or another user's.
 * @returns {NotFoundException} The exception.
 */
export function queueNotFound(): NotFoundException {
  return new NotFoundException(QUEUE_NOT_FOUND_MESSAGE);
}

/**
 * 409 `QUEUES_LIMIT_REACHED`: the caller already has the maximum number of queues.
 * @returns {ConflictException} The exception.
 */
export function queuesLimitReached(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUES_LIMIT_REACHED,
    message: 'You reached the maximum number of queues',
  });
}

/**
 * 409 `QUEUE_ENTRIES_LIMIT_REACHED`: an add to a full queue.
 * @returns {ConflictException} The exception.
 */
export function queueEntriesLimitReached(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUE_ENTRIES_LIMIT_REACHED,
    message: 'This queue reached the maximum number of issues',
  });
}

/**
 * 409 `QUEUE_NAME_TAKEN`: another queue of the caller has this name.
 * @returns {ConflictException} The exception.
 */
export function queueNameTaken(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUE_NAME_TAKEN,
    message: 'A queue with this name already exists',
  });
}

/**
 * 409 `QUEUE_ENTRY_ALREADY_EXISTS`: an add of an issue the queue already holds.
 * @returns {ConflictException} The exception.
 */
export function queueEntryAlreadyExists(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUE_ENTRY_ALREADY_EXISTS,
    message: 'This issue is already in the queue',
  });
}

/**
 * 409 `QUEUE_ENTRY_NOT_FOUND`: a removal of an issue the queue does not hold.
 * @returns {ConflictException} The exception.
 */
export function queueEntryNotFound(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUE_ENTRY_NOT_FOUND,
    message: 'This issue is not in the queue',
  });
}

/**
 * 409 `QUEUE_REORDER_STALE`: a reorder list that is not exactly the membership.
 * @returns {ConflictException} The exception.
 */
export function queueReorderStale(): ConflictException {
  return new ConflictException({
    code: ErrorCodes.QUEUE_REORDER_STALE,
    message: 'The queue changed; reload and try again',
  });
}
