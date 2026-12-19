import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { LoggingModule } from '../../core/logging.module.js';
import { buildTypeOrmOptions } from '../../database/typeorm-options.js';
import { AdminPromotionService } from '../admin-promotion.service.js';
import { DefaultUserConfig } from '../default-user.config.js';
import { User } from '../entities/user.entity.js';

/**
 * The minimal module behind the `auth:make-admin` command. It never imports
 * `AuthModule`, `WorkersModule` or `IssuesModule`: their boot hooks start the
 * worker engine, enqueue pending issue syncs (GitHub writes) and synchronize
 * the default user, next to the live server. Only the configuration, logging,
 * the database connection (fail fast: no retries, the same options as
 * `AppModule`) and the `User` repository are wired.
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
    TypeOrmModule.forFeature([User]),
  ],
  providers: [
    AdminPromotionService,
    {
      provide: DefaultUserConfig,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): DefaultUserConfig =>
        DefaultUserConfig.fromConfigService(configService),
    },
  ],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class MakeAdminModule {}
