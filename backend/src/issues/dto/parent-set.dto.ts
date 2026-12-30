import { IsUUID } from 'class-validator';
import type { ParentSetInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /projects/:projectId/issues/:issueId/parent/set.json`: `parentIssueId` is
 * the parent's public uuid (never an internal or GitHub id), and may belong to a different project
 * of the same caller.
 */
export class ParentSetDto {
  @IsUUID()
    parentIssueId!: string;
}

/**
 * Maps the validated body to the service input.
 * @param {ParentSetDto} dto - The validated body.
 * @returns {ParentSetInput} The set input.
 */
export function toParentSetInput(dto: ParentSetDto): ParentSetInput {
  return { parentIssueId: dto.parentIssueId };
}
