import { ConfigService } from '@nestjs/config';

/**
 * Builds the TypeORM MySQL connection options from `KERGHAN_MYSQL_*`. Shared
 * by `AppModule` and the standalone CLIs' minimal modules, so the connection
 * settings are never copied.
 * @param {ConfigService} configService - Supplies the `KERGHAN_MYSQL_*` values.
 * @returns {object} The options for `TypeOrmModule.forRootAsync`'s `useFactory`.
 */
export function buildTypeOrmOptions(configService: ConfigService) {
  return {
    type: 'mysql' as const,
    host: configService.get<string>('KERGHAN_MYSQL_HOST'),
    port: configService.get<number>('KERGHAN_MYSQL_PORT', 3306),
    username: configService.get<string>('KERGHAN_MYSQL_USER'),
    password: configService.get<string>('KERGHAN_MYSQL_PASSWORD'),
    database: configService.get<string>('KERGHAN_MYSQL_NAME'),
    autoLoadEntities: true,
    synchronize: false,
    poolSize: 5,
  };
}
