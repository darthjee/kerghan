import { BadRequestException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { AuthorizationRequestAbuseGuardService } from './authorization-request-abuse-guard.service.js';
import type { OpenAuthorizationRequest } from './authorization-request-result.js';
import { compareOrDummy } from './dummy-digest.js';
import { AuthorizationRequest } from './entities/authorization-request.entity.js';
import { User } from './entities/user.entity.js';
import { AuthorizationRequestApprovedEvent } from './events/authorization-request-approved.event.js';
import { AuthorizationRequestDeniedEvent } from './events/authorization-request-denied.event.js';

// Uniform failure message shared by every `authorize`/`deny` rejection branch, so a business
// rejection never leaks which specific check failed.
const AUTHORIZE_FAILURE_MESSAGE = 'Unable to authorize this request';
const DENY_FAILURE_MESSAGE = 'Unable to deny this request';

/**
 * The approver device's side of the login-by-authorization flow: `listOpenForUser`/`authorize`/
 * `deny`. The requesting device's `create`/`poll` live in `AuthorizationRequestService`. Not
 * exported from `AuthModule` — an internal collaborator only. The `authorize` cool-off lockout is
 * delegated to `AuthorizationRequestAbuseGuardService`. Depends only on injected
 * repositories/services — never reads env vars or global state directly.
 */
@Injectable()
export class AuthorizationRequestApprovalService {
  private readonly authorizationRequestRepository: Repository<AuthorizationRequest>;
  private readonly userRepository: Repository<User>;
  private readonly eventEmitter: EventEmitter2;
  private readonly abuseGuard: AuthorizationRequestAbuseGuardService;

  /**
   * @param {Repository<AuthorizationRequest>} authorizationRequestRepository - The authorization-request repository.
   * @param {Repository<User>} userRepository - The Auth module's user repository.
   * @param {EventEmitter2} eventEmitter - Fires the `authorization-request.approved`/`.denied` events.
   * @param {AuthorizationRequestAbuseGuardService} abuseGuard - Cool-off lockout checks for `authorize`.
   */
  constructor(
    @InjectRepository(AuthorizationRequest) authorizationRequestRepository: Repository<AuthorizationRequest>,
    @InjectRepository(User) userRepository: Repository<User>,
      eventEmitter: EventEmitter2,
      abuseGuard: AuthorizationRequestAbuseGuardService,
  ) {
    this.authorizationRequestRepository = authorizationRequestRepository;
    this.userRepository = userRepository;
    this.eventEmitter = eventEmitter;
    this.abuseGuard = abuseGuard;
  }

  /**
   * Lists the caller's own `open`, non-expired authorization requests, newest first. Rows with
   * `userId: null` or belonging to a different user are excluded by the `WHERE` clause itself.
   * @param {number} userId - The approver's own user ID (`request.user.sub`).
   * @returns {Promise<OpenAuthorizationRequest[]>} The caller's open, non-expired requests.
   */
  async listOpenForUser(userId: number): Promise<OpenAuthorizationRequest[]> {
    const requests = await this.authorizationRequestRepository.find({
      where: { userId, status: 'open', expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });

    return requests.map((request) => ({
      uuid: request.uuid,
      requestIp: request.requestIp,
      requestUserAgent: request.requestUserAgent,
      createdAt: request.createdAt,
      expiresAt: request.expiresAt,
      keepSignedIn: request.keepSignedIn,
    }));
  }

  /**
   * Authorizes an open request raised against the caller's own username, re-verifying the
   * approver's current password. Every failure branch — missing row, wrong owner, wrong status,
   * expired, wrong password, or locked-out — throws the same `BadRequestException`. A per-row
   * cool-off tracks consecutive wrong-password attempts, locking the row for a configured
   * duration once the threshold is reached. A locked-out attempt still runs the password compare
   * (against `compareOrDummy`'s dummy digest if needed), so it is not measurably faster than a
   * normal attempt.
   * @param {string} uuid - The authorization request's UUID.
   * @param {number} approverUserId - The approver's own user ID (`request.user.sub`).
   * @param {string} password - The approver's current plaintext password.
   * @returns {Promise<void>} Resolves once the request is marked `approved`.
   * @throws {BadRequestException} On any ownership, status, expiry, password, or lock-out failure.
   */
  async authorize(uuid: string, approverUserId: number, password: string): Promise<void> {
    const request = await this.#loadOwnedOpenRequest(uuid, approverUserId, AUTHORIZE_FAILURE_MESSAGE);

    if (request.expiresAt < new Date()) {
      throw new BadRequestException(AUTHORIZE_FAILURE_MESSAGE);
    }

    const lockedOut = this.abuseGuard.isLockedOut(request);
    const passwordValid = await this.#approverPasswordValid(approverUserId, password);

    if (lockedOut || !passwordValid) {
      if (!lockedOut) {
        await this.abuseGuard.registerAuthorizeFailure(request);
      }

      throw new BadRequestException(AUTHORIZE_FAILURE_MESSAGE);
    }

    await this.authorizationRequestRepository.update(request.id, {
      status: 'approved',
      approvedByUserId: approverUserId,
      resolvedAt: new Date(),
      authorizeFailedAttempts: 0,
      authorizeLockedUntil: null,
    });

    this.eventEmitter.emit('authorization-request.approved', new AuthorizationRequestApprovedEvent(uuid, approverUserId));
  }

  /**
   * Denies an open authorization request raised against the caller's own username. No password
   * is required (lower-stakes than `authorize`). Every failure branch — missing row, wrong owner,
   * wrong status — throws the same `BadRequestException`. No expiry check is performed (unlike
   * `authorize`).
   * @param {string} uuid - The authorization request's UUID.
   * @param {number} approverUserId - The approver's own user ID (`request.user.sub`).
   * @returns {Promise<void>} Resolves once the request is marked `denied`.
   * @throws {BadRequestException} On any ownership or status failure.
   */
  async deny(uuid: string, approverUserId: number): Promise<void> {
    const request = await this.#loadOwnedOpenRequest(uuid, approverUserId, DENY_FAILURE_MESSAGE);

    await this.authorizationRequestRepository.update(request.id, { status: 'denied', resolvedAt: new Date() });

    this.eventEmitter.emit('authorization-request.denied', new AuthorizationRequestDeniedEvent(uuid, approverUserId));
  }

  async #loadOwnedOpenRequest(uuid: string, approverUserId: number, failureMessage: string): Promise<AuthorizationRequest> {
    const request = await this.authorizationRequestRepository.findOneBy({ uuid });

    if (!request || request.userId !== approverUserId || request.status !== 'open') {
      throw new BadRequestException(failureMessage);
    }

    return request;
  }

  async #approverPasswordValid(approverUserId: number, password: string): Promise<boolean> {
    const approver = await this.userRepository.findOneBy({ id: approverUserId });

    return compareOrDummy(password, approver?.passwordDigest);
  }
}
