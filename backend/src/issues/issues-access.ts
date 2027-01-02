import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, In, Repository, type SelectQueryBuilder } from 'typeorm';
import { IssueGithubLink } from './entities/issue-github-link.entity.js';
import { IssueQueue } from './entities/issue-queue.entity.js';
import { Issue } from './entities/issue.entity.js';
import { IssuesProject } from './entities/issues-project.entity.js';
import { issueNotFound } from './issue-http-errors.js';
import { queueNotFound } from './issue-queue-http-errors.js';
import { projectNotFound } from './project-http-errors.js';

/** Options of the access lookups. */
export interface AccessOptions {
  /** Take `FOR UPDATE` on the row (needs a transaction `manager`). */
  lock?: boolean;
}

/**
 * The single access check of the module: the one place that answers "this user's live project,
 * or 404" (`docs/agents/modules/issues/security.md`). Issues carry no owner: they derive access
 * from their project, so no other code filters by `user_id` for access. The project lock taken
 * here is the first lock of the lock order (projects, issues, dependency edges, sub-issue rows, links, markers, queues, queue entries).
 */
@Injectable()
export class IssuesAccess {
  /**
   * @param {Repository<IssuesProject>} projects - The default-connection project repository.
   * @param {Repository<Issue>} issues - The default-connection issue repository.
   * @param {Repository<IssueQueue>} queues - The default-connection queue repository.
   */
  constructor(
    @InjectRepository(IssuesProject) private readonly projects: Repository<IssuesProject>,
    @InjectRepository(Issue) private readonly issues: Repository<Issue>,
    @InjectRepository(IssueQueue) private readonly queues: Repository<IssueQueue>,
  ) {}

  /**
   * Finds the user's live project by its public uuid. A missing, another user's and a deleted
   * project all answer the same `404`.
   * @param {number} userId - The authenticated user's id.
   * @param {string} projectUuid - The project's public id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @param {AccessOptions} [options] - `lock` takes `FOR UPDATE` on the project row.
   * @returns {Promise<IssuesProject>} The live project.
   * @throws {NotFoundException} `NOT_FOUND` when no live project of this user has that uuid.
   */
  async findLiveProject(
    userId: number,
    projectUuid: string,
    manager?: EntityManager,
    options: AccessOptions = {},
  ): Promise<IssuesProject> {
    const repository = manager ? manager.getRepository(IssuesProject) : this.projects;
    const project = await repository.findOne({
      where: { uuid: projectUuid, userId, deletedToken: 0 },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });

    if (!project) {
      throw projectNotFound();
    }

    return project;
  }

  /**
   * Locks (`FOR UPDATE`) every live project of the user, by ascending id: the first lock of a write
   * that must see the user's whole issue hierarchy still (a parent set or pulled, a queue claim).
   * The ids are read first, without a lock, and the rows then locked by primary key only: locking
   * through a `user_id` index would take its records before the rows, the reverse of a project
   * deletion (row, then the index its `deleted_token` is in), and the two would deadlock.
   * @param {number} userId - The owner.
   * @param {EntityManager} manager - The transaction's manager.
   * @returns {Promise<number[]>} The internal ids of the projects locked.
   */
  async lockLiveProjects(userId: number, manager: EntityManager): Promise<number[]> {
    const repository = manager.getRepository(IssuesProject);
    const found = await repository.find({ select: { id: true }, where: { userId, deletedToken: 0 } });

    if (found.length === 0) return [];

    // `deletedToken` is read again under the lock: a project deleted meanwhile is left out.
    const projects = await repository.find({
      where: { id: In(found.map((project) => project.id)), deletedToken: 0 },
      order: { id: 'ASC' },
      lock: { mode: 'pessimistic_write' },
    });

    return projects.map((project) => project.id);
  }

  /**
   * Finds an issue by its public uuid, only inside the already resolved `project`.
   * @param {IssuesProject} project - The project returned by `findLiveProject`.
   * @param {string} issueUuid - The issue's public id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @param {AccessOptions} [options] - `lock` takes `FOR UPDATE` on the issue row.
   * @returns {Promise<Issue>} The issue.
   * @throws {NotFoundException} `NOT_FOUND` when the issue is missing or in another project.
   */
  async findIssueInProject(
    project: IssuesProject,
    issueUuid: string,
    manager?: EntityManager,
    options: AccessOptions = {},
  ): Promise<Issue> {
    const repository = manager ? manager.getRepository(Issue) : this.issues;
    const issue = await repository.findOne({
      where: { uuid: issueUuid, projectId: project.id },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });

    if (!issue) {
      throw issueNotFound();
    }

    return issue;
  }

  /**
   * A query over every issue of the user's live projects: the one definition of that scope, joined
   * as `issue` and `project`. Callers narrow it with `andWhere` only, since `where` would replace
   * the owner predicate, and add their own selection, order and paging.
   * @param {number} userId - The owner.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {SelectQueryBuilder<Issue>} The scoped builder.
   */
  ownIssuesQuery(userId: number, manager?: EntityManager): SelectQueryBuilder<Issue> {
    const repository = manager ? manager.getRepository(Issue) : this.issues;

    return repository.createQueryBuilder('issue')
      .innerJoin(IssuesProject, 'project', 'project.id = issue.project_id')
      .where('project.user_id = :userId', { userId })
      .andWhere('project.deleted_token = 0');
  }

  /**
   * Finds an issue by its public uuid among any of the user's live projects, not necessarily the
   * one just resolved (used by a dependency's `blockingIssueId`, which may belong to a different
   * project of the same caller). A missing issue, a deleted project, and another user's issue all
   * answer the same `404`.
   * @param {number} userId - The authenticated user's id.
   * @param {string} issueUuid - The issue's public id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {Promise<Issue>} The issue, owned by one of this user's live projects.
   * @throws {NotFoundException} `NOT_FOUND` when no live project of this user owns that issue.
   */
  async findOwnIssue(userId: number, issueUuid: string, manager?: EntityManager): Promise<Issue> {
    const issue = await this.ownIssuesQuery(userId, manager)
      .andWhere('issue.uuid = :issueUuid', { issueUuid })
      .getOne();

    if (!issue) {
      throw issueNotFound();
    }

    return issue;
  }

  /**
   * Locks an issue of any of the user's live projects, in the lock order: its project, then the
   * issue. Needs a `READ COMMITTED` transaction, so that a deletion committed while it waited is seen.
   * @param {number} userId - The authenticated user's id.
   * @param {string} issueUuid - The issue's public id.
   * @param {EntityManager} manager - The transaction's manager.
   * @returns {Promise<Issue>} The locked issue.
   * @throws {NotFoundException} `NOT_FOUND` (`Issue not found`) as `findOwnIssue`.
   */
  async lockOwnIssue(userId: number, issueUuid: string, manager: EntityManager): Promise<Issue> {
    const found = await this.findOwnIssue(userId, issueUuid, manager);
    const project = await manager.getRepository(IssuesProject).findOne({
      where: { id: found.projectId, userId, deletedToken: 0 },
      lock: { mode: 'pessimistic_write' },
    });

    if (!project) {
      throw issueNotFound();
    }

    return this.findIssueInProject(project, issueUuid, manager, { lock: true });
  }

  /**
   * Finds the user's own queue by its public uuid. A missing and another user's queue answer the
   * same `404`.
   * @param {number} userId - The authenticated user's id.
   * @param {string} queueUuid - The queue's public id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @param {AccessOptions} [options] - `lock` takes `FOR UPDATE` on the queue row.
   * @returns {Promise<IssueQueue>} The queue.
   * @throws {NotFoundException} `NOT_FOUND` when this user has no queue with that uuid.
   */
  async findOwnQueue(
    userId: number,
    queueUuid: string,
    manager?: EntityManager,
    options: AccessOptions = {},
  ): Promise<IssueQueue> {
    const repository = manager ? manager.getRepository(IssueQueue) : this.queues;
    const queue = await repository.findOne({
      where: { uuid: queueUuid, userId },
      ...(options.lock ? { lock: { mode: 'pessimistic_write' as const } } : {}),
    });

    if (!queue) {
      throw queueNotFound();
    }

    return queue;
  }

  /**
   * The internal id of the issue linked to a global GitHub id, only when a live project of this
   * user owns it. The link's `user_id` serves uniqueness only and is never read here.
   * @param {number} userId - The project owner's id.
   * @param {number} githubIssueId - A global GitHub issue id.
   * @param {EntityManager} [manager] - The transaction manager to read through.
   * @returns {Promise<number | null>} The internal id, or `null`.
   */
  async findOwnIssueIdByGithubId(userId: number, githubIssueId: number, manager?: EntityManager): Promise<number | null> {
    const issue = await this.ownIssuesQuery(userId, manager)
      .innerJoin(IssueGithubLink, 'link', 'link.issue_id = issue.id')
      .andWhere('link.github_issue_id = :githubIssueId', { githubIssueId })
      .getOne();

    return issue?.id ?? null;
  }
}
