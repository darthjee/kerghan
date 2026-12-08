import { call, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  post,
  seedGithubAppRow,
  SELECT,
  START,
} from './support/github-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';
import { ErrorCodes } from '../../core/error-codes.js';

describe('GithubAppController (e2e), type disabled', () => {
  const { ctx } = useIntegrationsTestApp();
  let id: string;

  beforeEach(async () => {
    id = await seedGithubAppRow(ctx);
  });

  it.each([
    [START, { label: 'Work' }],
    [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }],
    [SELECT, { state: CANARY_STATE, installationId: 1 }],
  ])('answers 404 NOT_FOUND to POST %s, before body validation', async (path, body) => {
    expectErrorBody(await post(ctx, path, ctx.owner, body), { status: 404, code: 'NOT_FOUND' });
    expectErrorBody(await post(ctx, path, ctx.owner, { junk: true }), { status: 404, code: 'NOT_FOUND' });
    expect(ctx.githubAppStates.rows).toHaveLength(0);
    expect(ctx.github.totalCallCount).toBe(0);
  });

  it('still requires authentication first', async () => {
    expectErrorBody(await call(ctx.app, 'post', START).send({}), { status: 401, code: 'UNAUTHORIZED' });
  });

  it('omits github_app from types.json', async () => {
    const response = await call(ctx.app, 'post', '/integrations/types.json', ctx.owner).expect(200);

    expect(response.body.types.map(({ type }: { type: string }) => type)).not.toContain('github_app');
  });

  it('renames an existing row, and answers 502 to a test without any GitHub call', async () => {
    await call(ctx.app, 'patch', `/integrations/${id}.json`, ctx.owner).send({ label: 'Renamed' }).expect(200);

    expectErrorBody(await call(ctx.app, 'post', `/integrations/${id}/test.json`, ctx.owner), {
      status: 502, code: ErrorCodes.GITHUB_UNAVAILABLE,
    });
    expect(ctx.github.totalCallCount).toBe(0);
    expect(ctx.repo.rows[0]).toMatchObject({ label: 'Renamed', status: 'active' });
  });

  it('deletes an existing row without any GitHub call', async () => {
    await call(ctx.app, 'delete', `/integrations/${id}.json`, ctx.owner).expect(204);

    expect(ctx.repo.rows).toHaveLength(0);
    expect(ctx.github.totalCallCount).toBe(0);
  });
});
