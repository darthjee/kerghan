import { Transform } from 'class-transformer';
import { IsString } from 'class-validator';
import { MaxCodePoints, MinCodePoints, trimString } from '../../core/code-points.validator.js';

/** The longest queue name, after trimming, in code points. */
export const MAX_QUEUE_NAME_CODE_POINTS = 100;

/**
 * Request body for `POST /queues/create.json` and `POST /queues/:queueId/edit.json`: `name`
 * (required, trimmed, 1 to 100 code points; blank and `null` rejected).
 */
export class QueueNameDto {
  @Transform(trimString)
  @IsString()
  @MinCodePoints(1)
  @MaxCodePoints(MAX_QUEUE_NAME_CODE_POINTS)
    name!: string;
}
