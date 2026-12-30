import { Injectable } from '@nestjs/common';
import type { Issue } from './entities/issue.entity.js';
import { IssueClaimStore } from './issue-claim-store.js';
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
import { IssueSubIssuePresenter } from './issue-sub-issue-presenter.js';

/**
 * The one path from stored issues to the wire: it loads what an issue object adds to its row (the
 * link, the dependency counts, the labels, the parent, the sub-issue count and the claim), each in a batch per call, never one per issue.
 */
@Injectable()
export class IssuePresenter {
  /**
   * @param {IssueLinkPresenter} links - Builds the `link` member.
   * @param {IssueDependencyCounts} dependencyCounts - `blockedByCount`/`blockingCount`.
   * @param {IssueLabelStore} labels - The `labels` member.
   * @param {IssueSubIssuePresenter} subIssues - The `parent` and `subIssueCount` members.
   * @param {IssueClaimStore} claims - The `claim` member.
   */
  constructor(
    private readonly links: IssueLinkPresenter,
    private readonly dependencyCounts: IssueDependencyCounts,
    private readonly labels: IssueLabelStore,
    private readonly subIssues: IssueSubIssuePresenter,
    private readonly claims: IssueClaimStore,
  ) {}

  /**
   * One issue object.
   * @param {Issue} issue - The stored issue.
   * @returns {Promise<IssueResponse>} The wire shape.
   */
  async present(issue: Issue): Promise<IssueResponse> {
    const [links, counts, labels, parents, subIssueCounts, claims] = await Promise.all([
      this.links.forIssues([issue.id]),
      this.dependencyCounts.forIssue(issue.id),
      this.labels.forIssue(issue.id),
      this.subIssues.parents([issue.id]),
      this.subIssues.counts([issue.id]),
      this.claims.activeForIssues([issue.id]),
    ]);

    return issueResponse(issue, links.get(issue.id), counts, labels, {
      parent: parents.get(issue.id) ?? null,
      subIssueCount: subIssueCounts.get(issue.id) ?? 0,
    }, claims.get(issue.id)?.expiresAt);
  }

  /**
   * One listing page.
   * @param {IssueListRecord[]} issues - The page's rows, in order.
   * @param {IssuesPagination} pagination - The page and the filtered totals.
   * @returns {Promise<IssueListingResponse>} `{ issues, pagination }`.
   */
  async listing(issues: IssueListRecord[], pagination: IssuesPagination): Promise<IssueListingResponse> {
    const issueIds = issues.map((issue) => issue.id);
    const [links, counts, labels, parents, subIssueCounts, claims] = await Promise.all([
      this.links.forIssues(issueIds),
      this.dependencyCounts.forIssues(issueIds),
      this.labels.forIssues(issueIds),
      this.subIssues.parents(issueIds),
      this.subIssues.counts(issueIds),
      this.claims.activeForIssues(issueIds),
    ]);

    const expiries = new Map([...claims].map(([issueId, claim]) => [issueId, claim.expiresAt]));

    return issueListingResponse(issues, { links, counts, labels, parents, subIssueCounts, claims: expiries }, pagination);
  }
}
