import { IsUUID } from 'class-validator';
import type { BlockedByAddInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /projects/:projectId/issues/:issueId/blocked-by/add.json`:
 * `blockingIssueId` is the other issue's public uuid (never an internal or GitHub id), and may
 * belong to a different project of the same caller.
 */
export class BlockedByAddDto {
  @IsUUID()
    blockingIssueId!: string;
}

/**
 * Maps the validated body to the service input.
 * @param {BlockedByAddDto} dto - The validated body.
 * @returns {BlockedByAddInput} The add input.
 */
export function toBlockedByAddInput(dto: BlockedByAddDto): BlockedByAddInput {
  return { blockingIssueId: dto.blockingIssueId };
}
