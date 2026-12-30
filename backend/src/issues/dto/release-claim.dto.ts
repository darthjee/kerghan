import { IsUUID, ValidateIf } from 'class-validator';
import type { ReleaseClaimInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /projects/:projectId/issues/:issueId/release.json`: an optional `claimId`
 * (`null` rejected). Without it any session of the owner releases the claim.
 */
export class ReleaseClaimDto {
  @ValidateIf((_dto: ReleaseClaimDto, value: unknown) => value !== undefined)
  @IsUUID()
    claimId?: string;
}

/**
 * Maps the validated body to the service input.
 * @param {ReleaseClaimDto} dto - The validated body.
 * @returns {ReleaseClaimInput} The input, the claim id lowercased or `null`.
 */
export function toReleaseClaimInput(dto: ReleaseClaimDto): ReleaseClaimInput {
  return { claimId: dto.claimId?.toLowerCase() ?? null };
}
