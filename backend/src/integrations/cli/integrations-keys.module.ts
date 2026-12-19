import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CliBaseModule } from '../../core/cli/cli-base.module.js';
import { Integration } from '../entities/integration.entity.js';
import { IntegrationStoreService } from '../integration-store.service.js';
import { IntegrationsEncryptionService } from '../integrations-encryption.service.js';
import { IntegrationsKeyRotationService } from '../integrations-key-rotation.service.js';
import { integrationsKeyProvider } from '../integrations-key.js';

/**
 * The minimal module behind the `integrations-keys` command. It never imports
 * `IntegrationsModule`, `AuthModule`, `IssuesModule` or `WorkersModule`: their
 * boot hooks start the worker engine, enqueue pending issue syncs (GitHub
 * writes) and synchronize the default user, next to the live server. Only the
 * shared CLI base (`CliBaseModule`: configuration, logging and the fail-fast
 * database connection), the `Integration` repository and the key rotation
 * services are wired. The key set comes from the same provider definition the
 * server uses (`integrationsKeyProvider`), so a missing or malformed
 * `KERGHAN_INTEGRATIONS_KEY` / `KERGHAN_PREVIOUS_INTEGRATIONS_KEYS` fails the
 * boot before any query.
 */
@Module({
  imports: [CliBaseModule, TypeOrmModule.forFeature([Integration])],
  providers: [
    integrationsKeyProvider,
    IntegrationsEncryptionService,
    IntegrationStoreService,
    IntegrationsKeyRotationService,
  ],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class IntegrationsKeysModule {}
