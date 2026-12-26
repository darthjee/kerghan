import { call, useIssuesTestApp } from './support/build-issues-test-app.js';
import { ErrorCodes } from '../../core/error-codes.js';

// The body of `POST /issues/search.json`: the defaults, limits and refusals of the issue listing,
// without a `state` filter.
describe('Issue search validation (e2e)', () => {
  const { ctx } = useIssuesTestApp();

  const send = (body: Record<string, unknown>) => call(ctx.app, 'post', '/issues/search.json', ctx.owner).send(body);
  const input = () => ctx.search.calls[0].args[0];

  it('applies the defaults to an empty body', async () => {
    await send({}).expect(200);

    expect(input()).toEqual({ page: 1, perPage: 50, search: '' });
  });

  it('trims the search and passes the page and size on', async () => {
    await send({ search: '  bug  ', page: 3, perPage: 100 }).expect(200);

    expect(input()).toEqual({ page: 3, perPage: 100, search: 'bug' });
  });

  it('accepts a search of 100 characters', async () => {
    await send({ search: 'a'.repeat(100) }).expect(200);
  });

  it('drops a state filter', async () => {
    await send({ state: 'closed' }).expect(200);

    expect(input()).toEqual({ page: 1, perPage: 50, search: '' });
  });

  it.each([
    ['a page of 0', { page: 0 }],
    ['a textual page', { page: '1' }],
    ['a fractional page', { page: 1.5 }],
    ['a null page', { page: null }],
    ['a perPage of 0', { perPage: 0 }],
    ['a perPage of 101', { perPage: 101 }],
    ['a null perPage', { perPage: null }],
    ['a numeric search', { search: 5 }],
    ['a null search', { search: null }],
    ['a search of 101 characters', { search: 'a'.repeat(101) }],
  ])('answers 400 for %s, before any service call', async (_case, body) => {
    const response = await send(body).expect(400);

    expect(response.body.error.code).toBe(ErrorCodes.VALIDATION_FAILED);
    expect(ctx.search.calls).toEqual([]);
  });
});
