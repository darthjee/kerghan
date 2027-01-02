import { randomUUID } from 'node:crypto';
import { call, useIssuesTestApp } from './support/build-issues-test-app.js';
import { ISSUE_ID, QUEUE_ID } from './support/registered-routes.js';
import { ErrorCodes } from '../../core/error-codes.js';

// The bodies of the queue routes: defaults, code-point limits, strict types and the reorder bounds.
describe('Queue routes validation (e2e)', () => {
  const { ctx } = useIssuesTestApp();

  const send = (path: string, body: Record<string, unknown>) => call(ctx.app, 'post', path, ctx.owner).send(body);
  const queue = (path: string): string => `/queues/${QUEUE_ID}/${path}`;
  const allCalls = () => [...ctx.queues.calls, ...ctx.queueEntries.calls];
  const ids = (count: number): string[] => Array.from({ length: count }, () => randomUUID());

  async function expectRefused(path: string, body: Record<string, unknown>): Promise<void> {
    const response = await send(path, body).expect(400);

    expect(response.body.error.code).toBe(ErrorCodes.VALIDATION_FAILED);
    expect(allCalls()).toEqual([]);
  }

  describe.each([
    ['create', '/queues/create.json', 201],
    ['rename', queue('edit.json'), 200],
  ])('the name on %s', (_action, path, status) => {
    const name = () => ctx.queues.calls[0].args.at(-1);

    it('is trimmed', async () => {
      await send(path, { name: '  Release 2  ' }).expect(status);

      expect(name()).toBe('Release 2');
    });

    it('accepts 100 code points of a 4-byte character', async () => {
      await send(path, { name: '\u{1F680}'.repeat(100) }).expect(status);

      expect(name()).toBe('\u{1F680}'.repeat(100));
    });

    it.each([
      ['a missing name', {}],
      ['a blank name', { name: '   ' }],
      ['a null name', { name: null }],
      ['a numeric name', { name: 5 }],
      ['101 code points', { name: '\u{1F680}'.repeat(101) }],
    ])('refuses %s', async (_case, body) => {
      await expectRefused(path, body);
    });
  });

  describe.each([
    ['the queue listing', '/queues/mine.json'],
    ['the entry listing', queue('entries.json')],
  ])('the pagination of %s', (_name, path) => {
    const input = () => allCalls()[0].args.at(-1);

    it('defaults to page 1 of 50', async () => {
      await send(path, {}).expect(200);

      expect(input()).toEqual({ page: 1, perPage: 50 });
    });

    it('accepts the bounds', async () => {
      await send(path, { page: 7, perPage: 100 }).expect(200);

      expect(input()).toEqual({ page: 7, perPage: 100 });
    });

    it.each([
      ['a page of 0', { page: 0 }],
      ['a textual page', { page: '1' }],
      ['a fractional page', { page: 1.5 }],
      ['a null page', { page: null }],
      ['a perPage of 0', { perPage: 0 }],
      ['a perPage of 101', { perPage: 101 }],
      ['a null perPage', { perPage: null }],
    ])('refuses %s', async (_case, body) => {
      await expectRefused(path, body);
    });
  });

  describe('the issueId of the queue listing', () => {
    it('is passed on', async () => {
      await send('/queues/mine.json', { issueId: ISSUE_ID }).expect(200);

      expect(ctx.queues.calls[0].args[0]).toEqual({ page: 1, perPage: 50, issueId: ISSUE_ID });
    });

    it.each([['null', null], ['a number', 5], ['not a uuid', 'abc'], ['a list', [ISSUE_ID]]])('refuses %s', async (_case, issueId) => {
      await expectRefused('/queues/mine.json', { issueId });
    });
  });

  describe.each(['entries/add.json', 'entries/remove.json'])('the body of %s', (path) => {
    it.each([
      ['a missing id', {}],
      ['a null id', { issueId: null }],
      ['a numeric id', { issueId: 5 }],
      ['a list of ids', { issueId: [ISSUE_ID] }],
    ])('refuses %s', async (_case, body) => {
      await expectRefused(queue(path), body);
    });
  });

  describe('the reorder list', () => {
    const path = queue('entries/reorder.json');

    it('accepts an empty list', async () => {
      await send(path, { issueIds: [] }).expect(200, { issueIds: [] });
    });

    it('lowercases the ids, keeping their order', async () => {
      const list = ids(3);

      await send(path, { issueIds: list.map((id) => id.toUpperCase()) }).expect(200, { issueIds: list });
    });

    it('accepts 5,000 ids', async () => {
      await send(path, { issueIds: ids(5_000) }).expect(200);

      expect(ctx.queueEntries.calls).toHaveLength(1);
    });

    it('refuses 5,001 ids', async () => {
      await expectRefused(path, { issueIds: ids(5_001) });
    });

    it.each([
      ['a missing list', {}],
      ['a null list', { issueIds: null }],
      ['a single id', { issueIds: ISSUE_ID }],
      ['a numeric item', { issueIds: [5] }],
      ['an item that is no uuid', { issueIds: ['abc'] }],
      ['a repeated id', { issueIds: [ISSUE_ID, ISSUE_ID] }],
      ['an id repeated in another case', { issueIds: [ISSUE_ID, ISSUE_ID.toUpperCase()] }],
    ])('refuses %s', async (_case, body) => {
      await expectRefused(path, body);
    });
  });
});
