import { IsUUID } from 'class-validator';
import { LeaseDto } from './lease.dto.js';
import type { RenewClaimInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /projects/:projectId/issues/:issueId/claim/renew.json`: a required
 * `claimId` and the lease of `LeaseDto`.
 */
export class RenewClaimDto extends LeaseDto {
  @IsUUID()
    claimId!: string;
}

/**
 * Maps the validated body to the service input.
 * @param {RenewClaimDto} dto - The validated body.
 * @returns {RenewClaimInput} The input, the claim id lowercased.
 */
export function toRenewClaimInput(dto: RenewClaimDto): RenewClaimInput {
  return { claimId: dto.claimId.toLowerCase(), leaseSeconds: dto.leaseSeconds };
}
