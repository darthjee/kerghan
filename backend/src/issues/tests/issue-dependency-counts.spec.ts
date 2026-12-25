import type { Repository } from 'typeorm';
import type { IssueDependency } from '../entities/issue-dependency.entity.js';
import { IssueDependencyCounts } from '../issue-dependency-counts.js';

/** A query-builder double whose `getRawMany` answers the given rows (filtered to the requested ids), recording every chained call. */
function fakeRepository(rowsByColumn: Record<string, Array<{ issueId: number; total: number }>>): Repository<IssueDependency> {
  let column = '';
  let requestedIds: number[] = [];
  const builder = {
    select: jest.fn(),
    addSelect: jest.fn().mockReturnThis(),
    where: jest.fn(),
    groupBy: jest.fn().mockReturnThis(),
    getRawMany: jest.fn(),
  };

  builder.select.mockImplementation((expression: string) => {
    column = expression.includes('blocked_issue_id') ? 'blocked_issue_id' : 'blocking_issue_id';

    return builder;
  });
  builder.where.mockImplementation((_condition: string, parameters: { issueIds: number[] }) => {
    requestedIds = parameters.issueIds;
    builder.getRawMany.mockImplementation(async () => (rowsByColumn[column] ?? []).filter((row) => requestedIds.includes(row.issueId)));

    return builder;
  });

  return { createQueryBuilder: jest.fn(() => builder) } as unknown as Repository<IssueDependency>;
}

describe('IssueDependencyCounts', () => {
  it('returns zero for every given id with no rows at all', async () => {
    const counts = new IssueDependencyCounts(fakeRepository({}));

    expect(await counts.forIssues([1, 2])).toEqual(new Map([
      [1, { blockedByCount: 0, blockingCount: 0 }],
      [2, { blockedByCount: 0, blockingCount: 0 }],
    ]));
  });

  it('runs no query for an empty input', async () => {
    const repository = fakeRepository({});
    const counts = new IssueDependencyCounts(repository);

    expect(await counts.forIssues([])).toEqual(new Map());
    expect(repository.createQueryBuilder).not.toHaveBeenCalled();
  });

  it('merges the two grouped queries, each id reading its own blockedByCount/blockingCount', async () => {
    const counts = new IssueDependencyCounts(fakeRepository({
      blocked_issue_id: [{ issueId: 1, total: 2 }],
      blocking_issue_id: [{ issueId: 2, total: 1 }, { issueId: 3, total: 5 }],
    }));

    const result = await counts.forIssues([1, 2, 3]);

    expect(result.get(1)).toEqual({ blockedByCount: 2, blockingCount: 0 });
    expect(result.get(2)).toEqual({ blockedByCount: 0, blockingCount: 1 });
    expect(result.get(3)).toEqual({ blockedByCount: 0, blockingCount: 5 });
  });

  it('forIssue reads the single counts of one id, zero when it has none', async () => {
    const counts = new IssueDependencyCounts(fakeRepository({ blocked_issue_id: [{ issueId: 9, total: 3 }] }));

    expect(await counts.forIssue(9)).toEqual({ blockedByCount: 3, blockingCount: 0 });
    expect(await counts.forIssue(404)).toEqual({ blockedByCount: 0, blockingCount: 0 });
  });
});
