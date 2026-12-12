import type { IntegrationsHarness } from './integrations-harness.js';
import { envelope, USER, useIntegrationsServiceHarness } from './integrations-service-spec.js';
import type { Integration } from '../../entities/integration.entity.js';
import type { EncryptedSecret, IntegrationsEncryptionService } from '../../integrations-encryption.service.js';
import { Secret } from '../../secret.js';

/** Getters for the state prepared before each test-connection spec. */
export interface TestConnectionHarness {
  /** The current harness. */
  harness: () => IntegrationsHarness;
  /** The uuid of the integration created for `USER`. */
  uuid: () => string;
}

/**
 * Registers the shared service harness hooks, plus a `beforeEach` that creates a
 * never tested PAT integration for `USER` and resets the fake GitHub.
 *
 * @returns {TestConnectionHarness} Getters for the harness and the created uuid.
 */
export function useTestConnectionHarness(): TestConnectionHarness {
  const harness = useIntegrationsServiceHarness();
  let uuid: string;

  beforeEach(async () => {
    uuid = (await harness().service.create(USER, envelope())).id;
    harness().repo.rows[0].lastTestedAt = null;
    harness().github.reset();
  });

  return { harness, uuid: () => uuid };
}

/**
 * Encrypts a payload, bound to the row, and writes it onto the row.
 *
 * @param {Integration} row - The stored row to overwrite.
 * @param {IntegrationsEncryptionService} encryption - The service whose current key encrypts the payload.
 * @param {unknown} payload - The plaintext secret payload.
 * @returns {EncryptedSecret} What was written, so callers can read its key id.
 */
export function storeEncrypted(
  row: Integration,
  encryption: IntegrationsEncryptionService,
  payload: unknown,
): EncryptedSecret {
  const encrypted = encryption.encrypt(new Secret(payload), { uuid: row.uuid, type: row.type });

  Object.assign(row, {
    secretKeyId: encrypted.keyId,
    secretIv: encrypted.iv,
    secretAuthTag: encrypted.authTag,
    secretCiphertext: encrypted.ciphertext,
  });

  return encrypted;
}
