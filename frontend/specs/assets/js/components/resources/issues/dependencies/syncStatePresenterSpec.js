import SyncStatePresenter from '../../../../../../../assets/js/components/resources/issues/dependencies/syncStatePresenter.js';

describe('SyncStatePresenter', () => {
  [['synced', 'Synced'], ['pending', 'Pending'], ['local', 'Local only'], ['failed', 'Sync failed']].forEach(([state, label]) => {
    it(`labels ${state} as ${label}`, () => {
      expect(SyncStatePresenter.present(state).label).toBe(label);
    });
  });

  it('presents nothing for an unknown state', () => {
    expect(SyncStatePresenter.present('constructor')).toBeNull();
  });
});
