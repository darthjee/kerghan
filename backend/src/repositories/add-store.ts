import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { parseSourceKey } from './source-key.js';
import type { RepositoryProvider } from './types/repository-provider.js';
import { Clock } from '../core/clock.js';
import type { RepoRef, RepositoryRename, RepositorySnapshot } from './types/repositories-api.types.js';

/** A resolved row: its internal id never leaves the module. `provider` tells `#ownedLink` which integrations may link it. */
export interface ResolvedRow {
  id: number;
  provider: RepositoryProvider;
}

// The `repositories.owner` and `repositories.name` column widths.
const OWNER_MAX = 39;
const NAME_MAX = 100;

/** How a conditional mark ended. */
export type MarkResult = 'added' | 'already_added' | 'gone';

/**
 * Add's row lookup and conditional write (`docs/agents/backend/routes/repositories.md#add`
 * and `#repo-ref`), over the caller's own rows only.
 */
@Injectable()
export class AddStore {
  /**
   * @param {DataSource} dataSource - The connection.
   * @param {Clock} clock - The time source (`added_at`).
   */
  constructor(
    private readonly dataSource: DataSource,
    private readonly clock: Clock,
  ) {}

  /**
   * Resolves a ref among the user's rows. `fullName` matches `owner/name`
   * case-insensitively; a tie breaks on the latest `last_seen_at`, then the
   * highest `id`.
   * @param {number} userId - The user.
   * @param {RepoRef} ref - The ref.
   * @returns {Promise<ResolvedRow | null>} The row, or `null`.
   */
  async resolve(userId: number, ref: RepoRef): Promise<ResolvedRow | null> {
    if ('githubId' in ref) {
      return this.#first('SELECT id, provider FROM repositories WHERE user_id = ? AND github_id = ?', [userId, ref.githubId]);
    }

    const parts = ref.fullName.split('/');

    if (parts.length !== 2) return null;

    return this.#first(
      'SELECT id, provider FROM repositories WHERE user_id = ? AND LOWER(owner) = LOWER(?) AND LOWER(name) = LOWER(?) '
      + 'ORDER BY last_seen_at DESC, id DESC LIMIT 1',
      [userId, parts[0], parts[1]],
    );
  }

  /**
   * The ids of the user's integrations whose source lists a repository row: the `integration:<id>`
   * rows of `repositories_sources`. A `handle` source is never returned. One indexed query.
   * @param {number} userId - The user.
   * @param {number} repositoryId - The internal repository id.
   * @returns {Promise<number[]>} The integration ids, ascending.
   */
  async integrationSourceIds(userId: number, repositoryId: number): Promise<number[]> {
    const rows: Array<{ source_key: string }> = await this.dataSource.query(
      'SELECT source_key FROM repositories_sources WHERE user_id = ? AND repository_id = ? AND source_key LIKE \'integration:%\'',
      [userId, repositoryId],
    );

    return rows
      .flatMap(({ source_key: key }) => {
        const parsed = parseSourceKey(key);

        return parsed?.kind === 'integration' ? [parsed.integrationId] : [];
      })
      .sort((a, b) => a - b);
  }

  /**
   * The conditional mark: only a not-added row of the user is written; on
   * zero rows the row is re-read to tell a concurrent Add from a prune.
   * @param {number} userId - The user.
   * @param {ResolvedRow} row - The row.
   * @param {number | null} integrationId - The access link.
   * @param {RepositorySnapshot} [snapshot] - The re-check's metadata, stored with the mark.
   * @returns {Promise<MarkResult>} The outcome.
   */
  async mark(userId: number, row: ResolvedRow, integrationId: number | null, snapshot?: RepositorySnapshot): Promise<MarkResult> {
    const now = this.clock.now();
    const set = snapshot === undefined ? '' : ', owner = ?, name = ?, private = ?';
    const result: { affectedRows: number } = await this.dataSource.query(
      `UPDATE repositories SET added_at = ?, integration_id = ?, updated_at = ?${set} WHERE id = ? AND user_id = ? AND added_at IS NULL`,
      [now, integrationId, now, ...(snapshot === undefined ? [] : [snapshot.owner, snapshot.name, snapshot.private]), row.id, userId],
    );

    if (result.affectedRows === 1) return 'added';

    return (await this.#first('SELECT id FROM repositories WHERE id = ? AND user_id = ?', [row.id, userId])) === null
      ? 'gone'
      : 'already_added';
  }

  /**
   * Refreshes a row's stored owner and name after GitHub renamed the repository (a `301` of a
   * read or push, E65). Only the caller's own row is written, and nothing else on it changes (not
   * `added_at`, not the access link). A name that does not fit the columns is ignored. The same
   * names again write nothing.
   * @param {number} userId - The user.
   * @param {number} repositoryId - The internal repository id.
   * @param {RepositoryRename} renamedTo - The new owner and name.
   * @returns {Promise<void>} Resolves once the row is up to date (or was not found).
   */
  async rename(userId: number, repositoryId: number, renamedTo: RepositoryRename): Promise<void> {
    const { owner, name } = renamedTo;

    if (owner.length === 0 || owner.length > OWNER_MAX || name.length === 0 || name.length > NAME_MAX) return;

    await this.dataSource.query(
      'UPDATE repositories SET owner = ?, name = ?, updated_at = ? '
      + 'WHERE id = ? AND user_id = ? AND (owner <> ? OR name <> ?)',
      [owner, name, this.clock.now(), repositoryId, userId, owner, name],
    );
  }

  /**
   * @param {string} sql - A `SELECT id, provider …` query.
   * @param {unknown[]} params - Its parameters.
   * @returns {Promise<ResolvedRow | null>} The first row, or `null`.
   */
  async #first(sql: string, params: unknown[]): Promise<ResolvedRow | null> {
    const rows: Array<{ id: number; provider: RepositoryProvider }> = await this.dataSource.query(sql, params);

    return rows.length === 0 ? null : { id: rows[0].id, provider: rows[0].provider };
  }
}
