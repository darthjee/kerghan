import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DefaultUserConfig } from './default-user.config.js';
import { User, UserStatus } from './entities/user.entity.js';

/**
 * The outcome of {@link AdminPromotionService#promote}. Every variant that
 * carries a `username` carries the **stored** username (which may differ from
 * the requested one in case or accents, per the column's collation).
 */
export type AdminPromotionResult =
  | { outcome: 'promoted'; username: string }
  | { outcome: 'approved_and_promoted'; username: string }
  | { outcome: 'already_admin'; username: string }
  | { outcome: 'default_user'; username: string }
  | { outcome: 'denied'; username: string }
  | { outcome: 'conflict'; username: string }
  | { outcome: 'not_found' };

/**
 * The rules for making an existing account an approved admin outside the
 * HTTP API (used by the `auth:make-admin` command). Depends only on the
 * `User` repository and {@link DefaultUserConfig} — not on
 * `DefaultUserService`, whose boot hook writes to the database — and returns
 * a discriminated result instead of throwing HTTP exceptions. Sessions are
 * left untouched, as in `AdminService#approveUser`.
 */
@Injectable()
export class AdminPromotionService {
  private readonly userRepository: Repository<User>;
  private readonly defaultUserConfig: DefaultUserConfig;

  /**
   * @param {Repository<User>} userRepository - The Auth module's user repository.
   * @param {DefaultUserConfig} defaultUserConfig - Tells whether the default
   *   user feature is on and which username it is configured with.
   */
  constructor(
    @InjectRepository(User) userRepository: Repository<User>,
      defaultUserConfig: DefaultUserConfig,
  ) {
    this.userRepository = userRepository;
    this.defaultUserConfig = defaultUserConfig;
  }

  /**
   * Makes the user an approved admin. Rules, in order: unknown user
   * (`not_found`); `denied` user (`denied`, even when already an admin);
   * approved admin (`already_admin`, no write); default user (`default_user`,
   * matched by id); otherwise one write guarded on the status that was read
   * (`promoted`, or `approved_and_promoted` for a `pending` user), or
   * `conflict` when that status changed in between.
   * @param {string} username - The username, matched by the column's collation.
   * @returns {Promise<AdminPromotionResult>} What happened.
   */
  async promote(username: string): Promise<AdminPromotionResult> {
    const user = await this.userRepository.findOneBy({ username });

    if (!user) {
      return { outcome: 'not_found' };
    }

    const refusal = await this.#refusalFor(user);

    return refusal ?? this.#promoteGuarded(user);
  }

  async #refusalFor(user: User): Promise<AdminPromotionResult | null> {
    const { username } = user;

    if (user.status === UserStatus.DENIED) {
      return { outcome: 'denied', username };
    }

    if (user.isAdmin && user.status === UserStatus.APPROVED) {
      return { outcome: 'already_admin', username };
    }

    return await this.#isDefaultUser(user) ? { outcome: 'default_user', username } : null;
  }

  async #isDefaultUser(user: User): Promise<boolean> {
    if (!this.defaultUserConfig.isEnabled()) {
      return false;
    }

    const defaultUser = await this.userRepository.findOneBy({ username: this.defaultUserConfig.username() });

    return defaultUser !== null && defaultUser.id === user.id;
  }

  async #promoteGuarded(user: User): Promise<AdminPromotionResult> {
    const { username, status } = user;
    const { affected } = await this.userRepository.update(
      { id: user.id, status },
      { isAdmin: true, status: UserStatus.APPROVED },
    );

    if (!affected) {
      return { outcome: 'conflict', username };
    }

    return { outcome: status === UserStatus.PENDING ? 'approved_and_promoted' : 'promoted', username };
  }
}
