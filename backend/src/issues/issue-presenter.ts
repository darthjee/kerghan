import { Injectable } from '@nestjs/common';
import type { Issue } from './entities/issue.entity.js';
import { IssueDependencyCounts } from './issue-dependency-counts.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueLinkPresenter } from './issue-link-presenter.js';
import {
  issueListingResponse,
  issueResponse,
  type IssueListingResponse,
  type IssueResponse,
  type IssuesPagination,
} from './issue-response.js';
import type { IssueListRecord } from './issue-store.js';

/**
 * The one path from stored issues to the wire: it loads what an issue object adds to its row (the
 * link, the dependency counts and the labels), each with one query per call, never one per issue.
 */
@Injectable()
export class IssuePresenter {
  /**
   * @param {IssueLinkPresenter} links - Builds the `link` member.
   * @param {IssueDependencyCounts} dependencyCounts - `blockedByCount`/`blockingCount`.
   * @param {IssueLabelStore} labels - The `labels` member.
   */
  constructor(
    private readonly links: IssueLinkPresenter,
    private readonly dependencyCounts: IssueDependencyCounts,
    private readonly labels: IssueLabelStore,
  ) {}

  /**
   * One issue object.
   * @param {Issue} issue - The stored issue.
   * @returns {Promise<IssueResponse>} The wire shape.
   */
  async present(issue: Issue): Promise<IssueResponse> {
    const [links, counts, labels] = await Promise.all([
      this.links.forIssues([issue.id]),
      this.dependencyCounts.forIssue(issue.id),
      this.labels.forIssue(issue.id),
    ]);

    return issueResponse(issue, links.get(issue.id), counts, labels);
  }

  /**
   * One listing page.
   * @param {IssueListRecord[]} issues - The page's rows, in order.
   * @param {IssuesPagination} pagination - The page and the filtered totals.
   * @returns {Promise<IssueListingResponse>} `{ issues, pagination }`.
   */
  async listing(issues: IssueListRecord[], pagination: IssuesPagination): Promise<IssueListingResponse> {
    const issueIds = issues.map((issue) => issue.id);
    const [links, counts, labels] = await Promise.all([
      this.links.forIssues(issueIds),
      this.dependencyCounts.forIssues(issueIds),
      this.labels.forIssues(issueIds),
    ]);

    return issueListingResponse(issues, { links, counts, labels }, pagination);
  }
}
