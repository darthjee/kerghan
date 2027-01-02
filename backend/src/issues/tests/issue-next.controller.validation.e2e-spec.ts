import { randomUUID } from 'node:crypto';
import { call, useIssuesTestApp } from './support/build-issues-test-app.js';
import { ErrorCodes } from '../../core/error-codes.js';

// The queue rules of `next.json` through the real `ValidationPipe`, over a fake service.
describe('Next issue route validation (e2e)', () => {
  const { ctx } = useIssuesTestApp();
  const queue = randomUUID();
  const repository = 'darthjee/kerghan';

  const send = (body: Record<string, unknown>) => call(ctx.app, 'post', '/issues/next.json', ctx.owner).send(body);

  it.each([
    ['neither queue nor repository', {}],
    ['a null queue', { queue: null, repository }],
    ['a malformed queue', { queue: 'nope' }],
    ['a null repository with a queue', { queue, repository: null }],
    ['priority labels with a queue', { queue, priorityLabels: ['high'] }],
  ])('refuses %s without calling the service', async (_case, body) => {
    const response = await send(body).expect(400);

    expect(response.body.error.code).toBe(ErrorCodes.VALIDATION_FAILED);
    expect(ctx.next.calls).toEqual([]);
  });

  it('hands a queue body to the service', async () => {
    await send({ queue, priorityLabels: [], claim: { leaseSeconds: 60 } }).expect(200);

    expect(ctx.next.calls).toEqual([{
      method: 'next',
      userId: ctx.ids.owner,
      args: [{ queue, labels: [], excludeLabels: [], epic: null, priorityLabels: [], claim: { leaseSeconds: 60 } }],
    }]);
  });
});
