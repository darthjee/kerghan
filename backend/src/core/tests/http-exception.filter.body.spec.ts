import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { ErrorCodes } from '../error-codes.js';
import { LockedException } from '../locked.exception.js';
import { buildFilterHarness, FilterHarness, ISO_TIMESTAMP } from './support/http-exception-filter-harness.js';

describe('HttpExceptionFilter', () => {
  let response: FilterHarness['response'];
  let catchAndGetBody: FilterHarness['catchAndGetBody'];

  beforeEach(() => {
    ({ response, catchAndGetBody } = buildFilterHarness());
  });

  describe('with a plain string HttpException', () => {
    it('uses the string as message and the category code', () => {
      const body = catchAndGetBody(new HttpException('Something broke', 400));

      expect(response.status).toHaveBeenCalledWith(400);
      expect(body).toEqual({
        error: { code: ErrorCodes.BAD_REQUEST, message: 'Something broke' },
        statusCode: 400,
        timestamp: expect.stringMatching(ISO_TIMESTAMP),
      });
    });
  });

  describe('with a built-in exception given a string message', () => {
    it('uses its message and the category code', () => {
      const body = catchAndGetBody(new UnauthorizedException('Invalid username or password'));

      expect(response.status).toHaveBeenCalledWith(401);
      expect(body.error).toEqual({ code: ErrorCodes.UNAUTHORIZED, message: 'Invalid username or password' });
      expect(body.statusCode).toBe(401);
    });
  });

  describe('with an object response carrying a specific code', () => {
    it('uses the specific code', () => {
      const body = catchAndGetBody(
        new ConflictException({ code: ErrorCodes.USERNAME_TAKEN, message: 'username is not available' }),
      );

      expect(response.status).toHaveBeenCalledWith(409);
      expect(body.error).toEqual({ code: ErrorCodes.USERNAME_TAKEN, message: 'username is not available' });
    });
  });

  describe('with an object response without a string message', () => {
    it('falls back to the exception message', () => {
      const body = catchAndGetBody(new HttpException({ other: 'x' }, 400));

      expect(body.error).toEqual({ code: ErrorCodes.BAD_REQUEST, message: 'Http Exception' });
    });
  });

  describe('with a ValidationPipe-shaped array message', () => {
    it('joins the messages and exposes them as details', () => {
      const messages = ['username must be a string', 'password should not be empty'];
      const body = catchAndGetBody(new BadRequestException(messages));

      expect(response.status).toHaveBeenCalledWith(400);
      expect(body.error).toEqual({
        code: ErrorCodes.VALIDATION_FAILED,
        message: 'username must be a string; password should not be empty',
        details: messages,
      });
    });
  });

  describe('category codes', () => {
    it.each([
      [new BadRequestException('x'), 400, ErrorCodes.BAD_REQUEST],
      [new UnauthorizedException('x'), 401, ErrorCodes.UNAUTHORIZED],
      [new ForbiddenException('x'), 403, ErrorCodes.FORBIDDEN],
      [new NotFoundException('x'), 404, ErrorCodes.NOT_FOUND],
      [new ConflictException('x'), 409, ErrorCodes.CONFLICT],
      [new HttpException('x', 422), 422, ErrorCodes.UNPROCESSABLE_ENTITY],
      [new HttpException('x', 423), 423, ErrorCodes.LOCKED],
      [new HttpException('x', 429), 429, ErrorCodes.TOO_MANY_REQUESTS],
      [new HttpException('x', 500), 500, ErrorCodes.INTERNAL_ERROR],
      [new HttpException('x', 502), 502, ErrorCodes.BAD_GATEWAY],
      [new HttpException('x', 503), 503, ErrorCodes.SERVICE_UNAVAILABLE],
    ])('maps %p to status %i and code %s', (exception, status, code) => {
      const body = catchAndGetBody(exception);

      expect(response.status).toHaveBeenCalledWith(status);
      expect(body.error).toEqual({ code, message: 'x' });
      expect(body.statusCode).toBe(status);
    });

    it('maps an unknown status to HTTP_<status>', () => {
      const body = catchAndGetBody(new HttpException('teapot', 418));

      expect(response.status).toHaveBeenCalledWith(418);
      expect(body.error).toEqual({ code: 'HTTP_418', message: 'teapot' });
    });
  });

  describe('with a LockedException', () => {
    it('uses the LOCKED category code when no specific code is given', () => {
      const body = catchAndGetBody(new LockedException('locked out'));

      expect(response.status).toHaveBeenCalledWith(423);
      expect(body.error).toEqual({ code: ErrorCodes.LOCKED, message: 'locked out' });
    });

    it('uses the specific code when one is given', () => {
      const body = catchAndGetBody(new LockedException('locked out', ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED));

      expect(response.status).toHaveBeenCalledWith(423);
      expect(body.error).toEqual({ code: ErrorCodes.INTEGRATION_CREDENTIAL_LOCKED, message: 'locked out' });
    });
  });

  describe('with an error.meta', () => {
    it('copies a plain-object meta from the throw site', () => {
      const body = catchAndGetBody(
        new ConflictException({ code: ErrorCodes.PROJECT_HAS_LINKS, message: 'x', meta: { linkCount: 2 } }),
      );

      expect(body.error).toEqual({ code: ErrorCodes.PROJECT_HAS_LINKS, message: 'x', meta: { linkCount: 2 } });
    });

    it('omits meta when the throw site sets none', () => {
      const body = catchAndGetBody(new ConflictException({ code: ErrorCodes.PROJECT_NAME_TAKEN, message: 'x' }));

      expect(body.error).not.toHaveProperty('meta');
    });

    it.each([
      ['a string', 'oops'],
      ['null', null],
      ['an array', [1]],
    ])('ignores %s as meta', (_label, meta) => {
      const body = catchAndGetBody(new ConflictException({ message: 'x', meta }));

      expect(body.error).not.toHaveProperty('meta');
    });

    it('never copies meta on the ValidationPipe array path', () => {
      const body = catchAndGetBody(new BadRequestException({ message: ['a must be a string'], meta: { x: 1 } }));

      expect(body.error).not.toHaveProperty('meta');
    });
  });
});
