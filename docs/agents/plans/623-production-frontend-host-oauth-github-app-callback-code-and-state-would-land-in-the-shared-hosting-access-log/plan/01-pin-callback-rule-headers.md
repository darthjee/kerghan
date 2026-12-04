# Pin the callback rule's headers

Add a proxy end-to-end test that keeps the OAuth App / GitHub App callback landing rule's protective headers in place. `Referrer-Policy: no-referrer` is what keeps the callback `code`/`state` out of the `Referer` of the SPA's follow-up requests in the production host's `combined` access log. A regression there would multiply the exposure the issue accepts, so a test must fail if the header goes away.

Load the canonical `proxy/prod_configuration/rules/frontend.php` through `Tent\Tests\Support\RuleLoader::load('frontend.php', ['staticRoot' => <fixture root>])`. The fixture root holds a `static/index.html` (add a fixture under `proxy/extension/tests/fixtures/` or build one in a temp dir in `setUp`). Reset `Configuration` before and after each test, like the other tests in `proxy/extension/tests/proxy/`. Drive real `GET` requests through Tent's request processing (as the existing end-to-end tests do) and assert, for **each** callback path (`/integrations/oauth_app/callback` and `/integrations/github_app/callback`) requested with a `?code=…&state=…` query (plus `&installation_id=1&setup_action=install` for the GitHub App one):

- the response is `200` with the fixture `index.html` body (served directly, not the `/path -> /#/path` redirect);
- `Referrer-Policy: no-referrer`;
- `Cache-Control: no-store`;
- a `Content-Security-Policy` header is present (assert at least `default-src 'self'`, so the test doesn't duplicate the whole policy).

Also add one negative case: a path that only shares the prefix (for example `/integrations/oauth_app/callback/extra`) is not served by this rule, which confirms the `exact` matcher. Assert that the response lacks `Referrer-Policy: no-referrer`, or that it isn't served as the callback landing, whichever the other rules make observable.

Give the class a docblock in the style of the existing end-to-end tests: the issue reference (#623), what it locks and why (the shared host's access-log format), and `docker-compose run proxy_tests`. If PHPMD/PHPCS run in that job, keep the test clean for them.

## Files to Change
- `proxy/extension/tests/proxy/CallbackLandingRuleTest.php` — new end-to-end test for the two callback landings.
- `proxy/extension/tests/fixtures/...` — a minimal `static/index.html` fixture, if a temp dir isn't used.
