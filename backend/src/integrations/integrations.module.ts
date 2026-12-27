import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { GithubSubIssueClientService } from './github-sub-issue-client.service.js';
import { Clock, SystemClock } from '../core/clock.js';
import { IntegrationCredentialLockout } from './entities/integration-credential-lockout.entity.js';
import { IntegrationGithubAppState } from './entities/integration-github-app-state.entity.js';
import { IntegrationOauthState } from './entities/integration-oauth-state.entity.js';
import { Integration } from './entities/integration.entity.js';
import { GithubStrategy } from './github/github.strategy.js';
import { IntegrationsGithubIssueWriter } from './github/integrations-github-issue-writer.service.js';
import { IntegrationsGithubService } from './github/integrations-github.service.js';
import { GithubAppClientService } from './github-app-client.service.js';
import { GithubAppRepoCaller } from './github-app-repo-caller.js';
import { GithubAuthenticatedRunner } from './github-authenticated-runner.js';
import { GithubClientService } from './github-client.service.js';
import { GithubDependencyClientService } from './github-dependency-client.service.js';
import { GithubInstallationTokenCache } from './github-installation-token-cache.js';
import { GithubIssueClientService } from './github-issue-client.service.js';
import { GithubIssueListClientService } from './github-issue-list-client.service.js';
import { GithubLabelClientService } from './github-label-client.service.js';
import { GithubRepoClientService } from './github-repo-client.service.js';
import { GithubUnauthenticatedBudget } from './github-unauthenticated-budget.js';
import { IntegrationConnectionTestService } from './integration-connection-test.service.js';
import { IntegrationCredentialAbuseGuardService } from './integration-credential-abuse-guard.service.js';
import { IntegrationCredentialService } from './integration-credential.service.js';
import { IntegrationLifecycleService } from './integration-lifecycle.service.js';
import { IntegrationStoreService } from './integration-store.service.js';
import { IntegrationTestCooldownService } from './integration-test-cooldown.service.js';
import { IntegrationsEncryptionService } from './integrations-encryption.service.js';
import { integrationsKeyProvider } from './integrations-key.js';
import { IntegrationsController } from './integrations.controller.js';
import { IntegrationsService } from './integrations.service.js';
import { ProviderRegistry } from './providers/provider-registry.js';
import { PROVIDER_STRATEGIES, ProviderStrategy } from './providers/provider-strategy.js';
import { buildGithubAppConfig, GITHUB_APP_CONFIG } from './types/github-app/github-app-config.js';
import { GithubAppEnabledGuard } from './types/github-app/github-app-enabled.guard.js';
import { GithubAppFlowService } from './types/github-app/github-app-flow.service.js';
import { GithubAppInstallationService } from './types/github-app/github-app-installation.service.js';
import { GithubAppRevocationService } from './types/github-app/github-app-revocation.service.js';
import { GithubAppSelectionService } from './types/github-app/github-app-selection.service.js';
import { GithubAppStateService } from './types/github-app/github-app-state.service.js';
import { GithubAppStore } from './types/github-app/github-app-store.js';
import { GithubAppUserVerificationService } from './types/github-app/github-app-user-verification.service.js';
import { GithubAppController } from './types/github-app/github-app.controller.js';
import { GithubAppStrategy } from './types/github-app/github-app.strategy.js';
import { IntegrationTypeRegistry } from './types/integration-type-registry.js';
import { INTEGRATION_TYPE_STRATEGIES, IntegrationTypeStrategy } from './types/integration-type-strategy.js';
import { OauthAppCodeExchangeService } from './types/oauth-app/oauth-app-code-exchange.service.js';
import { buildOauthAppConfig, OAUTH_APP_CONFIG } from './types/oauth-app/oauth-app-config.js';
import { OauthAppEnabledGuard } from './types/oauth-app/oauth-app-enabled.guard.js';
import { OauthAppFlowService } from './types/oauth-app/oauth-app-flow.service.js';
import { OauthAppRevocationService } from './types/oauth-app/oauth-app-revocation.service.js';
import { OauthAppController } from './types/oauth-app/oauth-app.controller.js';
import { OauthAppStrategy } from './types/oauth-app/oauth-app.strategy.js';
import { OauthStateService } from './types/oauth-app/oauth-state.service.js';
import { PatStrategy } from './types/pat/pat.strategy.js';

/**
 * The Integrations module — always-on (imported directly into `AppModule`):
 * labelled, encrypted GitHub credentials owned by one user each (see
 * `docs/agents/modules/integrations.md`). Owns tables `integrations`,
 * `integrations_credential_lockouts`, `integrations_oauth_states` and
 * `integrations_github_app_states`;
 * `integrations.user_id` carries the project's only physical cross-module FK (`ON DELETE CASCADE` to
 * `auth_users`), declared in its migration only. Exports
 * `IntegrationsGithubService`, the fixed `GET`-only GitHub repo
 * operations other modules use (imported through
 * `integrations-github.public.ts`; no credential ever leaves the module).
 * Its GitHub repo client, installation-token cache and unauthenticated
 * budget tracker stay internal.
 *
 * `KERGHAN_INTEGRATIONS_KEY` and the optional, decrypt-only
 * `KERGHAN_PREVIOUS_INTEGRATIONS_KEYS` are validated once, in the
 * `INTEGRATIONS_KEY` factory (`buildIntegrationsKeys`, which provides the
 * key set), so a missing or malformed key fails Nest's boot. The optional
 * OAuth App and GitHub App configs are validated once, in the
 * `OAUTH_APP_CONFIG` and `GITHUB_APP_CONFIG` factories. Integration-type
 * strategies are registered, in registry order, in
 * `INTEGRATION_TYPE_STRATEGIES`; provider strategies (today, `'github'`
 * only) are registered the same way in `PROVIDER_STRATEGIES` and resolved
 * through `ProviderRegistry` (issue #737).
 */
@Module({
  imports: [TypeOrmModule.forFeature([
    Integration,
    IntegrationCredentialLockout,
    IntegrationOauthState,
    IntegrationGithubAppState,
  ])],
  controllers: [OauthAppController, GithubAppController, IntegrationsController],
  providers: [
    integrationsKeyProvider,
    {
      provide: OAUTH_APP_CONFIG,
      inject: [ConfigService],
      useFactory: buildOauthAppConfig,
    },
    {
      provide: GITHUB_APP_CONFIG,
      inject: [ConfigService],
      useFactory: buildGithubAppConfig,
    },
    {
      provide: INTEGRATION_TYPE_STRATEGIES,
      inject: [PatStrategy, OauthAppStrategy, GithubAppStrategy],
      useFactory: (pat: PatStrategy, oauthApp: OauthAppStrategy, githubApp: GithubAppStrategy): IntegrationTypeStrategy[] =>
        [pat, oauthApp, githubApp],
    },
    {
      provide: PROVIDER_STRATEGIES,
      inject: [GithubStrategy],
      useFactory: (github: GithubStrategy): ProviderStrategy[] => [github],
    },
    { provide: Clock, useClass: SystemClock },
    IntegrationsEncryptionService,
    GithubClientService,
    GithubRepoClientService,
    GithubIssueClientService,
    GithubIssueListClientService,
    GithubDependencyClientService,
    GithubLabelClientService,
    GithubSubIssueClientService,
    GithubInstallationTokenCache,
    GithubUnauthenticatedBudget,
    IntegrationLifecycleService,
    GithubAppRepoCaller,
    GithubAuthenticatedRunner,
    IntegrationsGithubService,
    IntegrationsGithubIssueWriter,
    IntegrationTypeRegistry,
    GithubStrategy,
    ProviderRegistry,
    PatStrategy,
    OauthAppRevocationService,
    OauthAppCodeExchangeService,
    OauthAppStrategy,
    GithubAppClientService,
    GithubAppRevocationService,
    GithubAppUserVerificationService,
    GithubAppInstallationService,
    GithubAppStrategy,
    IntegrationCredentialAbuseGuardService,
    IntegrationTestCooldownService,
    IntegrationStoreService,
    IntegrationCredentialService,
    IntegrationConnectionTestService,
    IntegrationsService,
    OauthStateService,
    OauthAppEnabledGuard,
    OauthAppFlowService,
    GithubAppStateService,
    GithubAppStore,
    GithubAppSelectionService,
    GithubAppFlowService,
    GithubAppEnabledGuard,
  ],
  exports: [IntegrationsGithubService, IntegrationsGithubIssueWriter, ProviderRegistry],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class IntegrationsModule {}
