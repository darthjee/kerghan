import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { buildTypeOrmOptions } from '../../database/typeorm-options.js';
import { LoggingModule } from '../logging.module.js';

/**
 * The wiring every operator command (CLI) module shares: the global
 * configuration, logging, and the database connection (fail fast: no retries,
 * the same options as `AppModule`). The three register globally, so a module
 * that imports this one needs nothing re-exported.
 *
 * It must never import a feature module (`AuthModule`, `IssuesModule`,
 * `WorkersModule`, ...): their boot hooks would run next to the live server.
 * A command module imports this one, adds `TypeOrmModule.forFeature(...)` for
 * the entities it needs, and provides only the services it uses.
 */
@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    LoggingModule,
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        ...buildTypeOrmOptions(configService),
        retryAttempts: 0,
      }),
    }),
  ],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class CliBaseModule {}
