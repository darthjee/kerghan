import { ConfigService } from '@nestjs/config';
import { MAIL_METHOD_NAMES } from './mail.tokens.js';
import { buildTransportOptions, type TransportOptions } from './transport-options.js';

// Default SMTP submission port, used when `KERGHAN_EMAIL_PORT` is unset/blank.
const DEFAULT_EMAIL_PORT = 587;
// Default per-phase SMTP timeout (ms), used when `KERGHAN_EMAIL_TIMEOUT_MS` is unset/blank.
const DEFAULT_EMAIL_TIMEOUT_MS = 10000;
// Default per-attempt Pidgey timeout (ms), used when `KERGHAN_EMAIL_TIMEOUT_MS` is unset/blank.
const DEFAULT_PIDGEY_TIMEOUT_MS = 30000;
// Default `EmailMethod` name, used when `KERGHAN_EMAIL_METHOD` is unset/blank.
const DEFAULT_EMAIL_METHOD: string = MAIL_METHOD_NAMES[0];

/**
 * Settings of the `pidgey` method, handed to the `pidgey-client` constructor.
 */
export interface PidgeyOptions {
  url: string;
  token: string;
  timeoutMs: number;
}

/**
 * Frozen, plain-data outbound-email configuration resolved once at boot
 * from the `KERGHAN_EMAIL_*` env vars. When disabled, `transport` and
 * `pidgey` are `null` and `from` is `''`. With the `native` method `pidgey`
 * is `null`; with `pidgey`, `transport` is `null` and `from` is `''`.
 * `method` is always resolved+validated, regardless of `enabled`.
 */
export interface MailConfig {
  enabled: boolean;
  from: string;
  transport: TransportOptions | null;
  pidgey: PidgeyOptions | null;
  method: string;
}

/**
 * Builds the frozen {@link MailConfig} from `KERGHAN_EMAIL_*`. Called once
 * by `mail.module.ts`'s `useFactory` so there are no hidden env reads
 * inside `MailService`. Pure apart from the `ConfigService` reads, so it is
 * unit-testable without booting the app.
 * @param {ConfigService} configService - Supplies the `KERGHAN_EMAIL_*` values.
 * @returns {MailConfig} The frozen config: a disabled placeholder when
 *   `KERGHAN_EMAILS_ENABLED` is not exactly `'true'`, otherwise an enabled
 *   config carrying the settings of the resolved method only (SMTP transport
 *   options, or the Pidgey settings). `method` is resolved and validated on
 *   both paths.
 * @throws {Error} When `KERGHAN_EMAIL_METHOD` is set to a value outside
 *   {@link MAIL_METHOD_NAMES}, or — when email is enabled — any other
 *   required var is missing or set to an invalid value.
 */
export function buildMailConfig(configService: ConfigService): MailConfig {
  const enabled = configService.get<string>('KERGHAN_EMAILS_ENABLED') === 'true';
  const method = resolveMethod(configService);

  if (!enabled) {
    throwIfInvalid(false, collectMethodInvalid(method));
    return Object.freeze({ enabled: false, from: '', transport: null, pidgey: null, method });
  }

  return method === 'pidgey'
    ? buildPidgeyConfig(configService)
    : buildNativeConfig(configService, method);
}

/**
 * Builds the enabled config of the `native` (SMTP) method. Also the path of
 * an unknown method, which fails here together with any missing SMTP var.
 * @param {ConfigService} configService - Supplies the `KERGHAN_EMAIL_*` values.
 * @param {string} method - The resolved method name.
 * @returns {MailConfig} The frozen enabled config, carrying `transport`.
 * @throws {Error} Naming every missing/invalid var.
 */
function buildNativeConfig(configService: ConfigService, method: string): MailConfig {
  const host = readTrimmed(configService, 'KERGHAN_EMAIL_HOST');
  const from = readTrimmed(configService, 'KERGHAN_EMAIL_FROM');
  const portRaw = readTrimmed(configService, 'KERGHAN_EMAIL_PORT');
  const timeoutRaw = readTrimmed(configService, 'KERGHAN_EMAIL_TIMEOUT_MS');
  const port = parseOptionalNumber(portRaw, DEFAULT_EMAIL_PORT);
  const timeoutMs = parseOptionalNumber(timeoutRaw, DEFAULT_EMAIL_TIMEOUT_MS);

  const invalid = collectInvalid({ host, from, portRaw, port, timeoutRaw, timeoutMs, method });

  throwIfInvalid(true, invalid);

  const user = readTrimmed(configService, 'KERGHAN_EMAIL_USER');
  const pass = readTrimmed(configService, 'KERGHAN_EMAIL_PASSWORD');
  const useTls = (configService.get<string>('KERGHAN_EMAIL_USE_TLS') ?? 'true') !== 'false';

  return Object.freeze({
    enabled: true,
    from,
    transport: buildTransportOptions({ host, port, user, pass, useTls, timeoutMs }),
    pidgey: null,
    method,
  });
}

/**
 * Builds the enabled config of the `pidgey` method. No SMTP var is read. The
 * URL rules belong to `pidgey-client`, which checks them when built.
 * @param {ConfigService} configService - Supplies the `KERGHAN_EMAIL_*` values.
 * @returns {MailConfig} The frozen enabled config, carrying `pidgey`.
 * @throws {Error} Naming every missing/invalid var.
 */
function buildPidgeyConfig(configService: ConfigService): MailConfig {
  const url = readTrimmed(configService, 'KERGHAN_EMAIL_PIDGEY_URL');
  const token = readTrimmed(configService, 'KERGHAN_EMAIL_PIDGEY_TOKEN');
  const timeoutRaw = readTrimmed(configService, 'KERGHAN_EMAIL_TIMEOUT_MS');
  const timeoutMs = parseOptionalNumber(timeoutRaw, DEFAULT_PIDGEY_TIMEOUT_MS);
  const checks: [string, boolean][] = [
    ['KERGHAN_EMAIL_PIDGEY_URL', url !== ''],
    ['KERGHAN_EMAIL_PIDGEY_TOKEN', token !== ''],
    ['KERGHAN_EMAIL_TIMEOUT_MS', Number.isInteger(timeoutMs) && timeoutMs > 0],
  ];

  throwIfInvalid(true, checks.filter(([, valid]) => !valid).map(([name]) => name));

  return Object.freeze({
    enabled: true,
    from: '',
    transport: null,
    pidgey: Object.freeze({ url, token, timeoutMs }),
    method: 'pidgey',
  });
}

/**
 * Reads a string env var and trims it.
 * @param {ConfigService} configService - Source of the raw value.
 * @param {string} name - The env var name.
 * @returns {string} The trimmed value, or `''` when unset.
 */
function readTrimmed(configService: ConfigService, name: string): string {
  return (configService.get<string>(name) ?? '').trim();
}

/**
 * Resolves `KERGHAN_EMAIL_METHOD`, defaulting to {@link DEFAULT_EMAIL_METHOD}
 * when unset/blank. Read on both the enabled and disabled paths.
 * @param {ConfigService} configService - Source of the raw value.
 * @returns {string} The trimmed method name, or the default when unset.
 */
function resolveMethod(configService: ConfigService): string {
  const raw = readTrimmed(configService, 'KERGHAN_EMAIL_METHOD');

  return raw === '' ? DEFAULT_EMAIL_METHOD : raw;
}

/**
 * @param {string} method - The resolved method name.
 * @returns {boolean} `true` when `method` is one of {@link MAIL_METHOD_NAMES}.
 */
function isKnownMethod(method: string): boolean {
  return (MAIL_METHOD_NAMES as readonly string[]).includes(method);
}

/**
 * @param {string} method - The resolved method name.
 * @returns {string[]} `['KERGHAN_EMAIL_METHOD']` when `method` is unknown,
 *   empty otherwise.
 */
function collectMethodInvalid(method: string): string[] {
  return isKnownMethod(method) ? [] : ['KERGHAN_EMAIL_METHOD'];
}

/**
 * Throws the shared "missing/invalid" error when `invalid` is non-empty.
 * Reuses the same message shape on both the enabled and disabled paths,
 * varying only the phrase naming why validation ran.
 * @param {boolean} enabled - Whether `KERGHAN_EMAILS_ENABLED` resolved to `true`.
 * @param {string[]} invalid - The offending env var names, if any.
 * @returns {void} Returns normally when `invalid` is empty.
 * @throws {Error} Naming every entry in `invalid`, when non-empty.
 */
function throwIfInvalid(enabled: boolean, invalid: string[]): void {
  if (invalid.length === 0) {
    return;
  }

  const prefix = enabled
    ? 'mail: KERGHAN_EMAILS_ENABLED is true but the following are missing/invalid: '
    : 'mail: the following are missing/invalid: ';

  throw new Error(`${prefix}${invalid.join(', ')}`);
}

/**
 * Parses an optional numeric env var.
 * @param {string} raw - The already-trimmed raw value (`''` when unset).
 * @param {number} fallback - Returned when `raw` is `''`.
 * @returns {number} The fallback when unset, `Number(raw)` otherwise (may
 *   be `NaN`, which the caller flags as invalid).
 */
function parseOptionalNumber(raw: string, fallback: number): number {
  if (raw === '') {
    return fallback;
  }

  return Number(raw);
}

/**
 * Collects the names of every required var that is missing and every
 * optional numeric var that was set but did not parse to a positive
 * finite number.
 * @param {object} input - The resolved candidate values.
 * @param {string} input.host - Resolved `KERGHAN_EMAIL_HOST`.
 * @param {string} input.from - Resolved `KERGHAN_EMAIL_FROM`.
 * @param {string} input.portRaw - Raw trimmed `KERGHAN_EMAIL_PORT`.
 * @param {number} input.port - Parsed port.
 * @param {string} input.timeoutRaw - Raw trimmed `KERGHAN_EMAIL_TIMEOUT_MS`.
 * @param {number} input.timeoutMs - Parsed timeout.
 * @param {string} input.method - Resolved `KERGHAN_EMAIL_METHOD`.
 * @returns {string[]} The offending env var names, empty when all valid.
 */
function collectInvalid(input: {
  host: string;
  from: string;
  portRaw: string;
  port: number;
  timeoutRaw: string;
  timeoutMs: number;
  method: string;
}): string[] {
  const invalid: string[] = [];

  if (!input.host) {
    invalid.push('KERGHAN_EMAIL_HOST');
  }

  if (!input.from) {
    invalid.push('KERGHAN_EMAIL_FROM');
  }

  if (input.portRaw !== '' && !isPositiveFinite(input.port)) {
    invalid.push('KERGHAN_EMAIL_PORT');
  }

  if (input.timeoutRaw !== '' && !isPositiveFinite(input.timeoutMs)) {
    invalid.push('KERGHAN_EMAIL_TIMEOUT_MS');
  }

  invalid.push(...collectMethodInvalid(input.method));

  return invalid;
}

/**
 * @param {number} value - The number to test.
 * @returns {boolean} `true` when `value` is finite and greater than zero.
 */
function isPositiveFinite(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}
