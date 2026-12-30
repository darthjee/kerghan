import { Injectable, type OnModuleInit } from '@nestjs/common';
import { IssueImportRunner } from './issue-import-runner.js';
import { ISSUES_IMPORT_JOB, IssuesImportJob } from './jobs/issues-import.job.js';
import { WorkersService } from '../workers/workers.service.js';

/**
 * Registers the `issues.import` job. Nothing is re-run at boot: a run lost with the process reads
 * as `interrupted` once its lease ends.
 */
@Injectable()
export class IssuesImportBootstrap implements OnModuleInit {
  /**
   * @param {WorkersService} workers - Registers the job.
   * @param {IssueImportRunner} runner - Injected into every job.
   */
  constructor(
    private readonly workers: WorkersService,
    private readonly runner: IssueImportRunner,
  ) {}

  /**
   * Registers `issues.import`.
   * @returns {void}
   */
  onModuleInit(): void {
    this.workers.register(ISSUES_IMPORT_JOB, IssuesImportJob, { runner: this.runner });
  }
}
