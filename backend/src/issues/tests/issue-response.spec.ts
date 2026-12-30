import { Issue } from '../entities/issue.entity.js';
import type { IssueLinkResponse } from '../issue-link-presenter.js';
import { issueDeleteResponse, issueListingResponse, issueListRow, issueResponse } from '../issue-response.js';

function recordRow(): Omit<Issue, 'body'> {
  const { body, ...record } = issueRow();

  expect(body).toBe('Details');
  return record;
}

function linkObject(): IssueLinkResponse {
  return {
    number: 12,
    url: 'https://github.com/darthjee/kerghan/issues/12',
    state: 'linked',
    states: ['linked'],
    reason: null,
    rateLimitedUntil: null,
    lastSyncedAt: '2026-11-07T12:00:00.000Z',
    stale: false,
  };
}

function issueRow(): Issue {
  return Object.assign(new Issue(), {
    id: 7,
    uuid: '3f0c1f8e-0000-4000-8000-000000000001',
    projectId: 3,
    title: 'Fix it',
    body: 'Details',
    state: 'open',
    createdAt: new Date('2026-11-07T12:00:00.000Z'),
    updatedAt: new Date('2026-11-07T12:00:05.123Z'),
  });
}

describe('issue-response', () => {
  it('builds the issue object with the uuid as id and no internal field', () => {
    const response = issueResponse(issueRow(), undefined);

    expect(response).toEqual({
      id: '3f0c1f8e-0000-4000-8000-000000000001',
      title: 'Fix it',
      body: 'Details',
      state: 'open',
      createdAt: '2026-11-07T12:00:00.000Z',
      updatedAt: '2026-11-07T12:00:05.123Z',
      link: null,
      blockedByCount: 0,
      blockingCount: 0,
      labels: [],
      parent: null,
      subIssueCount: 0,
      claim: null,
    });
    expect(Object.keys(response)).not.toContain('projectId');
    expect(Object.keys(response)).not.toContain('project_id');
  });

  it('keeps the milliseconds of updatedAt', () => {
    expect(issueResponse(issueRow(), undefined).updatedAt).toBe('2026-11-07T12:00:05.123Z');
  });

  it('leaves the body out of a listing row', () => {
    const row = issueListRow(recordRow(), undefined);

    expect(Object.keys(row)).toEqual(['id', 'title', 'state', 'createdAt', 'updatedAt', 'link', 'blockedByCount', 'blockingCount', 'labels', 'parent', 'subIssueCount', 'claim']);
    expect(row.id).toBe('3f0c1f8e-0000-4000-8000-000000000001');
  });

  it('sets link to the presenter entry, or null when the map has none', () => {
    const row = issueRow();
    const link = linkObject();

    expect(issueResponse(row, link).link).toBe(link);
    expect(issueResponse(row, undefined).link).toBeNull();
  });

  it('defaults blockedByCount/blockingCount to zero and reports the given counts otherwise', () => {
    expect(issueResponse(issueRow(), undefined)).toMatchObject({ blockedByCount: 0, blockingCount: 0 });
    expect(issueResponse(issueRow(), undefined, { blockedByCount: 2, blockingCount: 5 })).toMatchObject({
      blockedByCount: 2,
      blockingCount: 5,
    });
  });

  it('builds the listing body reading each row link and counts from the maps', () => {
    const record = recordRow();
    const link = linkObject();
    const listing = issueListingResponse(
      [record],
      { links: new Map([[7, link]]), counts: new Map([[7, { blockedByCount: 1, blockingCount: 3 }]]), labels: new Map([[7, ['a', 'B']]]), parents: new Map(), subIssueCounts: new Map([[7, 2]]), claims: new Map([[7, new Date('2026-11-07T13:00:00Z')]]) },
      { page: 2, perPage: 5, total: 6, totalPages: 2 },
    );

    expect(listing.pagination).toEqual({ page: 2, perPage: 5, total: 6, totalPages: 2 });
    expect(listing.issues).toHaveLength(1);
    expect(listing.issues[0].link).toBe(link);
    expect(listing.issues[0]).toMatchObject({ blockedByCount: 1, blockingCount: 3, labels: ['a', 'B'], parent: null, subIssueCount: 2, claim: { expiresAt: '2026-11-07T13:00:00.000Z' } });
    expect(Object.keys(listing.issues[0])).not.toContain('body');
    expect(Object.keys(listing.issues[0])).not.toContain('projectId');
  });

  it('builds an empty delete body', () => {
    expect(issueDeleteResponse()).toEqual({});
  });
});
