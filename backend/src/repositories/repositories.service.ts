import { Injectable } from '@nestjs/common';
import { AddStore } from './add-store.js';
import { HandleReconciler, type RequestReconciliation } from './handle-reconciler.js';
import { type ListingRow, type ListingScope, RepositoriesListingQuery } from './repositories-listing.query.js';
import { HANDLE_SOURCE_KEY, parseSourceKey } from './source-key.js';
import { SyncLauncher } from './sync-launcher.js';
import { SyncRunner } from './sync-runner.js';
import { SyncStateReader } from './sync-state-reader.js';
import { type ClaimMode, SyncStateStore } from './sync-state.store.js';
import type { RepositoryProvider } from './types/repository-provider.js';
import { IntegrationsGithubService } from '../integrations/integrations-github.public.js';
import type {
  FoundRepository,
  ListInput,
  ListResult,
  MarkAddedOutcome,
  ProjectRepositoryLookup,
  RepoRef,
  RepositoryRename,
  RepositorySnapshot,
  RepositorySummary,
  SyncStateResult,
  TriggerOutcome,
} from './types/repositories-api.types.js';

/**
 * The Repositories module's only surface for the controller (#464): typed
 * inputs and outputs, no HTTP types. Every method takes `userId` from the
 * caller's session and scopes every query by it
 * (`docs/agents/modules/repositories.md#ownership`). Nothing here calls GitHub:
 * the integrations are read through `listIntegrations` /
 * `listUsableIntegrations`, which read the database.
 */
@Injectable()
export class RepositoriesService {
  /**
   * @param {RepositoriesListingQuery} listing - The listing SQL.
   * @param {SyncStateReader} stateReader - The sync-state derivation.
   * @param {SyncStateStore} store - The lock (claim, lease-aware read).
   * @param {HandleReconciler} reconciler - The entry-point handle reconciliation.
   * @param {AddStore} addStore - Add's lookup and conditional write.
   * @param {SyncLauncher} launcher - Starts a claimed run detached.
   * @param {SyncRunner} runner - Builds the run's task.
   * @param {IntegrationsGithubService} github - Lists the user's integrations (DB reads only).
   */
  constructor(
    private readonly listing: RepositoriesListingQuery,
    private readonly stateReader: SyncStateReader,
    private readonly store: SyncStateStore,
    private readonly reconciler: HandleReconciler,
    private readonly addStore: AddStore,
    private readonly launcher: SyncLauncher,
    private readonly runner: SyncRunner,
    private readonly github: IntegrationsGithubService,
  ) {}

  /**
   * One page of the user's repositories (`docs/agents/backend/routes/repositories.md#listing`), filtered and searched before pagination.
   * @param {number} userId - The session's user.
   * @param {ListInput} input - The validated page, filter and search.
   * @returns {Promise<ListResult>} The rows and the filtered totals.
   */
  async list(userId: number, input: ListInput): Promise<ListResult> {
    const { rows, total } = await this.listing.page(userId, input, await this.#scope(userId));

    return { repositories: rows, page: input.page, perPage: input.perPage, total, totalPages: Math.ceil(total / input.perPage) };
  }

  /**
   * The sync-state object (`docs/agents/backend/routes/repositories.md#sync-state`). Never starts a sync.
   * @param {number} userId - The session's user.
   * @returns {Promise<SyncStateResult>} The object.
   */
  async syncState(userId: number): Promise<SyncStateResult> {
    const [view, integrations, usable] = await Promise.all([
      this.store.readState(userId),
      this.github.listIntegrations(userId),
      this.github.listUsableIntegrations(userId),
    ]);

    return this.stateReader.read(userId, view, { integrations, handle: view.handle }, usable);
  }

  /**
   * The listing's stale-sync trigger: starts a sync only when the last one is
   * stale and outside the Refresh cooldown.
   * @param {number} userId - The session's user.
   * @returns {Promise<TriggerOutcome>} What happened.
   */
  triggerIfStale(userId: number): Promise<TriggerOutcome> {
    return this.#trigger(userId, 'stale');
  }

  /**
   * Refresh: starts a sync unless one is running or the cooldown is on.
   * @param {number} userId - The session's user.
   * @returns {Promise<TriggerOutcome>} What happened.
   */
  refresh(userId: number): Promise<TriggerOutcome> {
    return this.#trigger(userId, 'refresh');
  }

  /**
   * The entry-point reconciliation for routes that start no sync (sync
   * state, Add): creates the sync-state row for an existing user and
   * reconciles the handle.
   * @param {number} userId - The session's user.
   * @returns {Promise<RequestReconciliation>} The current handle, or `no_user`.
   */
  reconcileForRequest(userId: number): Promise<RequestReconciliation> {
    return this.reconciler.forRequest(userId);
  }

  /**
   * Resolves a repo ref among the user's own rows (`docs/agents/backend/routes/repositories.md#repo-ref`).
   * @param {number} userId - The session's user.
   * @param {RepoRef} ref - The validated ref.
   * @returns {Promise<FoundRepository | null>} What Add needs (the listing row nested under
   *   `repository`, apart from Add's internal candidate inputs), or `null` (#464 answers `404`).
   */
  async findByRef(userId: number, ref: RepoRef): Promise<FoundRepository | null> {
    const resolved = await this.addStore.resolve(userId, ref);
    const row = resolved === null ? null : await this.listing.one(userId, resolved, await this.#scope(userId));

    return row === null ? null : found(row);
  }

  /**
   * Resolves a repo ref among the user's own rows for a project (the same case-insensitive
   * `fullName` match and tie-break as Add), with the row's derived status. Nothing is written.
   * @param {number} userId - The session's user.
   * @param {RepoRef} ref - The validated ref.
   * @returns {Promise<ProjectRepositoryLookup | null>} The internal id, whether the row is added
   *   and its summary, or `null` when the ref is not among the caller's rows.
   */
  async resolveForProject(userId: number, ref: RepoRef): Promise<ProjectRepositoryLookup | null> {
    const resolved = await this.addStore.resolve(userId, ref);
    const row = resolved === null ? null : await this.listing.one(userId, resolved, await this.#scope(userId));

    return row === null ? null : { repositoryId: row.id, added: row.repository.addedAt !== null, summary: summarize(row) };
  }

  /**
   * The summaries of the user's rows by internal id, read in one set of queries for a whole page
   * of projects. An id the user does not hold (a dangling reference) is absent from the map.
   * @param {number} userId - The session's user.
   * @param {number[]} repositoryIds - The internal ids stored by projects.
   * @returns {Promise<Map<number, RepositorySummary>>} The summary of each id found.
   */
  async projectSummaries(userId: number, repositoryIds: number[]): Promise<Map<number, RepositorySummary>> {
    const ids = [...new Set(repositoryIds)];
    const rows = ids.length === 0 ? [] : await this.listing.many(userId, { ids }, await this.#scope(userId));

    return new Map(rows.map((row) => [row.id, summarize(row)]));
  }

  /**
   * The ids of the user's integrations whose source lists a repository row (`integration:<id>`
   * source rows). A GitHub handle's public listing is never returned: a handle alone is not a
   * credential candidate. The Issues module orders and filters these into its candidates.
   * @param {number} userId - The session's user.
   * @param {number} repositoryId - The internal id stored by a project.
   * @returns {Promise<number[]>} The integration ids, ascending; empty when none lists it.
   */
  integrationSourceIds(userId: number, repositoryId: number): Promise<number[]> {
    return this.addStore.integrationSourceIds(userId, repositoryId);
  }

  /**
   * Persists a rename GitHub reported (a `301` of a read or push, E65): refreshes the stored owner
   * and name of one of the user's rows, so later calls address the repository by its new name.
   * Nothing else on the row changes, and a row the user does not hold is left alone.
   * @param {number} userId - The user.
   * @param {number} repositoryId - The internal id stored by a project.
   * @param {RepositoryRename} renamedTo - The new `owner` and `name`.
   * @returns {Promise<void>} Resolves once the row is up to date.
   */
  applyRename(userId: number, repositoryId: number, renamedTo: RepositoryRename): Promise<void> {
    return this.addStore.rename(userId, repositoryId, renamedTo);
  }

  /**
   * Add's conditional write (`docs/agents/backend/routes/repositories.md#add`): marks a not-added row of the
   * user as added with its access link. A link that is not one of the user's
   * own integrations is stored as `null` (the end-of-sync link fill fills it,
   * `docs/agents/modules/integrations/github-service.md#access-link-on-add`), never as another user's id.
   * @param {number} userId - The session's user.
   * @param {RepoRef} ref - The repo (as resolved by `findByRef`; a `githubId` ref is exact).
   * @param {number | null} integrationId - The access link, or `null`.
   * @param {RepositorySnapshot} [snapshot] - The re-check's metadata, stored with the mark.
   * @returns {Promise<MarkAddedOutcome>} `added`, `already_added` (a concurrent Add won) or `gone` (pruned).
   */
  async markAdded(userId: number, ref: RepoRef, integrationId: number | null, snapshot?: RepositorySnapshot): Promise<MarkAddedOutcome> {
    const resolved = await this.addStore.resolve(userId, ref);

    if (resolved === null) return { kind: 'gone' };

    const kind = await this.addStore.mark(userId, resolved, await this.#ownedLink(userId, integrationId, resolved.provider), snapshot);
    const row = kind === 'gone' ? null : await this.listing.one(userId, resolved, await this.#scope(userId));

    return row === null || kind === 'gone' ? { kind: 'gone' } : { kind, repository: row.repository };
  }

  /**
   * Reconciles, claims and, on `started`, launches the run detached.
   * @param {number} userId - The session's user.
   * @param {ClaimMode} mode - The trigger.
   * @returns {Promise<TriggerOutcome>} What happened.
   */
  async #trigger(userId: number, mode: ClaimMode): Promise<TriggerOutcome> {
    // `forRequest` creates the sync-state row (under the user-exists lock) when missing.
    if ((await this.reconciler.forRequest(userId)).kind === 'no_user') return { kind: 'no_user' };

    const outcome = await this.store.claim(userId, mode);

    switch (outcome.kind) {
      case 'started':
        this.launcher.launch(this.runner.task(userId, outcome.runId));
        return { kind: 'started' };
      case 'cooldown':
        return { ...outcome, refreshAvailableAt: this.stateReader.cooldownEnd(outcome.lastStartedAt) };
      case 'missing':
        return { kind: 'no_user' };
      default:
        return outcome;
    }
  }

  /**
   * @param {number} userId - The user.
   * @param {number | null} integrationId - The caller-supplied access link.
   * @param {RepositoryProvider} provider - The repository's own provider; the integration must match it.
   * @returns {Promise<number | null>} The link when it is one of the user's integrations of the same
   *   provider, else `null`.
   */
  async #ownedLink(userId: number, integrationId: number | null, provider: RepositoryProvider): Promise<number | null> {
    if (integrationId === null) return null;

    const owned = await this.github.listIntegrations(userId);

    return owned.some((integration) => integration.id === integrationId && integration.provider === provider) ? integrationId : null;
  }

  /**
   * @param {number} userId - The user.
   * @returns {Promise<ListingScope>} The current sources.
   */
  async #scope(userId: number): Promise<ListingScope> {
    const [integrations, view] = await Promise.all([this.github.listIntegrations(userId), this.store.readState(userId)]);

    return { integrations, handle: view.handle };
  }
}

/**
 * @param {ListingRow} row - A listed row.
 * @returns {RepositorySummary} The project's view of the repository (no internal id).
 */
function summarize(row: ListingRow): RepositorySummary {
  const { githubId, owner, name, fullName, private: isPrivate, status } = row.repository;

  return { githubId, owner, name, fullName, private: isPrivate, status };
}

/**
 * @param {ListingRow} row - A listed row.
 * @returns {FoundRepository} The listing row, nested, plus Add's candidate inputs.
 */
function found(row: ListingRow): FoundRepository {
  const holderIntegrationIds = row.sourceKeys.flatMap((key) => {
    const parsed = parseSourceKey(key);

    return parsed?.kind === 'integration' ? [parsed.integrationId] : [];
  });

  return { repository: row.repository, holderIntegrationIds, handleSeesRepo: row.sourceKeys.includes(HANDLE_SOURCE_KEY) };
}
