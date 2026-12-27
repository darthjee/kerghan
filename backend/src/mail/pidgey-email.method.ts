import type { PidgeyClient } from 'pidgey-client';
import type { EmailMethod, EmailMethodMessage, EmailMethodResult } from './mail.method.js';

// Bound of the whole `send` call (all attempts). The proxy allows 55s on the
// admin recovery-email route, so this must stay below it.
const SEND_TIMEOUT_MS = 45000;

/**
 * The slice of `PidgeyClient` the `pidgey` method uses.
 */
export type PidgeySender = Pick<PidgeyClient, 'send'>;

/**
 * {@link EmailMethod} delivering through a Pidgey. Pidgey decides the `From:`
 * address, so the message's `from` is ignored, and it returns no message id.
 * Retries and the idempotency key are the library's defaults.
 */
export class PidgeyEmailMethod implements EmailMethod {
  private readonly client: PidgeySender;

  /**
   * @param {PidgeySender} client - The boot-time Pidgey client. Never invoked
   *   when email is disabled.
   */
  constructor(client: PidgeySender) {
    this.client = client;
  }

  /**
   * @param {EmailMethodMessage} message - The resolved to/subject/bodies.
   * @returns {Promise<EmailMethodResult>} An empty result (no message id).
   * @throws {Error} The client's `PidgeyError`, untouched.
   */
  async deliver(message: EmailMethodMessage): Promise<EmailMethodResult> {
    await this.client.send(
      {
        to: message.to,
        subject: message.subject,
        text: message.text,
        html: message.html,
      },
      { signal: AbortSignal.timeout(SEND_TIMEOUT_MS) },
    );

    return {};
  }
}
