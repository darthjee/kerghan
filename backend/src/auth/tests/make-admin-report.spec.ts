import {
  failureReport,
  MAKE_ADMIN_USAGE,
  parseMakeAdminArgs,
  quoteUsername,
  reportPromotion,
  usageReport,
} from '../make-admin-report.js';

describe('parseMakeAdminArgs', () => {
  it('rejects no argument', () => {
    expect(parseMakeAdminArgs([])).toBeNull();
  });

  it('rejects an empty argument', () => {
    expect(parseMakeAdminArgs([''])).toBeNull();
  });

  it('rejects two arguments', () => {
    expect(parseMakeAdminArgs(['bob', 'alice'])).toBeNull();
  });

  it('takes one argument verbatim', () => {
    expect(parseMakeAdminArgs(['Bob Smith'])).toBe('Bob Smith');
  });

  it('takes one argument starting with a dash verbatim', () => {
    expect(parseMakeAdminArgs(['--help'])).toBe('--help');
    expect(parseMakeAdminArgs(['-'])).toBe('-');
  });
});

describe('quoteUsername', () => {
  it('wraps a plain username in double quotes', () => {
    expect(quoteUsername('bob')).toBe('"bob"');
  });

  it('escapes quotes, backslashes, newlines and escape sequences', () => {
    expect(quoteUsername('a"b\\c\nd\x1b[2J')).toBe('"a\\"b\\\\c\\nd\\u001b[2J"');
  });

  it('escapes DEL and C1 controls', () => {
    expect(quoteUsername('a\x7fb\x9bc')).toBe('"a\\u007fb\\u009bc"');
  });

  it('escapes bidirectional formatting characters and line separators', () => {
    expect(quoteUsername('a\u202Eb\u2066c\u200Fd\u061Ce\u2028f')).toBe(
      '"a\\u202eb\\u2066c\\u200fd\\u061ce\\u2028f"',
    );
  });

  it('keeps accented and non-latin usernames readable', () => {
    expect(quoteUsername('Bób 山')).toBe('"Bób 山"');
  });
});

describe('reportPromotion', () => {
  it.each([
    ['promoted', '"bob" is now an admin'],
    ['approved_and_promoted', '"bob" was pending: approved and made an admin'],
    ['already_admin', '"bob" is already an admin'],
  ] as const)('reports %s on stdout with exit code 0', (outcome, line) => {
    expect(reportPromotion({ outcome, username: 'bob' }, 'BOB')).toEqual({ stream: 'stdout', line, exitCode: 0 });
  });

  it('reports the default user on stderr with exit code 3', () => {
    const report = reportPromotion({ outcome: 'default_user', username: 'admin' }, 'admin');

    expect(report).toMatchObject({ stream: 'stderr', exitCode: 3 });
    expect(report.line).toContain('"admin"');
  });

  it('reports a denied user on stderr with exit code 5', () => {
    const report = reportPromotion({ outcome: 'denied', username: 'bob' }, 'bob');

    expect(report).toMatchObject({ stream: 'stderr', exitCode: 5 });
    expect(report.line).toContain('"bob"');
  });

  it('reports a concurrent change on stderr with exit code 1', () => {
    expect(reportPromotion({ outcome: 'conflict', username: 'bob' }, 'bob')).toMatchObject({
      stream: 'stderr',
      exitCode: 1,
    });
  });

  it('reports an unknown user with the requested name, on stderr, exit code 4', () => {
    expect(reportPromotion({ outcome: 'not_found' }, 'gh"ost\n')).toEqual({
      stream: 'stderr',
      line: 'user "gh\\"ost\\n" not found',
      exitCode: 4,
    });
  });

  it('escapes the stored username in every line', () => {
    const report = reportPromotion({ outcome: 'promoted', username: 'a\nb\u202E' }, 'a');

    expect(report.line).toBe('"a\\nb\\u202e" is now an admin');
    expect(report.line).not.toMatch(/[\n\u202E]/);
  });
});

describe('usageReport and failureReport', () => {
  it('reports usage on stderr with exit code 2', () => {
    expect(usageReport()).toEqual({ stream: 'stderr', line: MAKE_ADMIN_USAGE, exitCode: 2 });
  });

  it('reports only the message of an error, with exit code 1', () => {
    const error = Object.assign(new Error('connect ECONNREFUSED'), { parameters: ['secret'] });

    expect(failureReport(error)).toEqual({ stream: 'stderr', line: 'connect ECONNREFUSED', exitCode: 1 });
  });

  it('stringifies a non-error value', () => {
    expect(failureReport('boom')).toMatchObject({ line: 'boom', exitCode: 1 });
  });
});
