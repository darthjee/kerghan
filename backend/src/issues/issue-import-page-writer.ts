import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { duplicateEntryIndex, LINK_USER_GITHUB_ISSUE_INDEX } from './duplicate-entry.js';
import type { IssuesProject } from './entities/issues-project.entity.js';
import { githubValues } from './github-values.js';
import { IssueImportSkipStore } from './issue-import-skip-store.js';
import { type ImportRun, IssueImportStore } from './issue-import-store.js';
import { IssueLabelStore } from './issue-label-store.js';
import { IssueLinkStore } from './issue-link-store.js';
import { IssueStore } from './issue-store.js';
import { IssuesConfig } from './issues-config.js';
import { ProjectStore } from './project-store.js';
import { stampOf, wholeSeconds } from './timestamps.js';
import { Clock } from '../core/clock.js';
import type { GithubOpenIssue } from '../integrations/integrations-github.public.js';

/** The run a page belongs to, and what the project looked like when it started walking. */
export interface PageContext {
  run: ImportRun;
  projectId: number;
  userId: number;
  repositoryId: number;
}

/** One listing page. */
export interface ListedPage {
  issues: GithubOpenIssue[];
  hasNext: boolean;
}

/** The totals of a run so far. */
export interface ImportProgress {
  imported: number;
  skipped: number;
  capReached: boolean;
  /** The new links whose listing entry hints at a parent or blockers. */
  hinted: number[];
}

/** What writing a page came to: written, or why the run stops here. */
export type PageWrite =
  | { kind: 'written' }
  | { kind: 'project_gone' }
  | { kind: 'superseded' }
  | { kind: 'repository_changed' };

/** The locked project and what the page's issues are checked against. */
interface Room {
  project: IssuesProject;
  /** The GitHub ids already linked by the user, or recorded as skipped by the project. */
  known: Set<number>;
  issueCount: number;
}

/**
 * Writes one listing page in one transaction under the project row lock
 * (`docs/agents/specs/next-workable-issue/import.md#import-rules`): it re-checks that the run is
 * still the current one and the repository unchanged, reads the linked and skipped ids, writes each
 * new issue in a savepoint (so a lost duplicate race is a skip that leaves no orphan issue),
 * respects the cap and stores the counts and heartbeat. No GitHub call is made here, no marker is
 * created and nothing is enqueued.
 */
@Injectable()
export class IssueImportPageWriter {
  /**
   * @param {ProjectStore} projects - The locked project.
   * @param {IssueImportStore} imports - The run's state.
   * @param {IssueImportSkipStore} skips - The recorded skips.
   * @param {IssueStore} issues - The issue writes and the cap count.
   * @param {IssueLinkStore} links - The link reads and writes.
   * @param {IssueLabelStore} labels - The issues' labels.
   * @param {IssuesConfig} config - Supplies `maxIssuesPerProject`.
   * @param {DataSource} dataSource - Opens the transaction.
   * @param {Clock} clock - The time source.
   */
  constructor(
    private readonly projects: ProjectStore,
    private readonly imports: IssueImportStore,
    private readonly skips: IssueImportSkipStore,
    private readonly issues: IssueStore,
    private readonly links: IssueLinkStore,
    private readonly labels: IssueLabelStore,
    private readonly config: IssuesConfig,
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Writes the page, then adds what it wrote to `progress` (only once committed).
   * @param {PageContext} context - The run.
   * @param {ListedPage} page - The listing page.
   * @param {ImportProgress} progress - The run's totals, updated on success.
   * @returns {Promise<PageWrite>} Whether it was written.
   */
  async write(context: PageContext, page: ListedPage, progress: ImportProgress): Promise<PageWrite> {
    const next: ImportProgress = { ...progress, hinted: [...progress.hinted] };
    const result = await this.dataSource.transaction((manager) => this.#writeIn(manager, context, page, next));

    if (result.kind === 'written') Object.assign(progress, next);

    return result;
  }

  /**
   * @param {EntityManager} manager - The page's transaction.
   * @param {PageContext} context - The run.
   * @param {ListedPage} page - The listing page.
   * @param {ImportProgress} next - The totals with this page.
   * @returns {Promise<PageWrite>} Whether it was written.
   */
  async #writeIn(manager: EntityManager, context: PageContext, page: ListedPage, next: ImportProgress): Promise<PageWrite> {
    const project = await this.projects.findLiveById(context.projectId, manager, { lock: true });

    if (project === null) return { kind: 'project_gone' };

    const row = await this.imports.findByProject(manager, project.id, { lock: true });

    if (row?.state !== 'running' || row.startedAt.getTime() !== context.run.startedAt.getTime()) return { kind: 'superseded' };
    if (project.repositoryId !== context.repositoryId) return { kind: 'repository_changed' };

    await this.#writeIssues(manager, context, await this.#room(manager, context, project, page), page, next);

    const { imported, skipped, capReached } = next;

    await this.imports.recordPage(manager, row.id, { imported, skipped, capReached }, stampOf(this.clock));

    return { kind: 'written' };
  }

  /**
   * @param {EntityManager} manager - The page's transaction.
   * @param {PageContext} context - The run.
   * @param {IssuesProject} project - The locked project.
   * @param {ListedPage} page - The listing page.
   * @returns {Promise<Room>} What the page's issues are checked against, read under the lock.
   */
  async #room(manager: EntityManager, context: PageContext, project: IssuesProject, page: ListedPage): Promise<Room> {
    const ids = page.issues.map((issue) => issue.id);
    const linked = await this.links.linkedAmong(manager, context.userId, ids);
    const skipped = await this.skips.recordedAmong(manager, project.id, ids);

    return {
      project,
      known: new Set([...linked, ...skipped]),
      issueCount: await this.issues.countInProject(manager, project.id),
    };
  }

  /**
   * Imports the page's issues, oldest first, until the first one the cap refuses.
   * @param {EntityManager} manager - The page's transaction.
   * @param {PageContext} context - The run.
   * @param {Room} room - The locked project and the known ids.
   * @param {ListedPage} page - The listing page.
   * @param {ImportProgress} next - The totals, updated here.
   * @returns {Promise<void>}
   */
  async #writeIssues(manager: EntityManager, context: PageContext, room: Room, page: ListedPage, next: ImportProgress): Promise<void> {
    const max = this.config.maxIssuesPerProject;

    for (const issue of page.issues.filter((entry) => !entry.isPullRequest)) {
      if (room.known.has(issue.id)) {
        next.skipped += 1;
      } else if (room.issueCount >= max) {
        next.capReached = true;
        return;
      } else {
        await this.#importOne(manager, context, room, issue, next);
      }
    }

    if (room.issueCount >= max && page.hasNext) next.capReached = true;
  }

  /**
   * One issue in a savepoint: a GitHub issue linked meanwhile is a skip, and its issue row is
   * rolled back.
   * @param {EntityManager} manager - The page's transaction.
   * @param {PageContext} context - The run.
   * @param {Room} room - The locked project.
   * @param {GithubOpenIssue} github - The listed issue.
   * @param {ImportProgress} next - The totals, updated here.
   * @returns {Promise<void>}
   */
  async #importOne(manager: EntityManager, context: PageContext, room: Room, github: GithubOpenIssue, next: ImportProgress): Promise<void> {
    try {
      const linkId = await manager.transaction((nested) => this.#insert(nested, context.userId, room.project.id, github));

      room.issueCount += 1;
      next.imported += 1;
      if (github.needsReconcile) next.hinted.push(linkId);
    } catch (error) {
      if (duplicateEntryIndex(error) !== LINK_USER_GITHUB_ISSUE_INDEX) throw error;

      next.skipped += 1;
    }

    room.known.add(github.id);
  }

  /**
   * The issue, its labels and its `linked` link whose base snapshot equals them, with no ETag.
   * @param {EntityManager} manager - The savepoint.
   * @param {number} userId - The project's owner.
   * @param {number} projectId - The project.
   * @param {GithubOpenIssue} github - The listed issue.
   * @returns {Promise<number>} The new link's internal id.
   */
  async #insert(manager: EntityManager, userId: number, projectId: number, github: GithubOpenIssue): Promise<number> {
    const values = githubValues(github);
    const now = stampOf(this.clock);
    const issue = await this.issues.insert(manager, {
      uuid: randomUUID(), projectId, ...values, createdAt: now, updatedAt: this.clock.now(),
    });

    if (github.labels.length > 0) await this.labels.replace(manager, issue.id, github.labels, now);

    const link = await this.links.insert(manager, {
      userId,
      issueId: issue.id,
      githubIssueId: github.id,
      githubNumber: github.number,
      baseTitle: values.title,
      baseBody: values.body,
      baseState: values.state,
      baseLabels: github.labels,
      githubUpdatedAt: wholeSeconds(github.updatedAt),
      etag: null,
      now,
    });

    return link.id;
  }
}
