import 'reflect-metadata';
import { randomUUID } from 'node:crypto';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { NextIssueDto, toNextIssueInput } from '../dto/next-issue.dto.js';

// The body rules of `next.json`, with and without a queue.
describe('NextIssueDto', () => {
  const queue = randomUUID();
  const repository = 'darthjee/kerghan';

  const parse = (body: Record<string, unknown>): NextIssueDto => plainToInstance(NextIssueDto, body);
  const refused = async (body: Record<string, unknown>): Promise<string[]> => (await validate(parse(body)))
    .map((error) => error.property);

  describe('without a queue', () => {
    it('requires only the repository', async () => {
      expect(await refused({ repository })).toEqual([]);
    });

    it.each([
      ['a missing repository', {}, 'repository'],
      ['a null repository', { repository: null }, 'repository'],
      ['a repository that is not owner/name', { repository: 'kerghan' }, 'repository'],
      ['a null labels list', { repository, labels: null }, 'labels'],
      ['a duplicate excluded label', { repository, excludeLabels: ['a', 'A'] }, 'excludeLabels'],
      ['a malformed epic', { repository, epic: 'nope' }, 'epic'],
      ['a null claim', { repository, claim: null }, 'claim'],
    ])('refuses %s', async (_case, body, property) => {
      expect(await refused(body)).toEqual([property]);
    });

    it('accepts priority labels', async () => {
      expect(await refused({ repository, priorityLabels: ['high', 'low'] })).toEqual([]);
    });

    it('maps to an input with no queue', () => {
      expect(toNextIssueInput(parse({ repository }))).toEqual({
        repository, labels: [], excludeLabels: [], epic: null, priorityLabels: [], claim: null,
      });
    });
  });

  describe('with a queue', () => {
    it('makes the repository optional', async () => {
      expect(await refused({ queue })).toEqual([]);
      expect(await refused({ queue, repository })).toEqual([]);
    });

    it('accepts an empty priorityLabels list', async () => {
      expect(await refused({ queue, priorityLabels: [] })).toEqual([]);
    });

    it('keeps the other filters and the claim', async () => {
      const body = { queue, labels: ['a'], excludeLabels: ['b'], epic: randomUUID(), claim: { leaseSeconds: 60 } };

      expect(await refused(body)).toEqual([]);
      expect(toNextIssueInput(parse(body))).toEqual({ ...body, priorityLabels: [] });
    });

    it.each([
      ['a null queue', { queue: null, repository }, 'queue'],
      ['a malformed queue', { queue: 'nope' }, 'queue'],
      ['a numeric queue', { queue: 5 }, 'queue'],
      ['a null repository', { queue, repository: null }, 'repository'],
      ['a malformed repository', { queue, repository: 'kerghan' }, 'repository'],
      ['priority labels', { queue, priorityLabels: ['high'] }, 'priorityLabels'],
      ['a null priorityLabels', { queue, priorityLabels: null }, 'priorityLabels'],
    ])('refuses %s', async (_case, body, property) => {
      expect(await refused(body)).toEqual([property]);
    });
  });
});
