import { IsInt, Max, Min } from 'class-validator';
import { MAX_PER_PAGE } from './list-projects.dto.js';
import type { ListQueueEntriesInput } from '../types/queues-api.types.js';

/**
 * Request body for `POST /queues/:queueId/entries.json`: optional `page` and `perPage`; an explicit
 * `null` or any invalid value answers `400`.
 */
export class ListQueueEntriesDto {
  @IsInt()
  @Min(1)
    page: number = 1;

  @IsInt()
  @Min(1)
  @Max(MAX_PER_PAGE)
    perPage: number = 50;
}

/**
 * Maps the validated body to the service input.
 * @param {ListQueueEntriesDto} dto - The validated body.
 * @returns {ListQueueEntriesInput} The listing input.
 */
export function toListQueueEntriesInput(dto: ListQueueEntriesDto): ListQueueEntriesInput {
  return { page: dto.page, perPage: dto.perPage };
}
