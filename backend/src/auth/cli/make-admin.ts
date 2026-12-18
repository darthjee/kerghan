import 'reflect-metadata';
import { Console } from 'node:console';
import { NestFactory } from '@nestjs/core';
import { MakeAdminModule } from './make-admin.module.js';
import { AdminPromotionService } from '../admin-promotion.service.js';
import {
  failureReport,
  MakeAdminReport,
  parseMakeAdminArgs,
  reportPromotion,
  usageReport,
} from '../make-admin-report.js';

// Route all console logging to stderr, so stdout carries only the result line.
globalThis.console = new Console({ stdout: process.stderr, stderr: process.stderr });

/**
 * Runs the promotion for `username` inside a minimal application context
 * (never `AppModule`), always closing the context.
 * @param {string} username - The username, verbatim from the command line.
 * @returns {Promise<MakeAdminReport>} What to print and how to exit.
 */
async function promote(username: string): Promise<MakeAdminReport> {
  const app = await NestFactory.createApplicationContext(MakeAdminModule, { logger: false, abortOnError: false });

  try {
    return reportPromotion(await app.get(AdminPromotionService).promote(username), username);
  } finally {
    await app.close();
  }
}

/**
 * Operator-only command making an existing account an approved admin.
 * @param {string[]} args - The arguments after the script name.
 * @returns {Promise<MakeAdminReport>} What to print and how to exit.
 */
async function run(args: string[]): Promise<MakeAdminReport> {
  const username = parseMakeAdminArgs(args);

  return username === null ? usageReport() : promote(username);
}

run(process.argv.slice(2))
  .catch(failureReport)
  .then((report) => {
    (report.stream === 'stdout' ? process.stdout : process.stderr).write(`${report.line}\n`);
    process.exitCode = report.exitCode;
  });
