import { IsString, IsUUID } from 'class-validator';

/** Request body for `POST /queues/:queueId/entries/add.json` and `.../remove.json`. */
export class QueueEntryDto {
  @IsString()
  @IsUUID('all')
    issueId!: string;
}
