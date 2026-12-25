import { IsUUID } from 'class-validator';
import type { BlockedByRemoveInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /projects/:projectId/issues/:issueId/blocked-by/remove.json`:
 * `blockingIssueId` is the other issue's public uuid (never an internal or GitHub id), and may
 * belong to a different project of the same caller.
 */
export class BlockedByRemoveDto {
  @IsUUID()
    blockingIssueId!: string;
}

/**
 * Maps the validated body to the service input.
 * @param {BlockedByRemoveDto} dto - The validated body.
 * @returns {BlockedByRemoveInput} The remove input.
 */
export function toBlockedByRemoveInput(dto: BlockedByRemoveDto): BlockedByRemoveInput {
  return { blockingIssueId: dto.blockingIssueId };
}
