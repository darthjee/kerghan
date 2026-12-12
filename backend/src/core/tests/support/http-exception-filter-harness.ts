import { ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from '../../http-exception.filter.js';
import { LoggerService } from '../../logger.service.js';

export const ISO_TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

export interface FakeResponse {
  status: jest.Mock;
  json: jest.Mock;
  setHeader: jest.Mock;
}

export function fakeResponse(): FakeResponse {
  const response = { status: jest.fn(), json: jest.fn(), setHeader: jest.fn() };
  response.status.mockReturnValue(response);
  return response;
}

export function hostFor(response: FakeResponse): ArgumentsHost {
  return { switchToHttp: () => ({ getResponse: () => response }) } as unknown as ArgumentsHost;
}

export interface FilterHarness {
  logger: { error: jest.Mock; debug: jest.Mock };
  filter: HttpExceptionFilter;
  response: FakeResponse;
  catchAndGetBody: (exception: unknown) => Record<string, unknown>;
}

export function buildFilterHarness(): FilterHarness {
  const logger = { error: jest.fn(), debug: jest.fn() };
  const filter = new HttpExceptionFilter(logger as unknown as LoggerService);
  const response = fakeResponse();

  function catchAndGetBody(exception: unknown): Record<string, unknown> {
    filter.catch(exception, hostFor(response));
    return response.json.mock.calls[0][0] as Record<string, unknown>;
  }

  return { logger, filter, response, catchAndGetBody };
}
