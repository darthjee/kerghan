import { readFileSync } from 'fs';
import * as path from 'path';
import { INTEGRATIONS_ROOT, SRC_ROOT, sourcesUnder } from './support/source-files.js';

// Static boundary check (issue #737's "Architecture: module placement"): the GitHub submodule
// (`integrations/github/`) is reachable from outside Integrations only through the public
// boundary file, `integrations-github.public.ts` — never by importing a file under `github/`
// directly. No app boot, no DB.

const GITHUB_SUBMODULE_REFERENCE = /integrations\/github\//;

describe('Integrations GitHub submodule boundary (static)', () => {
  const outside = sourcesUnder(SRC_ROOT).filter((file) => !file.startsWith(`${INTEGRATIONS_ROOT}${path.sep}`));

  it('scans the sources outside Integrations, tests excluded', () => {
    expect(outside.length).toBeGreaterThan(20);
    expect(outside.some((file) => file.includes(`${path.sep}tests${path.sep}`))).toBe(false);
    expect(outside.some((file) => file.startsWith(INTEGRATIONS_ROOT))).toBe(false);
  });

  it('is referenced by no file outside Integrations', () => {
    const offenders = outside
      .filter((file) => GITHUB_SUBMODULE_REFERENCE.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(SRC_ROOT, file));

    expect(offenders).toEqual([]);
  });

  it('the matcher flags a direct import into the submodule, and not the public boundary file', () => {
    expect("import { IntegrationsGithubService } from '../integrations/github/integrations-github.service.js';")
      .toMatch(GITHUB_SUBMODULE_REFERENCE);
    expect("import { IntegrationsGithubService } from '../integrations/integrations-github.public.js';")
      .not.toMatch(GITHUB_SUBMODULE_REFERENCE);
  });

  it('exists: the submodule holds the service, the writer, the provider strategy and their result/walk types', () => {
    const githubRoot = path.join(INTEGRATIONS_ROOT, 'github');
    const files = sourcesUnder(githubRoot).map((file) => path.relative(githubRoot, file)).sort();

    expect(files).toEqual([
      'add-candidate-walk.ts',
      'github-issue-results.ts',
      'github-repo-results.ts',
      'github.strategy.ts',
      'integrations-github-issue-writer.service.ts',
      'integrations-github.service.ts',
    ]);
  });
});
