import { seedIssue, seedLink, seedProject, seedSubIssue, type SeededIssue } from './issues-seeds.js';
import { useReconcileHarness } from './reconcile-harness.js';
import { githubCase, SYNC_INTEGRATION, SYNC_NUMBER, SYNC_REPOSITORY_ID, type SyncWorld } from './sync-fixture.js';
import type { DependencyOperation } from '../../../integrations/tests/support/fake-integrations-github.service.js';
import { IssueGithubLink } from '../../entities/issue-github-link.entity.js';
import { IssueSubIssue } from '../../entities/issue-sub-issue.entity.js';
import { IssueParentRemovalQueue } from '../../issue-parent-removal-queue.js';

export const PARENT_NUMBER = 77;
export const PARENT_GITHUB_ID = 900_100;
export const OTHER_GITHUB_ID = 900_200;
export const NONE = { kind: 'not_found' } as const;
export const OK = { kind: 'ok' } as const;
export const parentIs = (parentId: number) => ({ kind: 'ok', parentId }) as const;

/**
 * The helpers of the parent sync specs, on top of `useReconcileHarness` (the world's issue is always
 * the sub-issue). Call it once at the top of the spec's `describe`.
 * @returns The reconcile harness views and the parent helpers.
 */
export function useParentSync() {
  const reconcile = useReconcileHarness();
  const { harness, world, calls } = reconcile;
  const rowOf = (childIssueId: number) => harness.ds.getRepository(IssueSubIssue).findOneBy({ childIssueId });
  const queue = () => harness.get(IssueParentRemovalQueue);
  const callsOf = (operation: DependencyOperation) => calls().filter((call) => call.operation === operation);
  const script = (operation: DependencyOperation, number: number, ...answers: Parameters<typeof harness.github.scriptDependency>[3][]) => {
    harness.github.scriptDependency(SYNC_INTEGRATION, operation, number, ...answers);
  };

  /** A world whose `GET` answers, with `getParentIssue` answering `parents`. */
  async function arrange(...parents: Parameters<typeof harness.github.scriptDependency>[3][]): Promise<SyncWorld> {
    const w = await world();

    harness.github.script(SYNC_INTEGRATION, 'getIssue', SYNC_NUMBER, githubCase());
    if (parents.length > 0) script('getParentIssue', SYNC_NUMBER, ...parents);

    return w;
  }

  /** Another issue of the project, linked unless `githubIssueId` is `null`. */
  async function relative(w: SyncWorld, githubIssueId: number | null, projectId = w.projectId, number = PARENT_NUMBER): Promise<SeededIssue> {
    const issue = await seedIssue(harness.ds, projectId);

    if (githubIssueId !== null) await seedLink(harness.ds, { userId: w.userId, issueId: issue.id, githubIssueId, githubNumber: number });

    return issue;
  }

  /** A project of the user on a second repository of the given owner. */
  async function projectOn(w: SyncWorld, owner: string, status: 'added' | 'unavailable' = 'added') {
    const repositoryId = SYNC_REPOSITORY_ID + 1;

    harness.repositories.seed(w.userId, { repositoryId, githubId: 701, owner, name: 'other', status, integrationSourceIds: [SYNC_INTEGRATION] });

    return seedProject(harness.ds, w.userId, { repositoryId });
  }

  const attach = (w: SyncWorld, parent: SeededIssue, extra: { syncedAt?: Date; syncFailedReason?: string } = {}) => (
    seedSubIssue(harness.ds, { parentIssueId: parent.id, childIssueId: w.issueId, ...extra })
  );
  const childGithubId = async (w: SyncWorld) => Number((await harness.ds.getRepository(IssueGithubLink).findOneByOrFail({ id: w.linkId })).githubIssueId);

  return { ...reconcile, rowOf, queue, callsOf, script, arrange, relative, projectOn, attach, childGithubId };
}
