import { randomUUID } from 'node:crypto';
import { call, useIssuesTestApp } from './support/build-issues-test-app.js';
import { QUEUE_ID } from './support/registered-routes.js';

// The reorder route alone takes a 256 KB body (`docs/agents/specs/issue-queues/api.md#writes`).
describe('Queue reorder body limit (e2e)', () => {
  const { ctx } = useIssuesTestApp();

  const send = (path: string, body: Record<string, unknown>) => call(ctx.app, 'post', path, ctx.owner).send(body);
  const reorder = `/queues/${QUEUE_ID}/entries/reorder.json`;
  const large = { issueIds: Array.from({ length: 5_000 }, () => randomUUID()) };

  it('accepts a body of 5,000 ids on reorder', async () => {
    expect(JSON.stringify(large).length).toBeGreaterThan(100 * 1024);

    await send(reorder, large).expect(200, large);
  });

  it.each([
    `/queues/${QUEUE_ID}/entries/add.json`,
    '/queues/create.json',
    '/projects/create.json',
  ])('refuses the same size on %s', async (path) => {
    await send(path, large).expect(413);

    expect([...ctx.queues.calls, ...ctx.queueEntries.calls, ...ctx.projects.calls]).toEqual([]);
  });

  it('refuses more than 256 KB on reorder', async () => {
    await send(reorder, { issueIds: large.issueIds, padding: 'a'.repeat(100 * 1024) }).expect(413);

    expect(ctx.queueEntries.calls).toEqual([]);
  });

  it('still parses the bodies of the other routes', async () => {
    await send('/queues/create.json', { name: 'Release 2' }).expect(201);
    await send(`/queues/${QUEUE_ID}/entries/add.json`, { issueId: large.issueIds[0] }).expect(201);

    expect(ctx.queues.calls[0].args).toEqual(['Release 2']);
    expect(ctx.queueEntries.calls[0].args).toEqual([QUEUE_ID, large.issueIds[0]]);
  });
});
