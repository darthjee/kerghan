import { integrationRef } from './integration-refs.js';
import type { IssuesDbHarness } from './issues-db-harness.js';
import { seedProject, type SeededProject } from './issues-seeds.js';
import type { GithubIssue, GithubOpenIssue, OpenIssuePageResult } from '../../../integrations/integrations-github.public.js';
import { githubIssue } from '../../../integrations/tests/support/github-builders.js';
import { seedUser } from '../../../repositories/tests/support/two-user-baseline.js';
import { IssueImport } from '../../entities/issue-import.entity.js';
import { IssueImportStore } from '../../issue-import-store.js';
import { ISSUES_IMPORT_JOB } from '../../jobs/issues-import.job.js';
import { stampOf } from '../../timestamps.js';

/** The two integrations that list the fixture's repository, in candidate order. */
export const INTEGRATION_ID = 41;
/** The second candidate. */
export const SECOND_INTEGRATION_ID = 42;
/** The fixture repository's internal id. */
export const REPOSITORY_ID = 7001;

/** A user with a project on a repository that two integrations can read. */
export interface ImportWorld {
  userId: number;
  project: SeededProject;
}

/** Each test gets its own hour, so rate-limit pauses of an earlier one have ended. */
let run = 0;

/**
 * Resets the fakes and seeds the owner, the repository, its integrations and the project.
 * @param harness - The harness.
 * @returns The world.
 */
export async function buildImportWorld(harness: IssuesDbHarness): Promise<ImportWorld> {
  run += 1;
  harness.clock.set(new Date(Date.UTC(2026, 5, 1, 12) + run * 3_600_000));
  harness.repositories.reset();
  harness.workers.reset();
  harness.github.calls.length = 0;

  const userId = await seedUser(harness.ds, 'owner');

  harness.repositories.seed(userId, {
    repositoryId: REPOSITORY_ID,
    githubId: 700,
    owner: 'CANARYowner',
    name: 'CANARYrepo',
    integrationSourceIds: [INTEGRATION_ID, SECOND_INTEGRATION_ID],
  });
  harness.github.setUsable(userId, [integrationRef(INTEGRATION_ID), integrationRef(SECOND_INTEGRATION_ID)]);

  return { userId, project: await seedProject(harness.ds, userId, { repositoryId: REPOSITORY_ID }) };
}

/**
 * A listed issue, without a relationship hint unless given.
 * @param attributes - Overrides.
 * @returns The entry.
 */
export function listed(attributes: Partial<GithubIssue> & { needsReconcile?: boolean } = {}): GithubOpenIssue {
  const { needsReconcile = false, ...issue } = attributes;

  return { ...githubIssue(issue), needsReconcile };
}

/**
 * @param issues - The page's entries.
 * @param hasNext - Whether a next page exists.
 * @returns The listing answer.
 */
export function openPage(issues: GithubOpenIssue[], hasNext = false): OpenIssuePageResult {
  return { kind: 'ok', issues, ignored: 0, hasNext };
}

/**
 * Starts a run, as the routes do.
 * @param harness - The harness.
 * @param projectId - The project.
 * @returns The row.
 */
export function startRun(harness: IssuesDbHarness, projectId: number): Promise<IssueImport> {
  return harness.ds.transaction((manager) => harness.get(IssueImportStore).start(manager, projectId, stampOf(harness.clock)));
}

/**
 * Starts a run and performs its job (the reconciles it enqueues are not run).
 * @param harness - The harness.
 * @param projectId - The project.
 * @returns The stored state afterwards.
 */
export async function runImport(harness: IssuesDbHarness, projectId: number): Promise<IssueImport> {
  await startRun(harness, projectId);
  harness.workers.enqueue(ISSUES_IMPORT_JOB, { projectId });
  await harness.workers.runNext();

  return stateOf(harness, projectId);
}

/**
 * @param harness - The harness.
 * @param projectId - The project.
 * @returns The stored import state.
 */
export function stateOf(harness: IssuesDbHarness, projectId: number): Promise<IssueImport> {
  return harness.ds.getRepository(IssueImport).findOneByOrFail({ projectId });
}

/**
 * Waits until the GitHub fake has been called `count` times.
 * @param harness - The harness.
 * @param count - The number of GitHub calls.
 * @returns Once reached.
 */
export async function githubCalled(harness: IssuesDbHarness, count: number): Promise<void> {
  while (harness.github.githubCalls().length < count) await new Promise((resolve) => setTimeout(resolve, 5));
}
