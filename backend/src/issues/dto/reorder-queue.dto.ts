import { ArrayMaxSize, IsArray, IsString, IsUUID } from 'class-validator';
import { NoCaseInsensitiveDuplicates } from './no-case-insensitive-duplicates.js';
import { MAX_ENTRIES_PER_QUEUE } from '../issue-queue-limits.js';

/**
 * Request body for `POST /queues/:queueId/entries/reorder.json`: `issueIds` (required, 0 to 5,000
 * uuids, no case-insensitive duplicates), the complete membership in its new order.
 */
export class ReorderQueueDto {
  @IsArray()
  @ArrayMaxSize(MAX_ENTRIES_PER_QUEUE)
  @IsString({ each: true })
  @IsUUID('all', { each: true })
  @NoCaseInsensitiveDuplicates()
    issueIds!: string[];
}

/**
 * Maps the validated body to the service input.
 * @param {ReorderQueueDto} dto - The validated body.
 * @returns {string[]} The ids, lowercased, in request order.
 */
export function toReorderIssueIds(dto: ReorderQueueDto): string[] {
  return dto.issueIds.map((id) => id.toLowerCase());
}
