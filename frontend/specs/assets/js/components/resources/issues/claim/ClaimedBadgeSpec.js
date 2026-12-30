import React from 'react';
import ClaimedBadge from '../../../../../../../assets/js/components/resources/issues/claim/ClaimedBadge.jsx';
import { renderedOutput } from '../../../../../../support/renderedOutput.js';

describe('ClaimedBadge', () => {
  const outputOf = (claim) => renderedOutput(React.createElement(ClaimedBadge, { claim }));

  it('shows Claimed for an active claim', () => {
    expect(outputOf({ expiresAt: '2999-01-01T00:00:00.000Z' }).containsElement('span', 'Claimed')).toBeTrue();
  });

  [null, { expiresAt: '2000-01-01T00:00:00.000Z' }].forEach((claim) => {
    it(`renders nothing for ${JSON.stringify(claim)}`, () => {
      expect(outputOf(claim).isEmpty()).toBeTrue();
    });
  });
});
