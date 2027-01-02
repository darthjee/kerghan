import { Transform, Type } from 'class-transformer';
import {
  IsObject, IsString, IsUUID, Matches, ValidateBy, ValidateIf, ValidateNested, type ValidationArguments,
} from 'class-validator';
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
 * Whether `repository` must be validated: always without a queue, and whenever it is sent.
 * @param {NextIssueDto} dto - The body.
 * @param {unknown} value - The field's value.
 * @returns {boolean} `true` when it must be validated.
 */
const repositoryGiven = (dto: NextIssueDto, value: unknown): boolean => dto.queue === undefined || given(dto, value);

/**
 * Refuses a non-empty list in a request naming a queue, whose own order is the selection order.
 * Any other value is left to the label-set rules.
 * @returns {PropertyDecorator} The decorator.
 */
function IsEmptyWithQueue(): PropertyDecorator {
  return ValidateBy({
    name: 'isEmptyWithQueue',
    validator: {
      validate: (value: unknown, args?: ValidationArguments): boolean => (args?.object as NextIssueDto).queue === undefined
        || !Array.isArray(value) || value.length === 0,
      defaultMessage: (): string => '$property cannot be used with queue',
    },
  });
}

/**
 * Request body for `POST /issues/next.json`
 * (`docs/agents/backend/routes/issues/next-issue.md#route`). `repository` is required without a
 * `queue`; every other field is optional. `null` is rejected everywhere.
 */
export class NextIssueDto {
  @ValidateIf(given)
  @IsUUID()
    queue?: string;

  @ValidateIf(repositoryGiven)
  @IsString()
  @Matches(FULL_NAME_FORMAT, { message: 'repository must be owner/name' })
    repository?: string;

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
  @IsEmptyWithQueue()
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
    queue: dto.queue,
    labels: dto.labels,
    excludeLabels: dto.excludeLabels,
    epic: dto.epic ?? null,
    priorityLabels: dto.priorityLabels,
    claim: dto.claim ? { leaseSeconds: dto.claim.leaseSeconds } : null,
  };
}
