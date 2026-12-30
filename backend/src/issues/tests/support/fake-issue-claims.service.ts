import { sampleIssue } from './fake-issues.service.js';
import type { IssueClaimsService } from '../../issue-claims.service.js';
import type { IssueResponse } from '../../issue-response.js';
import type { ReleaseClaimInput, RenewClaimInput, RenewClaimResponse } from '../../types/issues-api.types.js';

/** The `IssueClaimsService` methods the controller uses. */
export type IssueClaimsServiceSurface = Pick<IssueClaimsService, 'release' | 'renew'>;

/**
 * A recording stand-in for `IssueClaimsService` in the HTTP-layer specs (the real one runs MySQL):
 * every method answers a canned result, or throws the error set with `failWith`, and logs its call
 * (`calls`).
 */
export class FakeIssueClaimsService implements IssueClaimsServiceSurface {
  readonly calls: Array<{ method: keyof IssueClaimsServiceSurface; userId: number; args: unknown[] }> = [];
  #failure: { method: keyof IssueClaimsServiceSurface; error: Error } | null = null;

  /** Makes the next call of `method` throw `error`. */
  failWith(method: keyof IssueClaimsServiceSurface, error: Error): this {
    this.#failure = { method, error };

    return this;
  }

  async release(userId: number, projectUuid: string, issueUuid: string, input: ReleaseClaimInput): Promise<IssueResponse> {
    this.#record('release', userId, projectUuid, issueUuid, input);

    return sampleIssue();
  }

  async renew(userId: number, projectUuid: string, issueUuid: string, input: RenewClaimInput): Promise<RenewClaimResponse> {
    this.#record('renew', userId, projectUuid, issueUuid, input);

    return { claim: { id: input.claimId, expiresAt: '2026-06-01T13:00:00.000Z' } };
  }

  #record(method: keyof IssueClaimsServiceSurface, userId: number, ...args: unknown[]): void {
    this.calls.push({ method, userId, args });

    if (this.#failure?.method === method) {
      const { error } = this.#failure;

      this.#failure = null;
      throw error;
    }
  }
}
