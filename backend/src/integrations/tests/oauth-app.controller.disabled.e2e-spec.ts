import { inspect } from 'node:util';
import { call, useIntegrationsTestApp } from './support/build-integrations-test-app.js';
import { githubUserResponse } from './support/fake-github-client.js';
import {
  CALLBACK,
  CANARY_CODE,
  CANARY_STATE,
  seedOauthAppRow,
  START,
} from './support/oauth-app-e2e.js';
import { expectErrorBody } from '../../auth/tests/support/error-body.js';

describe('OauthAppController (e2e), type disabled', () => {
  const { ctx, spies } = useIntegrationsTestApp();
  let id: string;

  beforeEach(async () => {
    id = await seedOauthAppRow(ctx);
  });

  it.each([
    [START, { label: 'Work' }],
    [CALLBACK, { code: CANARY_CODE, state: CANARY_STATE }],
  ])('answers 404 NOT_FOUND to POST %s, before body validation', async (path, body) => {
    expectErrorBody(await call(ctx.app, 'post', path, ctx.owner).send(body), { status: 404, code: 'NOT_FOUND' });
    expectErrorBody(await call(ctx.app, 'post', path, ctx.owner).send({ junk: true }), { status: 404, code: 'NOT_FOUND' });
    expect(ctx.oauthStates.rows).toHaveLength(0);
    expect(ctx.github.totalCallCount).toBe(0);
  });

  it('still requires authentication first', async () => {
    expectErrorBody(await call(ctx.app, 'post', START).send({}), { status: 401, code: 'UNAUTHORIZED' });
  });

  it('omits oauth_app from types.json', async () => {
    const response = await call(ctx.app, 'post', '/integrations/types.json', ctx.owner).expect(200);

    expect(response.body.types.map(({ type }: { type: string }) => type)).toEqual(['pat']);
  });

  it('still renames and tests an existing oauth_app row', async () => {
    await call(ctx.app, 'patch', `/integrations/${id}.json`, ctx.owner).send({ label: 'Renamed' }).expect(200);
    ctx.github.respondWith(githubUserResponse({ status: 401, login: null }));

    const response = await call(ctx.app, 'post', `/integrations/${id}/test.json`, ctx.owner).expect(200);

    expect(response.body).toMatchObject({ label: 'Renamed', status: 'invalid', statusReason: 'revoked' });
  });

  it('deletes an existing oauth_app row without any GitHub call', async () => {
    await call(ctx.app, 'delete', `/integrations/${id}.json`, ctx.owner).expect(204);

    expect(ctx.repo.rows).toHaveLength(0);
    expect(ctx.github.totalCallCount).toBe(0);
    expect(inspect(spies.info.mock.calls, { depth: 10 })).toContain('type_disabled');
  });
});
