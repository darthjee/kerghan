/**
 * The string enumeration of `repositories.provider`: which remote system a
 * repository row is backed by. Mirrors `INTEGRATION_PROVIDERS`/
 * `IntegrationProvider` (`src/integrations/integration-enums.ts`) — the
 * database stores a plain string; this is what the code validates against.
 * `'github'` is the only real value this issue ships with (see
 * `docs/agents/issues/737-decouple-repository-from-github-introduce-a-generic-provider-abstraction.md`).
 */

/** Every provider a repository may be backed by. */
export const REPOSITORY_PROVIDERS = ['github'] as const;
/** A `repositories.provider` value. */
export type RepositoryProvider = (typeof REPOSITORY_PROVIDERS)[number];
