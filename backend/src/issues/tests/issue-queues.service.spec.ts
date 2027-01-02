import { HttpException } from '@nestjs/common';
import { ErrorCodes } from '../../core/error-codes.js';
import type { IssueEditRateLimiter } from '../issue-edit-rate-limiter.js';
import type { IssuePresenter } from '../issue-presenter.js';
import { IssueQueueEntriesService } from '../issue-queue-entries.service.js';
import { IssueQueueEntryPresenter } from '../issue-queue-entry-presenter.js';
import type { IssueQueueReadStore } from '../issue-queue-read-store.js';
import type { IssueQueueWriter } from '../issue-queue-writer.js';
import { IssueQueuesService } from '../issue-queues.service.js';
import type { IssuesAccess } from '../issues-access.js';

const USER = 3;
const QUEUE_UUID = 'queue-uuid';
const ISSUE_UUID = 'issue-uuid';
const DATE = new Date('2026-11-17T12:00:00Z');
const QUEUE = { id: 7, uuid: QUEUE_UUID, userId: USER, name: 'Release 2', createdAt: DATE, updatedAt: DATE };
const RECORD = { position: 2, projectUuid: 'project-uuid', projectName: 'Website', issue: { id: 11 } };

/** The two services over jest doubles. */
function build(allowed = true) {
  const access = {
    findOwnQueue: jest.fn().mockResolvedValue(QUEUE),
    findOwnIssue: jest.fn().mockResolvedValue({ id: 11 }),
  };
  const reads = {
    page: jest.fn().mockResolvedValue({ queues: [QUEUE, { ...QUEUE, id: 8 }], total: 3 }),
    entryCounts: jest.fn().mockResolvedValue(new Map([[7, 4]])),
    queuesHolding: jest.fn().mockResolvedValue(new Set([8])),
    entryPage: jest.fn().mockResolvedValue({ entries: [RECORD], total: 1 }),
    entry: jest.fn().mockResolvedValue(RECORD),
    issueUuids: jest.fn().mockResolvedValue([ISSUE_UUID]),
  };
  const writer = {
    create: jest.fn().mockResolvedValue({ kind: 'created', queue: QUEUE }),
    rename: jest.fn().mockResolvedValue({ kind: 'renamed', queue: QUEUE }),
    delete: jest.fn().mockResolvedValue(undefined),
    add: jest.fn().mockResolvedValue({ kind: 'added', entry: { queueId: 7, issueId: 11 } }),
    remove: jest.fn().mockResolvedValue({ kind: 'removed' }),
    reorder: jest.fn().mockResolvedValue({ kind: 'reordered' }),
  };
  const limiter = { consume: jest.fn().mockReturnValue(allowed ? { allowed } : { allowed, retryAfterMs: 1_500 }) };
  const issues = { listing: jest.fn().mockResolvedValue({ issues: [{ id: ISSUE_UUID }], pagination: {} }) };
  const queues = new IssueQueuesService(
    access as unknown as IssuesAccess,
    reads as unknown as IssueQueueReadStore,
    writer as unknown as IssueQueueWriter,
    limiter as unknown as IssueEditRateLimiter,
  );
  const entries = new IssueQueueEntriesService(
    access as unknown as IssuesAccess,
    reads as unknown as IssueQueueReadStore,
    new IssueQueueEntryPresenter(issues as unknown as IssuePresenter),
    writer as unknown as IssueQueueWriter,
    limiter as unknown as IssueEditRateLimiter,
  );

  return { access, reads, writer, limiter, issues, queues, entries };
}

type Doubles = ReturnType<typeof build>;

/** The status and code of a refused call. */
async function refusal(work: Promise<unknown>): Promise<{ status: number; code?: string; message: string }> {
  const error = await work.then(() => null, (caught: unknown) => caught as HttpException);

  expect(error).toBeInstanceOf(HttpException);
  const body = error!.getResponse() as { code?: string; message: string };

  return { status: error!.getStatus(), code: body.code, message: body.message };
}

const WRITES: Array<[string, (doubles: Doubles) => Promise<unknown>]> = [
  ['create', ({ queues }) => queues.create(USER, 'Release 2')],
  ['rename', ({ queues }) => queues.rename(USER, QUEUE_UUID, 'Release 2')],
  ['delete', ({ queues }) => queues.delete(USER, QUEUE_UUID)],
  ['add', ({ entries }) => entries.add(USER, QUEUE_UUID, ISSUE_UUID)],
  ['remove', ({ entries }) => entries.remove(USER, QUEUE_UUID, ISSUE_UUID)],
  ['reorder', ({ entries }) => entries.reorder(USER, QUEUE_UUID, [ISSUE_UUID])],
];

describe('Queue services', () => {
  it.each(WRITES)('%s consumes 1 in the edit window, before the writer', async (method, run) => {
    const doubles = build();

    await run(doubles);

    const writer = doubles.writer[method as keyof Doubles['writer']];

    expect(doubles.limiter.consume.mock.calls).toEqual([[USER, 1]]);
    expect(doubles.limiter.consume.mock.invocationCallOrder[0]).toBeLessThan(writer.mock.invocationCallOrder[0]);
  });

  it.each(WRITES)('%s answers 429 over the limit and calls nothing else', async (_method, run) => {
    const doubles = build(false);

    expect(await refusal(run(doubles))).toMatchObject({ status: 429, code: ErrorCodes.ISSUE_EDIT_RATE_LIMITED });

    const others = [doubles.access, doubles.reads, doubles.writer].flatMap((double) => Object.values(double));

    others.forEach((mock) => expect(mock).not.toHaveBeenCalled());
  });

  it('consumes nothing on reads', async () => {
    const { queues, entries, limiter, writer } = build();

    await queues.list(USER, { page: 1, perPage: 50 });
    await queues.show(USER, QUEUE_UUID);
    await entries.list(USER, QUEUE_UUID, { page: 1, perPage: 50 });
    await entries.ids(USER, QUEUE_UUID);

    expect(limiter.consume).not.toHaveBeenCalled();
    Object.values(writer).forEach((mock) => expect(mock).not.toHaveBeenCalled());
  });

  it.each([
    ['create', 'limit', 409, ErrorCodes.QUEUES_LIMIT_REACHED, 'You reached the maximum number of queues'],
    ['create', 'name_taken', 409, ErrorCodes.QUEUE_NAME_TAKEN, 'A queue with this name already exists'],
    ['create', 'no_user', 404, undefined, 'Queue not found'],
    ['rename', 'name_taken', 409, ErrorCodes.QUEUE_NAME_TAKEN, 'A queue with this name already exists'],
    ['add', 'already_exists', 409, ErrorCodes.QUEUE_ENTRY_ALREADY_EXISTS, 'This issue is already in the queue'],
    ['add', 'limit', 409, ErrorCodes.QUEUE_ENTRIES_LIMIT_REACHED, 'This queue reached the maximum number of issues'],
    ['remove', 'not_in_queue', 409, ErrorCodes.QUEUE_ENTRY_NOT_FOUND, 'This issue is not in the queue'],
    ['reorder', 'stale', 409, ErrorCodes.QUEUE_REORDER_STALE, 'The queue changed; reload and try again'],
  ])('maps the %s outcome %s', async (method, kind, status, code, message) => {
    const doubles = build();

    doubles.writer[method as keyof Doubles['writer']].mockResolvedValue({ kind });

    const run = WRITES.find(([name]) => name === method)![1];

    expect(await refusal(run(doubles))).toEqual({ status, code, message });
  });

  it('answers a new queue with no entry, and a renamed one with its count', async () => {
    const { queues } = build();

    await expect(queues.create(USER, 'Release 2')).resolves.toMatchObject({ id: QUEUE_UUID, entryCount: 0 });
    await expect(queues.rename(USER, QUEUE_UUID, 'Release 2')).resolves.toMatchObject({ entryCount: 4 });
  });

  it('lists the queues with their counts and no contains', async () => {
    const { queues, access } = build();
    const listing = await queues.list(USER, { page: 2, perPage: 2 });

    expect(listing.queues.map((queue) => [queue.entryCount, 'contains' in queue])).toEqual([[4, false], [0, false]]);
    expect(listing.pagination).toEqual({ page: 2, perPage: 2, total: 3, totalPages: 2 });
    expect(access.findOwnIssue).not.toHaveBeenCalled();
  });

  it('marks the queues holding the asked issue', async () => {
    const { queues, reads } = build();
    const listing = await queues.list(USER, { page: 1, perPage: 50, issueId: ISSUE_UUID });

    expect(listing.queues.map((queue) => queue.contains)).toEqual([false, true]);
    expect(reads.queuesHolding).toHaveBeenCalledWith([7, 8], 11);
  });

  it('presents a page of entries with one presenter call', async () => {
    const { entries, issues } = build();
    const listing = await entries.list(USER, QUEUE_UUID, { page: 1, perPage: 50 });

    expect(listing.entries).toEqual([{ position: 2, projectId: 'project-uuid', projectName: 'Website', issue: { id: ISSUE_UUID } }]);
    expect(issues.listing).toHaveBeenCalledTimes(1);
  });

  it('answers 404 Issue not found for an added issue deleted before the response read', async () => {
    const { entries, reads } = build();

    reads.entry.mockResolvedValue(null);

    expect(await refusal(entries.add(USER, QUEUE_UUID, ISSUE_UUID))).toMatchObject({ status: 404, message: 'Issue not found' });
  });
});
