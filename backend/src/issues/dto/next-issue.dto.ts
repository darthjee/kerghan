import { Transform, Type } from 'class-transformer';
import { IsObject, IsString, IsUUID, Matches, ValidateIf, ValidateNested } from 'class-validator';
import { IsLabelSet, trimLabelNames } from './label-names.js';
import { LeaseDto } from './lease.dto.js';
import { FULL_NAME_FORMAT } from '../../repositories/repositories.public.js';
import type { NextIssueInput } from '../types/issues-api.types.js';

/** The most names one label filter of `next.json` may hold. */
export const MAX_FILTER_LABELS = 20;

/**
 * Whether an optional field was sent; `null` counts as sent, so it is rejected.
 * @param {NextIssueDto} _dto - The body.
 * @param {unknown} value - The field's value.
 * @returns {boolean} `true` when it must be validated.
 */
const given = (_dto: NextIssueDto, value: unknown): boolean => value !== undefined;

/**
 * Request body for `POST /issues/next.json`
 * (`docs/agents/specs/next-workable-issue/next-issue.md#route`). Every field but `repository` is
 * optional and `null` is rejected.
 */
export class NextIssueDto {
  @IsString()
  @Matches(FULL_NAME_FORMAT, { message: 'repository must be owner/name' })
    repository!: string;

  @ValidateIf(given)
  @Transform(trimLabelNames)
  @IsLabelSet(MAX_FILTER_LABELS)
    labels: string[] = [];

  @ValidateIf(given)
  @Transform(trimLabelNames)
  @IsLabelSet(MAX_FILTER_LABELS)
    excludeLabels: string[] = [];

  @ValidateIf(given)
  @IsUUID()
    epic?: string;

  @ValidateIf(given)
  @Transform(trimLabelNames)
  @IsLabelSet(MAX_FILTER_LABELS)
    priorityLabels: string[] = [];

  @ValidateIf(given)
  @IsObject()
  @ValidateNested()
  @Type(() => LeaseDto)
    claim?: LeaseDto;
}

/**
 * Maps the validated body to the service input.
 * @param {NextIssueDto} dto - The validated body.
 * @returns {NextIssueInput} The input, with `null` for no epic and no claim.
 */
export function toNextIssueInput(dto: NextIssueDto): NextIssueInput {
  return {
    repository: dto.repository,
    labels: dto.labels,
    excludeLabels: dto.excludeLabels,
    epic: dto.epic ?? null,
    priorityLabels: dto.priorityLabels,
    claim: dto.claim ? { leaseSeconds: dto.claim.leaseSeconds } : null,
  };
}
