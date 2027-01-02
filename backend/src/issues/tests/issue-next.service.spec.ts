import 'reflect-metadata';
import { jest } from '@jest/globals';
import { issueNotFound } from '../issue-http-errors.js';
import { IssueNextService } from '../issue-next.service.js';
import { queueNotFound } from '../issue-queue-http-errors.js';
import { IssuesAccess } from '../issues-access.js';
import type { NextIssueInput } from '../types/issues-api.types.js';

// The order of the checks and locks of `next.json`, over doubles that record their calls.
describe('IssueNextService', () => {
  const NOW = new Date('2027-01-01T00:00:00Z');
  const USER = 7;
  const REPOSITORY = 'darthjee/kerghan';

  let calls: string[];
  let criteria: Array<Record<string, unknown>>;
  let doubles: ReturnType<typeof build>;

  const record = <T>(name: string, value: T) => jest.fn<(...args: unknown[]) => Promise<T>>(async () => {
    calls.push(name);

    return value;
  });

  function build() {
    const project = { id: 3, repositoryId: 30 };
    const limiter = { consume: jest.fn(() => (calls.push('limit'), { allowed: true, retryAfterMs: 0 })) };
    const repositories = { resolveForProject: record<{ repositoryId: number } | null>('resolveRepository', { repositoryId: 30 }) };
    const projects = {
      findLiveByRepository: record<typeof project | null>('findProject', project),
      findLiveById: record<typeof project | null>('rereadProject', project),
    };
    const access = {
      findOwnQueue: record('findQueue', { id: 5 }),
      lockLiveProjects: record('lockProjects', [1, 3]),
      findOwnIssue: record('findEpic', { id: 9 }),
    };
    const subIssues = { descendantIds: record('descendants', [11]) };
    const query = {
      findWorkable: record<number | null>('find', 42),
      leftOut: record('count', { blockedCount: 1, claimedCount: 2 }),
    };
    const issues = {
      findById: record<{ id: number } | null>('read', { id: 42 }),
      lockById: record<{ id: number } | null>('lockIssue', { id: 42 }),
    };
    const claims = { replace: record('claim', undefined) };
    const presenter = { present: record('present', { id: 'issue-uuid' }) };
    const dataSource = { transaction: jest.fn((_level: string, work: (manager: unknown) => unknown) => (calls.push('begin'), work({}))) };
    const clock = { now: () => NOW };

    query.findWorkable.mockImplementation(async (_manager, given) => {
      calls.push('find');
      criteria.push(given as Record<string, unknown>);

      return 42;
    });

    const service = new IssueNextService(
      limiter as never, repositories as never, projects as never, access as unknown as IssuesAccess, subIssues as never,
      query as never, issues as never, claims as never, presenter as never, dataSource as never, clock as never,
    );

    return { service, limiter, repositories, projects, access, query, issues, claims, dataSource };
  }

  const input = (overrides: Partial<NextIssueInput> = {}): NextIssueInput => ({
    labels: [], excludeLabels: [], epic: null, priorityLabels: [], claim: null, ...overrides,
  });
  const claim = { leaseSeconds: 60 };
  const run = (overrides: Partial<NextIssueInput> = {}) => doubles.service.next(USER, input(overrides));

  beforeEach(() => {
    calls = [];
    criteria = [];
    doubles = build();
  });

  describe('with a queue', () => {
    it('takes no lock without claim, over any live project', async () => {
      const response = await run({ queue: 'q' });

      expect(calls).toEqual(['limit', 'findQueue', 'begin', 'find', 'read', 'count', 'present']);
      expect(criteria[0].scope).toEqual({ userId: USER, queueId: 5, projectIds: null });
      expect(response).toEqual({ issue: { id: 'issue-uuid' }, claim: null, blockedCount: 1, claimedCount: 2 });
    });

    it('locks every project before selecting, then the issue, rechecks and claims among the locked ones', async () => {
      const response = await run({ queue: 'q', claim, epic: 'e' });

      expect(calls).toEqual([
        'limit', 'findQueue', 'begin', 'lockProjects', 'findEpic', 'descendants',
        'find', 'lockIssue', 'find', 'count', 'claim', 'present',
      ]);
      expect(criteria[0]).toMatchObject({ scope: { userId: USER, queueId: 5, projectIds: [1, 3] }, epicIssueIds: [11] });
      expect(response.claim).toMatchObject({ expiresAt: '2027-01-01T00:01:00.000Z' });
    });

    it('narrows to the repository\'s project, re-read after the locks', async () => {
      await run({ queue: 'q', repository: REPOSITORY, claim });

      expect(calls.slice(0, 7)).toEqual([
        'limit', 'findQueue', 'resolveRepository', 'findProject', 'begin', 'lockProjects', 'rereadProject',
      ]);
      expect(criteria[0].scope).toEqual({ userId: USER, queueId: 5, projectIds: [3] });
    });

    it('narrows to the repository\'s project without claim, with no lock or re-read', async () => {
      await run({ queue: 'q', repository: REPOSITORY });

      expect(calls).not.toContain('lockProjects');
      expect(calls).not.toContain('rereadProject');
      expect(criteria[0].scope).toEqual({ userId: USER, queueId: 5, projectIds: [3] });
    });

    it('stops at a full window before any lookup', async () => {
      doubles.limiter.consume.mockReturnValue({ allowed: false, retryAfterMs: 1500 });

      await expect(run({ queue: 'q' })).rejects.toMatchObject({ status: 429 });
      expect(doubles.access.findOwnQueue).not.toHaveBeenCalled();
    });

    it('answers the queue 404 before the repository and the transaction', async () => {
      doubles.access.findOwnQueue.mockRejectedValue(queueNotFound());

      await expect(run({ queue: 'q', repository: REPOSITORY, claim })).rejects.toThrow('Queue not found');
      expect(calls).toEqual(['limit']);
    });

    it('answers the repository 404 before the transaction', async () => {
      doubles.projects.findLiveByRepository.mockResolvedValue(null);

      await expect(run({ queue: 'q', repository: REPOSITORY, claim })).rejects.toThrow('Project not found');
      expect(doubles.dataSource.transaction).not.toHaveBeenCalled();
    });

    it.each([
      ['deleted', null],
      ['moved to another repository', { id: 3, repositoryId: 31 }],
    ])('answers 404 for a project %s while it waited for the locks', async (_case, reread) => {
      doubles.projects.findLiveById.mockResolvedValue(reread);

      await expect(run({ queue: 'q', repository: REPOSITORY, claim })).rejects.toThrow('Project not found');
      expect(doubles.claims.replace).not.toHaveBeenCalled();
    });

    it('answers the epic 404 after the repository one', async () => {
      doubles.access.findOwnIssue.mockRejectedValue(issueNotFound());

      await expect(run({ queue: 'q', repository: REPOSITORY, epic: 'e' })).rejects.toThrow('Issue not found');
      expect(calls).toContain('findProject');
    });

    it('passes over an issue that vanished between the two reads, without a lock', async () => {
      doubles.issues.findById.mockResolvedValueOnce(null);

      await expect(run({ queue: 'q' })).resolves.toMatchObject({ issue: { id: 'issue-uuid' } });
      expect(doubles.query.findWorkable).toHaveBeenCalledTimes(2);
    });

    it('passes over a locked issue that vanished or stopped qualifying', async () => {
      doubles.issues.lockById.mockResolvedValueOnce(null);
      doubles.query.findWorkable
        .mockResolvedValueOnce(40)
        .mockResolvedValueOnce(41)
        .mockResolvedValueOnce(null);

      await run({ queue: 'q', claim });

      expect(doubles.issues.lockById.mock.calls.map((args) => args[1])).toEqual([40, 41, 42]);
      expect(doubles.claims.replace).toHaveBeenCalledTimes(1);
    });
  });

  describe('without a queue', () => {
    it('locks the one project, then selects, counts and claims', async () => {
      await run({ repository: REPOSITORY, claim });

      expect(calls).toEqual([
        'limit', 'resolveRepository', 'findProject', 'begin', 'rereadProject',
        'find', 'lockIssue', 'find', 'count', 'claim', 'present',
      ]);
      expect(doubles.projects.findLiveById).toHaveBeenCalledWith(3, {}, { lock: true });
      expect(doubles.access.findOwnQueue).not.toHaveBeenCalled();
      expect(doubles.access.lockLiveProjects).not.toHaveBeenCalled();
      expect(criteria[0].scope).toEqual({ projectId: 3 });
    });
  });
});
