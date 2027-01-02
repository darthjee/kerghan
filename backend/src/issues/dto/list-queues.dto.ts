import { IsInt, IsString, IsUUID, Max, Min, ValidateIf } from 'class-validator';
import { MAX_PER_PAGE } from './list-projects.dto.js';
import type { ListQueuesInput } from '../types/queues-api.types.js';

/**
 * Request body for `POST /queues/mine.json`. Every field is optional; an absent field takes its
 * default, while an explicit `null` or any invalid value answers `400`. Types are strict.
 */
export class ListQueuesDto {
  @IsInt()
  @Min(1)
    page: number = 1;

  @IsInt()
  @Min(1)
  @Max(MAX_PER_PAGE)
    perPage: number = 50;

  @ValidateIf((_dto: ListQueuesDto, value: unknown) => value !== undefined)
  @IsString()
  @IsUUID('all')
    issueId?: string;
}

/**
 * Maps the validated body to the service input.
 * @param {ListQueuesDto} dto - The validated body.
 * @returns {ListQueuesInput} The listing input.
 */
export function toListQueuesInput(dto: ListQueuesDto): ListQueuesInput {
  return { page: dto.page, perPage: dto.perPage, issueId: dto.issueId };
}
