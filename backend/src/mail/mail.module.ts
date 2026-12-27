import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import nodemailer from 'nodemailer';
import { buildMailConfig, type MailConfig } from './mail.config.js';
import type { EmailMethod, MailTransporter } from './mail.method.js';
import { createMailMethods, logMailState } from './mail.methods.js';
import { MailService } from './mail.service.js';
import { MAIL_CONFIG, MAIL_METHODS, MAIL_TEMPLATES, MAIL_TRANSPORT } from './mail.tokens.js';
import { buildTemplateRegistry, type TemplateRegistry } from './template-registry.js';
import { LoggerService } from '../core/logger.service.js';

export { MAIL_CONFIG, MAIL_METHODS, MAIL_TEMPLATES, MAIL_TRANSPORT } from './mail.tokens.js';

const MODULE_DIR = dirname(fileURLToPath(import.meta.url));
const TEMPLATES_DIR = join(MODULE_DIR, 'templates');
// Two levels up from both `src/mail` and `dist/mail`.
const PACKAGE_JSON_PATH = join(MODULE_DIR, '..', '..', 'package.json');

/**
 * Builds the boot-time SMTP transporter from the resolved config. Returns
 * `null` when the config carries no transport (email disabled, or another
 * method).
 * @param {MailConfig} config - The frozen config from `buildMailConfig`.
 * @returns {MailTransporter | null} The transporter, or `null`.
 */
function createMailTransport(config: MailConfig): MailTransporter | null {
  return config.transport ? nodemailer.createTransport(config.transport) : null;
}

/**
 * Reads the backend version from `package.json`, which is outside `rootDir`
 * and so cannot be imported.
 * @returns {string} The `version` field.
 */
function readVersion(): string {
  return (JSON.parse(readFileSync(PACKAGE_JSON_PATH, 'utf8')) as { version: string }).version;
}

/**
 * Always-on outbound-email module (imported directly into `AppModule`, not
 * lazy-loaded). Resolves `KERGHAN_EMAIL_*` once into a frozen `MailConfig`,
 * builds the configured method (nodemailer transporter or Pidgey client) from
 * it, and exports `MailService` for other modules' direct-DI use. This is the
 * only file that imports `nodemailer`'s runtime.
 */
@Module({
  providers: [
    {
      provide: MAIL_CONFIG,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): MailConfig => buildMailConfig(configService),
    },
    {
      provide: MAIL_TRANSPORT,
      inject: [MAIL_CONFIG],
      useFactory: (config: MailConfig): MailTransporter | null => createMailTransport(config),
    },
    {
      provide: MAIL_METHODS,
      inject: [MAIL_CONFIG, MAIL_TRANSPORT, LoggerService],
      useFactory: (
        config: MailConfig,
        transport: MailTransporter | null,
        logger: LoggerService,
      ): Record<string, EmailMethod> => {
        const methods = createMailMethods(config, transport, readVersion());

        logMailState(config, logger);
        return methods;
      },
    },
    {
      provide: MAIL_TEMPLATES,
      useFactory: (): TemplateRegistry => buildTemplateRegistry(TEMPLATES_DIR),
    },
    MailService,
  ],
  exports: [MailService],
})
// NestJS module classes are intentionally empty; all behavior lives in @Module().
// eslint-disable-next-line @typescript-eslint/no-extraneous-class
export class MailModule {}
