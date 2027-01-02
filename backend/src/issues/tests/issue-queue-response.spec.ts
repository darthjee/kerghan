import { IssueQueue } from '../entities/issue-queue.entity.js';
import {
  queueEntryListingResponse,
  queueEntryResponse,
  queueIssueIdsResponse,
  queueListingResponse,
  queueResponse,
} from '../issue-queue-response.js';
import type { IssueListRowResponse } from '../issue-response.js';

const QUEUE = Object.assign(new IssueQueue(), {
  id: 7,
  uuid: '3f2a0000-0000-4000-8000-0000000000e1',
  userId: 3,
  name: 'Release 2',
  createdAt: new Date('2026-11-17T12:00:00Z'),
  updatedAt: new Date('2026-11-18T12:00:00Z'),
});
const PAGINATION = { page: 1, perPage: 50, total: 1, totalPages: 1 };

describe('Queue responses', () => {
  it('copies the public fields only', () => {
    expect(queueResponse(QUEUE, 2)).toStrictEqual({
      id: QUEUE.uuid,
      name: 'Release 2',
      entryCount: 2,
      createdAt: '2026-11-17T12:00:00.000Z',
      updatedAt: '2026-11-18T12:00:00.000Z',
    });
  });

  it.each([true, false])('adds contains: %s when asked', (contains) => {
    expect(queueResponse(QUEUE, 0, contains).contains).toBe(contains);
  });

  it('builds the entry and the listing bodies', () => {
    const issue = { id: 'issue' } as IssueListRowResponse;
    const entry = queueEntryResponse(3, { uuid: 'project', name: 'Website' }, issue);

    expect(entry).toStrictEqual({ position: 3, projectId: 'project', projectName: 'Website', issue });
    expect(queueEntryListingResponse([entry], PAGINATION)).toStrictEqual({ entries: [entry], pagination: PAGINATION });
    expect(queueListingResponse([], PAGINATION)).toStrictEqual({ queues: [], pagination: PAGINATION });
    expect(queueIssueIdsResponse(['a', 'b'])).toStrictEqual({ issueIds: ['a', 'b'] });
  });
});
