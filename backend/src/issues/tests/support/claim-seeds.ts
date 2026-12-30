import { randomUUID } from 'node:crypto';
import type { DataSource } from 'typeorm';
import { SEED_TIME } from './issues-seeds.js';
import { IssueClaim } from '../../entities/issue-claim.entity.js';

/**
 * Inserts the claim of an issue.
 * @param ds - The data source.
 * @param issueId - The internal id of the issue.
 * @param expiresAt - When the claim expires.
 * @returns The claim id.
 */
export async function seedClaim(ds: DataSource, issueId: number, expiresAt: Date): Promise<string> {
  const uuid = randomUUID();

  await ds.getRepository(IssueClaim).insert({ uuid, issueId, expiresAt, createdAt: SEED_TIME });

  return uuid;
}

/**
 * The internal ids of the issues that have a claim row, expired or not.
 * @param ds - The data source.
 * @returns The ids, ascending.
 */
export async function claimedIssueIds(ds: DataSource): Promise<number[]> {
  const rows = await ds.getRepository(IssueClaim).find({ order: { issueId: 'ASC' } });

  return rows.map((row) => row.issueId);
}
