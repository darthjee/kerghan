import { githubIssue, issue, issuePage, jsonResponse, type GithubCase } from '../../../integrations/tests/support/github-builders.js';
import { CANARY_INSTALLATION_TOKEN } from '../../../integrations/tests/support/integrations-github-harness.js';
import { UnexpectedNetworkCall } from '../../../integrations/tests/support/no-network-guard.js';

/** One request the real Integrations clients sent to the scripted GitHub. */
export interface ScriptedCall {
  method: string;
  url: string;
  /** The `Authorization` header: it is the credential on the wire, which only the clients may ever see. */
  authorization: string | null;
}

/** What a request is answered with: the mint, or the scripted case of that name. */
const ROUTES: Array<{ method: string; pattern: RegExp; target: 'mint' | 'reads' | 'probes' | 'writes' | 'blocked_by' | 'parent' }> = [
  { method: 'POST', pattern: /\/app\/installations\/\d+\/access_tokens$/, target: 'mint' },
  { method: 'PATCH', pattern: /\/repos\/[^/]+\/[^/]+\/issues\/\d+$/, target: 'writes' },
  { method: 'GET', pattern: /\/repos\/[^/]+\/[^/]+\/issues\?per_page=1$/, target: 'probes' },
  { method: 'GET', pattern: /\/repos\/[^/]+\/[^/]+\/issues\/\d+\/dependencies\/blocked_by\?per_page=100$/, target: 'blocked_by' },
  { method: 'GET', pattern: /\/repos\/[^/]+\/[^/]+\/issues\/\d+\/parent$/, target: 'parent' },
  { method: 'GET', pattern: /\/repos\/[^/]+\/[^/]+\/issues\/\d+$/, target: 'reads' },
];

/**
 * GitHub, mocked at the `fetch` level for the canary sweeps: the real Integrations services run
 * and send real requests (credentials included), and this answers them. Routes:
 * `GET /repos/{owner}/{name}/issues/{n}` answers the `reads` case, `GET .../issues?per_page=1` (the
 * access probe) the `probes` case, `PATCH .../issues/{n}` the `writes` case,
 * `GET .../issues/{n}/dependencies/blocked_by` (the reconcile's unconditional dependency pull,
 * `docs/agents/specs/issue-dependencies/sync.md#pull-github-local-edge`) always answers an empty
 * list, `GET .../issues/{n}/parent` (the unconditional parent pull) always answers `404` (no
 * parent), and the GitHub App's installation-token mint answers a `ghs_` canary token. Any other
 * request throws like the no-network guard.
 */
export class ScriptedGithub {
  readonly calls: ScriptedCall[] = [];
  readonly fetch: jest.Mock;
  readonly #now: () => Date;
  readonly #taken = new Map<GithubCase, number>();
  readonly #readsByNumber = new Map<number, GithubCase>();
  #reads: GithubCase = issue(githubIssue({ number: 12, title: 'T', body: 'B' }), { etag: 'W/"g1"' });
  #probes: GithubCase = issuePage([]);
  #writes: GithubCase = issue(githubIssue({ number: 12, title: 'T', body: 'B' }), { etag: 'W/"g2"' });
  #original: typeof fetch | undefined;

  /**
   * @param now - The harness clock, for the mint's expiry.
   */
  constructor(now: () => Date) {
    this.#now = now;
    this.fetch = jest.fn((url: unknown, init?: RequestInit) => this.#answer(String(url), init));
  }

  /** Scripts the answer of the issue `GET`. */
  reads(answer: GithubCase): this {
    this.#reads = answer;

    return this;
  }

  /** Scripts the answer of the issue `GET` for one issue number (the other numbers keep the `reads` answer). */
  readsFor(number: number, answer: GithubCase): this {
    this.#readsByNumber.set(number, answer);

    return this;
  }

  /** Scripts the answer of the access probe (`GET .../issues?per_page=1`). */
  probes(answer: GithubCase): this {
    this.#probes = answer;

    return this;
  }

  /** Scripts the answer of the issue `PATCH`. */
  writes(answer: GithubCase): this {
    this.#writes = answer;

    return this;
  }

  /** Replaces `globalThis.fetch` with the script. */
  install(): void {
    this.#original = globalThis.fetch;
    globalThis.fetch = this.fetch as unknown as typeof fetch;
  }

  /** Puts the original `fetch` back. */
  restore(): void {
    if (this.#original) globalThis.fetch = this.#original;
    this.#original = undefined;
  }

  /** Forgets the recorded calls. */
  clear(): void {
    this.calls.length = 0;
    this.#taken.clear();
    this.#readsByNumber.clear();
    this.fetch.mockClear();
  }

  /**
   * The recorded calls to the field-sync issue endpoints: the mint and the pulls'
   * `GET .../dependencies/blocked_by` and `GET .../parent` excluded (every reconcile makes them,
   * independently of the field sync this sweep verifies).
   */
  issueCalls(): ScriptedCall[] {
    return this.calls.filter((call) => !call.url.includes('/access_tokens') && !call.url.includes('/dependencies/blocked_by') && !call.url.endsWith('/parent'));
  }

  async #answer(url: string, init: RequestInit | undefined): Promise<Response> {
    const method = init?.method ?? 'GET';
    const headers = init?.headers as Record<string, string> | undefined;

    this.calls.push({ method, url, authorization: headers?.Authorization ?? headers?.authorization ?? null });

    const route = ROUTES.find((candidate) => candidate.method === method && candidate.pattern.test(url));

    if (route === undefined) throw new UnexpectedNetworkCall(url);
    if (route.target === 'mint') return this.#mint();
    if (route.target === 'blocked_by') return jsonResponse(200, []);
    if (route.target === 'parent') return jsonResponse(404, { message: 'Not Found' });

    return this.#respond(this.#scripted(route.target, url));
  }

  #scripted(target: 'reads' | 'probes' | 'writes', url: string): GithubCase {
    if (target === 'reads') return this.#readsByNumber.get(Number(url.split('/').at(-1))) ?? this.#reads;

    return { probes: this.#probes, writes: this.#writes }[target];
  }

  #mint(): Response {
    return jsonResponse(201, { token: CANARY_INSTALLATION_TOKEN, expires_at: new Date(this.#now().getTime() + 3_600_000).toISOString() });
  }

  #respond(answer: GithubCase): Response {
    const { raw } = answer;

    if (raw === null) throw new Error(`${answer.name} makes no GitHub call`);
    if (typeof raw === 'function') return raw('array');
    if ('throws' in raw) throw raw.throws();

    const index = this.#taken.get(answer) ?? 0;

    this.#taken.set(answer, index + 1);

    return raw.sequence[Math.min(index, raw.sequence.length - 1)]();
  }
}
