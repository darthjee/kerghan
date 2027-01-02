import { Injectable } from '@nestjs/common';
import { IssuePresenter } from './issue-presenter.js';
import type { QueueEntryRecord } from './issue-queue-read-store.js';
import { queueEntryResponse, type QueueEntryResponse } from './issue-queue-response.js';
import type { IssuesPagination } from './issue-response.js';

/**
 * Entry rows to wire entries, used by the entry listing and by add. The issue objects come from one
 * `IssuePresenter.listing` call, so the query count does not depend on the number of entries.
 */
@Injectable()
export class IssueQueueEntryPresenter {
  /**
   * @param {IssuePresenter} issues - The one path from stored issues to the wire.
   */
  constructor(private readonly issues: IssuePresenter) {}

  /**
   * @param {QueueEntryRecord[]} records - The entries, in order.
   * @returns {Promise<QueueEntryResponse[]>} The wire entries, in the same order.
   */
  async present(records: QueueEntryRecord[]): Promise<QueueEntryResponse[]> {
    // Only the issue rows of the listing are used; its pagination block is discarded.
    const unused: IssuesPagination = { page: 1, perPage: records.length, total: records.length, totalPages: 1 };
    const { issues } = await this.issues.listing(records.map((record) => record.issue), unused);

    return records.map((record, index) => queueEntryResponse(
      record.position,
      { uuid: record.projectUuid, name: record.projectName },
      issues[index],
    ));
  }
}
