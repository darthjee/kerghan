import { DEFAULT_USER_PASSWORD } from './default-user-service-harness.js';
import { DefaultUserConfig } from '../../default-user.config.js';

export type Values = Record<string, string | undefined>;

export const VALID: Values = {
  KERGHAN_DEFAULT_USER_ENABLED: 'true',
  KERGHAN_DEFAULT_USER_USERNAME: 'admin',
  KERGHAN_DEFAULT_USER_EMAIL: 'admin@kerghan.local',
  KERGHAN_DEFAULT_USER_PASSWORD: DEFAULT_USER_PASSWORD,
};

export function fakeConfigService(values: Values) {
  return { get: jest.fn((key: string) => values[key]) } as never;
}

export function build(values: Values): DefaultUserConfig {
  return DefaultUserConfig.fromConfigService(fakeConfigService(values));
}

export function errorOf(values: Values): Error {
  try {
    build(values);
  } catch (error) {
    return error as Error;
  }
  throw new Error('expected DefaultUserConfig to throw');
}

export function allowlist(allowedIps: string | undefined): DefaultUserConfig {
  return build({ ...VALID, KERGHAN_DEFAULT_USER_ALLOWED_IPS: allowedIps });
}
