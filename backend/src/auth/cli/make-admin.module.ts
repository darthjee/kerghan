import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CliBaseModule } from '../../core/cli/cli-base.module.js';
import { AdminPromotionService } from '../admin-promotion.service.js';
import { DefaultUserConfig } from '../default-user.config.js';
import { User } from '../entities/user.entity.js';

/**
 * The minimal module behind the `auth:make-admin` command. It never imports
 * `AuthModule`, `WorkersModule` or `IssuesModule`: their boot hooks start the
 * worker engine, enqueue pending issue syncs (GitHub writes) and synchronize
 * the default user, next to the live server. Only the shared CLI base
 * (`CliBaseModule`: configuration, logging and the fail-fast database
 * connection) and the `User` repository are wired.
 */
@Module({
  imports: [CliBaseModule, TypeOrmModule.forFeature([User])],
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
