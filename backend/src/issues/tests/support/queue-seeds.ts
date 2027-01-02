import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { seedIssue, SEED_TIME, type SeededIssue } from './issues-seeds.js';
import { IssueQueueEntry } from '../../entities/issue-queue-entry.entity.js';
import { IssueQueue } from '../../entities/issue-queue.entity.js';

/** The inserted queue. */
export interface SeededQueue {
  id: number;
  uuid: string;
}

/** The first of the ids `seedFillerEntries` points at: no such issue exists. */
const FILLER_ISSUE_ID = 1_000_000;

/**
 * Inserts a queue of `userId`, with a unique name unless given.
 * @param ds - The data source.
 * @param userId - The owner.
 * @param name - The name.
 * @returns The queue's internal id and uuid.
 */
export async function seedQueue(ds: DataSource, userId: number, name?: string): Promise<SeededQueue> {
  const uuid = randomUUID();
  const saved = await ds.getRepository(IssueQueue).save({
    uuid, userId, name: name ?? `queue-${uuid.slice(0, 8)}`, createdAt: SEED_TIME, updatedAt: SEED_TIME,
  });

  return { id: saved.id, uuid };
}

/**
 * Appends entries to a queue, at the positions after those it holds.
 * @param ds - The data source.
 * @param queueId - The internal id of the queue.
 * @param issueIds - The internal ids of the issues, in order.
 * @returns Resolves once inserted.
 */
export async function seedEntries(ds: DataSource, queueId: number, ...issueIds: number[]): Promise<void> {
  const repository = ds.getRepository(IssueQueueEntry);
  const held = await repository.countBy({ queueId });

  await repository.insert(issueIds.map((issueId, index) => ({ queueId, issueId, position: held + index + 1, createdAt: SEED_TIME })));
}

/**
 * Fills a queue with entries of issues that do not exist, for the cap tests.
 * @param ds - The data source.
 * @param queueId - The internal id of the queue.
 * @param count - How many.
 * @returns Resolves once inserted.
 */
export function seedFillerEntries(ds: DataSource, queueId: number, count: number): Promise<void> {
  return seedEntries(ds, queueId, ...Array.from({ length: count }, (_unused, index) => FILLER_ISSUE_ID + index));
}

/**
 * Inserts several issues of a project, one after the other.
 * @param ds - The data source.
 * @param projectId - The internal id of the project.
 * @param count - How many.
 * @returns The issues, in order.
 */
export async function seedIssues(ds: DataSource, projectId: number, count: number): Promise<SeededIssue[]> {
  const issues: SeededIssue[] = [];

  for (let index = 0; index < count; index += 1) issues.push(await seedIssue(ds, projectId));

  return issues;
}

/**
 * @param ds - The data source.
 * @param queueId - The internal id of the queue.
 * @returns The queue's entries as `[issueId, position]`, by position.
 */
export async function entriesOf(ds: DataSource, queueId: number): Promise<Array<[number, number]>> {
  const rows = await ds.getRepository(IssueQueueEntry).find({ where: { queueId }, order: { position: 'ASC' } });

  return rows.map((row) => [row.issueId, row.position]);
}

/**
 * The positions `1..n` of the given issues, in order: what `entriesOf` answers for a dense queue.
 * @param issues - The issues, in queue order.
 * @returns The `[issueId, position]` pairs.
 */
export function dense(...issues: Array<{ id: number }>): Array<[number, number]> {
  return issues.map((issue, index) => [issue.id, index + 1]);
}
