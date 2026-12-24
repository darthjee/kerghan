/**
 * Shared support for the fake fidelity contract specs (`integrations-github.contract.*.spec.ts`):
 * the builder rows, the operation callers and the fake answers that the real
 * `IntegrationsGithubService` / `IntegrationsGithubIssueWriter` must match.
 */
import { FakeIntegrationsGithubService } from './fake-integrations-github.service.js';
import {
  forbidden,
  GithubCase,
  githubIssue,
  GithubOperation,
  githubPullRequest,
  githubRepo,
  issue,
  issueGone,
  issueMoved,
  issuePage,
  issueRedirectOffHost,
  issueRenamed,
  listingPage,
  notFound,
  notModified,
  rateLimited,
  redirect,
  repository,
  serverError,
  timeout,
  unauthorized,
} from './github-builders.js';
import { USER } from './integrations-github-fixtures.js';
import type { GithubServiceHarness } from './integrations-github-harness.js';
import type { IssueProbeResult, IssueResult, IssueUpdateResult } from '../../github/github-issue-results.js';
import type { RepoPageResult, RepoResult } from '../../github/github-repo-results.js';

export { USER };

/** The listing page every contract row reads. */
export const PAGE = 2;
/** The repository every contract row reads. */
export const REPO = githubRepo({ private: true });
/** The listing operations. */
export const LISTINGS: GithubOperation[] = ['listRepositories', 'listHandleRepositories'];
/** Every repository operation. */
export const ALL: GithubOperation[] = [...LISTINGS, 'getRepository'];
/** The repository the issue operations target. */
export const ISSUE_REPO = { githubId: 2 ** 31 + 777, owner: 'octo-org', name: 'widgets' };
/** The issue number the issue operations target. */
export const NUMBER = 42;
/** The diff the issue write sends. */
export const CHANGES = { title: 'New title', state: 'closed' as const };
/** Every issue operation. */
export const ISSUE_OPERATIONS: GithubOperation[] = ['getIssue', 'probeIssues', 'updateIssue'];
/** The issue operations that read or write one issue. */
export const ISSUE_READ_WRITE: GithubOperation[] = ['getIssue', 'updateIssue'];
/** The installation token mint path. */
export const MINT_PATH = '/app/installations/4242/access_tokens';

/** One contract row: a builder case, the operations it applies to, and whether it is unauthenticated. */
export type ContractRow = [string, () => GithubCase, GithubOperation[]];

/** The repository builder cases and the operations each applies to. */
export const AUTHENTICATED_ROWS: ContractRow[] = [
  ['listingPage', () => listingPage(PAGE, [REPO, githubRepo()], { hasNext: true, etag: 'W/"p2"' }), LISTINGS],
  ['listingPage (last page, no etag)', () => listingPage(PAGE, [], { etag: null }), LISTINGS],
  ['repository', () => repository(REPO), ['getRepository']],
  ['notModified', notModified, ALL],
  ['rateLimited', () => rateLimited(new Date('2026-01-01T02:00:00Z')), ALL],
  ['unauthorized', unauthorized, ALL],
  ['forbidden', forbidden, ALL],
  ['notFound', notFound, ALL],
  ['timeout', timeout, ALL],
  ['serverError', serverError, ALL],
  ['redirect', redirect, ALL],
];

/**
 * Calls one operation on the real service or the fake.
 * @param {Pick<GithubServiceHarness['service'], 'listRepositories' | 'listHandleRepositories' | 'getRepository'>} service - The service.
 * @param {GithubOperation} operation - The operation.
 * @param {number | null} integrationId - The integration, or `null`.
 * @returns {Promise<RepoPageResult | RepoResult>} The typed result.
 */
export function call(
  service: Pick<GithubServiceHarness['service'], 'listRepositories' | 'listHandleRepositories' | 'getRepository'>,
  operation: GithubOperation,
  integrationId: number | null,
): Promise<RepoPageResult | RepoResult> {
  switch (operation) {
    case 'listRepositories':
      return service.listRepositories(USER, integrationId as number, PAGE, 'W/"old"');
    case 'listHandleRepositories':
      return service.listHandleRepositories(USER, integrationId, 'octocat', PAGE, 'W/"old"');
    default:
      return service.getRepository(USER, integrationId, REPO.githubId);
  }
}

/**
 * Answers the same operation through the fake, scripted with the same builder.
 * @param {GithubCase} githubCase - The builder case.
 * @param {GithubOperation} operation - The operation.
 * @param {number | null} integrationId - The integration, or `null`.
 * @returns {Promise<RepoPageResult | RepoResult>} The fake's typed result.
 */
export function fakeResult(githubCase: GithubCase, operation: GithubOperation, integrationId: number | null): Promise<RepoPageResult | RepoResult> {
  const fake = new FakeIntegrationsGithubService();

  fake.script(integrationId, operation, operation === 'getRepository' ? REPO.githubId : PAGE, githubCase);

  return call(fake, operation, integrationId);
}

/** What an issue operation answers. */
export type IssueAnswer = IssueResult | IssueProbeResult | IssueUpdateResult;

/** The reads and the write, as the real services and the fake both offer them. */
export interface IssueServices {
  reads: Pick<GithubServiceHarness['service'], 'getIssue' | 'probeIssues'>;
  writer: Pick<GithubServiceHarness['writer'], 'updateIssue'>;
}

/**
 * Calls one issue operation on the real services or the fake.
 * @param {IssueServices} services - The reads and the writer.
 * @param {GithubOperation} operation - The operation.
 * @param {number} integrationId - The integration.
 * @returns {Promise<IssueAnswer>} The typed result.
 */
export function callIssue(services: IssueServices, operation: GithubOperation, integrationId: number): Promise<IssueAnswer> {
  switch (operation) {
    case 'getIssue':
      return services.reads.getIssue(USER, integrationId, ISSUE_REPO, NUMBER, 'W/"old"');
    case 'probeIssues':
      return services.reads.probeIssues(USER, integrationId, ISSUE_REPO);
    default:
      return services.writer.updateIssue(USER, integrationId, ISSUE_REPO, NUMBER, CHANGES);
  }
}

/**
 * Answers the same issue operation through the fake, scripted with the same builder.
 * @param {GithubCase} githubCase - The builder case.
 * @param {GithubOperation} operation - The operation.
 * @param {number} integrationId - The integration.
 * @returns {Promise<IssueAnswer>} The fake's typed result.
 */
export function fakeIssueResult(githubCase: GithubCase, operation: GithubOperation, integrationId: number): Promise<IssueAnswer> {
  const fake = new FakeIntegrationsGithubService();

  fake.script(integrationId, operation, operation === 'probeIssues' ? 0 : NUMBER, githubCase);

  return callIssue({ reads: fake, writer: fake.asWriter() }, operation, integrationId);
}

/** The issue builder cases and the operations each applies to. */
export const ISSUE_ROWS: ContractRow[] = [
  ['issue', () => issue(githubIssue({ body: null, state: 'closed' }), { etag: 'W/"i1"' }), ISSUE_READ_WRITE],
  ['issue (no etag)', () => issue(githubIssue(), { etag: null }), ISSUE_READ_WRITE],
  ['githubPullRequest', () => issue(githubPullRequest()), ISSUE_READ_WRITE],
  ['issuePage', () => issuePage([githubIssue()]), ['probeIssues']],
  ['issuePage (empty)', () => issuePage([]), ['probeIssues']],
  ['notModified', notModified, ISSUE_OPERATIONS],
  ['rateLimited', () => rateLimited(new Date('2026-01-01T02:00:00Z')), ISSUE_OPERATIONS],
  ['unauthorized', unauthorized, ISSUE_OPERATIONS],
  ['forbidden', forbidden, ISSUE_OPERATIONS],
  ['notFound', notFound, ISSUE_OPERATIONS],
  ['issueGone', issueGone, ISSUE_OPERATIONS],
  ['issueMoved', () => issueMoved(), ISSUE_OPERATIONS],
  ['redirect', redirect, ISSUE_OPERATIONS],
  ['issueRedirectOffHost', () => issueRedirectOffHost(), ISSUE_OPERATIONS],
  ['issueRenamed', () => issueRenamed(ISSUE_REPO, NUMBER, githubIssue(), { owner: 'renamed-org', name: 'gadgets' }), ISSUE_READ_WRITE],
  ['timeout', timeout, ISSUE_OPERATIONS],
  ['serverError', serverError, ISSUE_OPERATIONS],
];
