import { IsInt, Max, Min, ValidateIf } from 'class-validator';

/** The longest claim lease, in seconds (24 h). */
export const MAX_LEASE_SECONDS = 86_400;
/** The claim lease of a request that gives none, in seconds (1 h). */
export const DEFAULT_LEASE_SECONDS = 3_600;

/**
 * A claim lease: `leaseSeconds`, an integer from 1 to 86400, default 3600 (`null` rejected). It is
 * the `claim` object of `next.json` and the base of the renewal body.
 */
export class LeaseDto {
  @ValidateIf((_dto: LeaseDto, value: unknown) => value !== undefined)
  @IsInt()
  @Min(1)
  @Max(MAX_LEASE_SECONDS)
    leaseSeconds: number = DEFAULT_LEASE_SECONDS;
}
