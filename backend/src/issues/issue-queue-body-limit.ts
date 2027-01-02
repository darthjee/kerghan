import type { INestApplication } from '@nestjs/common';
import express, { type NextFunction, type Request, type Response } from 'express';

/** The one route with a larger body: the reorder of up to 5,000 uuids (about 200 KB). */
export const QUEUE_REORDER_PATH = '/queues/:queueId/entries/reorder.json';

/** The JSON limit of `QUEUE_REORDER_PATH`; every other route keeps Express's 100 KB default. */
export const QUEUE_REORDER_BODY_LIMIT = '256kb';

/**
 * Gives the reorder route alone its JSON limit (`docs/agents/specs/issue-queues/api.md#writes`).
 * Call it before `app.init()` or `app.listen()`, so that it runs ahead of Nest's global parser.
 * The parser is wrapped in a differently named function on purpose: Nest skips registering its
 * global JSON parser when the router already holds a layer named `jsonParser`.
 * @param {INestApplication} app - The application, not yet initialized.
 * @returns {void}
 */
export function applyQueueBodyLimit(app: INestApplication): void {
  const parse = express.json({ limit: QUEUE_REORDER_BODY_LIMIT });

  app.use(QUEUE_REORDER_PATH, function queueReorderBody(request: Request, response: Response, next: NextFunction): void {
    parse(request, response, next);
  });
}
