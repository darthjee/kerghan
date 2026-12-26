import { Transform } from 'class-transformer';
import { IsInt, IsString, Max, Min } from 'class-validator';
import { MAX_PER_PAGE, MAX_SEARCH_CODE_POINTS } from './list-projects.dto.js';
import { MaxCodePoints, trimString } from '../../core/code-points.validator.js';
import type { SearchIssuesInput } from '../types/issues-api.types.js';

/**
 * Request body for `POST /issues/search.json` (`docs/agents/backend/routes/issues/issues.md`), with
 * the validation and defaults of `ListIssuesDto` and no `state` filter. Every field is optional;
 * an absent field takes its default, while an explicit `null` or any invalid value answers `400`.
 * Types are strict (`"1"` is not a number).
 */
export class SearchIssuesDto {
  @IsInt()
  @Min(1)
    page: number = 1;

  @IsInt()
  @Min(1)
  @Max(MAX_PER_PAGE)
    perPage: number = 50;

  @Transform(trimString)
  @IsString()
  @MaxCodePoints(MAX_SEARCH_CODE_POINTS)
    search: string = '';
}

/**
 * Maps the validated body to the service input.
 * @param {SearchIssuesDto} dto - The validated body.
 * @returns {SearchIssuesInput} The search input.
 */
export function toSearchIssuesInput(dto: SearchIssuesDto): SearchIssuesInput {
  return { page: dto.page, perPage: dto.perPage, search: dto.search };
}
