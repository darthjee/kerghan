/**
 * The object handed to `nodemailer.createTransport` — a local structural
 * subset of `SMTPTransport.Options` holding only the keys this module sets,
 * declared here so `mail.config.ts` need not deep-import nodemailer's own
 * type (awkward under NodeNext) and stays free of any nodemailer import.
 */
export interface TransportOptions {
  host: string;
  port: number;
  secure: boolean;
  requireTLS: boolean;
  auth?: { user: string; pass: string };
  connectionTimeout: number;
  greetingTimeout: number;
  socketTimeout: number;
}

/**
 * Validated primitive inputs to `buildTransportOptions`.
 */
export interface TransportOptionsInput {
  host: string;
  port: number;
  user: string;
  pass: string;
  useTls: boolean;
  timeoutMs: number;
}

/**
 * Maps validated primitives to the nodemailer transport-options shape.
 * @param {TransportOptionsInput} input - The validated host/port/credentials/timeout.
 * @returns {TransportOptions} Options for `nodemailer.createTransport`;
 *   `auth` is present only when both `user` and `pass` are non-empty. When
 *   `auth` is present, `requireTLS` is forced on for non-465 ports even if
 *   `useTls` is `false`, so credentials are never offered over a plaintext
 *   fallback.
 */
export function buildTransportOptions(input: TransportOptionsInput): TransportOptions {
  const { host, port, user, pass, useTls, timeoutMs } = input;
  const hasAuth = Boolean(user && pass);

  const options: TransportOptions = {
    host,
    port,
    secure: port === 465,
    requireTLS: (useTls || hasAuth) && port !== 465,
    connectionTimeout: timeoutMs,
    greetingTimeout: timeoutMs,
    socketTimeout: timeoutMs,
  };

  if (hasAuth) {
    options.auth = { user, pass };
  }

  return options;
}
