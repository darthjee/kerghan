import { PidgeyClient, PidgeyError } from 'pidgey-client';
import type { MailConfig, PidgeyOptions } from './mail.config.js';
import { NativeEmailMethod, type EmailMethod, type MailTransporter } from './mail.method.js';
import { PidgeyEmailMethod, type PidgeySender } from './pidgey-email.method.js';
import type { LoggerService } from '../core/logger.service.js';

/**
 * Builds the `EmailMethod` registry: a single entry, keyed by the configured
 * method, so a per-call override naming any other method fails. When email is
 * disabled the entry holds no client or transport, and is never invoked since
 * `MailService` short-circuits first.
 * @param {MailConfig} config - The frozen config from `buildMailConfig`.
 * @param {MailTransporter | null} transport - The boot-time SMTP transporter,
 *   or `null` when disabled or not using the `native` method.
 * @param {string} version - The application version, sent to Pidgey.
 * @returns {Record<string, EmailMethod>} The single-entry registry.
 * @throws {Error} When the Pidgey URL or token is rejected by the client.
 */
export function createMailMethods(
  config: MailConfig,
  transport: MailTransporter | null,
  version: string,
): Record<string, EmailMethod> {
  if (config.method === 'pidgey') {
    return { pidgey: new PidgeyEmailMethod(createPidgeyClient(config.pidgey, version)) };
  }

  return { native: new NativeEmailMethod(transport as MailTransporter) };
}

/**
 * Emits the one boot line about the outbound-email state, carrying the method
 * and the host only — never the whole config, which holds the secrets.
 * @param {MailConfig} config - The frozen config from `buildMailConfig`.
 * @param {LoggerService} logger - The injected Core logger.
 * @returns {void}
 */
export function logMailState(config: MailConfig, logger: LoggerService): void {
  if (!config.enabled) {
    logger.info('outbound email disabled', { context: 'MailModule' });
    return;
  }

  logger.info('outbound email enabled', {
    context: 'MailModule',
    method: config.method,
    host: config.pidgey ? new URL(config.pidgey.url).host : config.transport?.host,
  });
}

/**
 * Builds the Pidgey client, which also validates the URL and the token.
 * @param {PidgeyOptions | null} options - The Pidgey settings, `null` when
 *   email is disabled.
 * @param {string} version - The application version.
 * @returns {PidgeySender} The client, or an unused placeholder when disabled.
 * @throws {Error} Naming the `KERGHAN_EMAIL_PIDGEY_*` settings, when the
 *   client rejects them.
 */
function createPidgeyClient(options: PidgeyOptions | null, version: string): PidgeySender {
  if (!options) {
    return null as unknown as PidgeySender;
  }

  try {
    return new PidgeyClient({
      token: options.token,
      baseUrl: options.url,
      timeoutMs: options.timeoutMs,
      application: `kerghan/${version}`,
    });
  } catch (err) {
    if (err instanceof PidgeyError && err.code === 'CLIENT_CONFIGURATION') {
      throw new Error(
        `mail: invalid KERGHAN_EMAIL_PIDGEY_URL / KERGHAN_EMAIL_PIDGEY_TOKEN: ${err.message}`,
      );
    }

    throw err;
  }
}
