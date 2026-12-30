import React from 'react';
import IssueLabels from '../../../../../../../assets/js/components/resources/issues/labels/IssueLabels.jsx';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('IssueLabels', () => {
  const outputOf = (labels) => renderedOutput(React.createElement(IssueLabels, { labels }));

  it('shows each name as a badge, in the given order', () => {
    const output = outputOf(['bug', 'ready']);

    expect(output.containsElement('span', 'bug')).toBe(true);
    expect(output.containsInOrder('bug', 'ready')).toBe(true);
  });

  it('wraps a long name anywhere', () => {
    expect(outputOf(['bug']).contains('overflow-wrap:anywhere')).toBe(true);
  });

  [[], undefined].forEach((labels) => {
    it(`renders nothing for ${JSON.stringify(labels)}`, () => {
      expect(outputOf(labels).isEmpty()).toBe(true);
    });
  });

  it('renders a name with markup as text (S1)', () => {
    const output = outputOf(['<b>x</b>']);

    expect(output.contains('<b>')).toBe(false);
    expect(output.contains('&lt;b&gt;x&lt;/b&gt;')).toBe(true);
  });
});
