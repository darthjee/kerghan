import type { IssueImportRunner } from '../issue-import-runner.js';
import { ISSUES_IMPORT_JOB, IssuesImportJob } from '../jobs/issues-import.job.js';

const logger = () => ({ debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() });

describe('IssuesImportJob', () => {
  const build = (params: Record<string, unknown>, run = jest.fn().mockResolvedValue(undefined)) => ({
    run,
    job: new IssuesImportJob({ ...params, runner: { run } as unknown as IssueImportRunner }),
  });

  it('is issues.import, with a single attempt', () => {
    expect(ISSUES_IMPORT_JOB).toBe('issues.import');
    expect(build({ projectId: 3 }).job.maxRetries).toBe(1);
  });

  it('runs the project of its params', async () => {
    const { job, run } = build({ projectId: 3 });

    await job.perform(logger());

    expect(run).toHaveBeenCalledWith(3);
  });

  it('does nothing without a project id', async () => {
    const { job, run } = build({ projectId: 'x' });
    const log = logger();

    await job.perform(log);

    expect(run).not.toHaveBeenCalled();
    expect(log.warn).toHaveBeenCalled();
  });

  it('never fails, and logs the error class only', async () => {
    const { job } = build({ projectId: 3 }, jest.fn().mockRejectedValue(new TypeError('secret detail')));
    const log = logger();

    await expect(job.perform(log)).resolves.toBeUndefined();

    expect(log.error).toHaveBeenCalledWith('issues import project=3 failed: TypeError');
  });
});
