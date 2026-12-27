import type { MailConfig } from '../../mail.config.js';
import { MailService } from '../../mail.service.js';
import type { SendEmailResult } from '../../mail.service.js';

export const enabledConfig: MailConfig = Object.freeze({
  enabled: true,
  from: 'no-reply@kerghan.local',
  transport: Object.freeze({
    host: 'smtp.example.com',
    port: 587,
    secure: false,
    requireTLS: true,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 10000,
  }),
  pidgey: null,
  method: 'native',
});

export const disabledConfig: MailConfig = Object.freeze({
  enabled: false,
  from: '',
  transport: null,
  pidgey: null,
  method: 'native',
});

export const validParams = {
  to: 'user@example.com',
  subject: 'Subject line',
  body: 'PLAIN_BODY_SECRET',
  html: '<p>HTML_BODY_SECRET</p>',
};

export const templates = Object.freeze({
  welcome: Object.freeze({
    subject: 'Hi {{name}}',
    text: 'Body {{name}} PLAIN_BODY_SECRET',
    html: '<p>{{name}} HTML_BODY_SECRET</p>',
  }),
});

export const templateParams = {
  to: 'user@example.com',
  template: 'welcome',
  variables: { name: 'Sam' },
};

export type EntryPoint = {
  name: string;
  call: (service: MailService, overrides?: Record<string, unknown>) => Promise<SendEmailResult>;
  sentSubject: string;
  skipLogAttr: Record<string, string>;
};

export const entryPoints: EntryPoint[] = [
  {
    name: 'sendEmail',
    call: (service, overrides = {}) => service.sendEmail({ ...validParams, ...overrides }),
    sentSubject: 'Subject line',
    skipLogAttr: { subject: 'Subject line' },
  },
  {
    name: 'sendEmailTemplate',
    call: (service, overrides = {}) => service.sendEmailTemplate({ ...templateParams, ...overrides }),
    sentSubject: 'Hi Sam',
    skipLogAttr: { template: 'welcome' },
  },
];

type MailServiceMocks = {
  deliver: jest.Mock;
  methods: { native: { deliver: jest.Mock } };
  logger: { debug: jest.Mock; info: jest.Mock; warn: jest.Mock; error: jest.Mock };
};

/**
 * Builds the mocks and the service factory shared by the `MailService` specs.
 * Must be called inside a `describe`: it registers a `beforeEach` that
 * recreates the mocks and an `afterEach` that restores them.
 * @returns {object} accessors for the current `deliver`, `methods` and
 * `logger` mocks, plus `makeService`.
 */
export function useMailServiceHarness() {
  let mocks: MailServiceMocks;

  beforeEach(() => {
    const deliver = jest.fn();

    mocks = {
      deliver,
      methods: { native: { deliver } },
      logger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
    };
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  return {
    get deliver() {
      return mocks.deliver;
    },
    get methods() {
      return mocks.methods;
    },
    get logger() {
      return mocks.logger;
    },
    makeService(
      config: MailConfig,
      methodsArg: unknown = mocks.methods,
      templatesArg: unknown = templates,
    ): MailService {
      return new MailService(config, methodsArg as never, templatesArg as never, mocks.logger as never);
    },
  };
}
