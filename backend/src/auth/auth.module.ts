import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccountEditAbuseGuardService } from './account-edit-abuse-guard.service.js';
import { AccountHandleService } from './account-handle.service.js';
import { AccountService } from './account.service.js';
import { AdminController } from './admin.controller.js';
import { AdminService } from './admin.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthorizationRequestAbuseGuardService } from './authorization-request-abuse-guard.service.js';
import { AuthorizationRequestController } from './authorization-request.controller.js';
import { AuthorizationRequestApprovalService } from './authorization-request-approval.service.js';
import { AuthorizationRequestService } from './authorization-request.service.js';
import { DefaultUserConfig } from './default-user.config.js';
import { DefaultUserService } from './default-user.service.js';
import { SESSION_LOOKUP } from '../core/session-lookup.js';
import { MailModule } from '../mail/mail.module.js';
import { AccountEditLockout } from './entities/account-edit-lockout.entity.js';
import { AuthorizationRequest } from './entities/authorization-request.entity.js';
import { PasswordResetToken } from './entities/password-reset-token.entity.js';
import { RefreshToken } from './entities/refresh-token.entity.js';
import { User } from './entities/user.entity.js';
import { PasswordRecoveryRequestedListener } from './events/password-recovery-requested.listener.js';
import { PasswordResetService } from './password-reset.service.js';
import { SessionController } from './session.controller.js';
import { SessionService } from './session.service.js';
import { TokenService } from './token.service.js';
import { UserApprovalConfig } from './user-approval.config.js';
import { UserUpdateService } from './user-update.service.js';

/**
 * The Auth module — always-on (imported directly into `AppModule`, not
 * lazy-loaded), per the issue's module classification. Exports `AuthService`
 * for other modules' direct-DI reads, per the hybrid inter-module
 * communication pattern (a module never writes to another module's tables;
 * reads happen only through the exported service), and
 * `AccountHandleService` so the Repositories module reads the account's
 * GitHub handle without touching `auth_users`. Also provides and
 * exports Core's `SESSION_LOOKUP` (implemented by `SessionService`), so the
 * global `JwtGuard` can check each request's session without `core/`
 * importing `auth/`.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      User,
      RefreshToken,
      PasswordResetToken,
      AuthorizationRequest,
      AccountEditLockout,
    ]),
    MailModule,
  ],
  controllers: [AuthController, AdminController, AuthorizationRequestController, SessionController],
  providers: [
    AuthService,
    AccountService,
    AccountEditAbuseGuardService,
    AccountHandleService,
    AdminService,
    PasswordResetService,
    SessionService,
    TokenService,
    UserUpdateService,
    AuthorizationRequestService,
    AuthorizationRequestApprovalService,
    AuthorizationRequestAbuseGuardService,
    PasswordRecoveryRequestedListener,
    DefaultUserService,
    { provide: SESSION_LOOKUP, useExisting: SessionService },
    {
      provide: DefaultUserConfig,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): DefaultUserConfig =>
        DefaultUserConfig.fromConfigService(configService),
    },
    {
      provide: UserApprovalConfig,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): UserApprovalConfig =>
        UserApprovalConfig.fromConfigService(configService),
    },
  ],
  exports: [AuthService, SESSION_LOOKUP, AccountHandleService],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class AuthModule {}
