import ApiError from '../../../../../../../assets/js/client/ApiError.js';
import describeAddError from '../../../../../../../assets/js/components/resources/issues/dependencies/describeAddError.js';

describe('describeAddError', () => {
  it('words a duplicate', () => {
    expect(describeAddError(new ApiError(409, 'This dependency already exists', 'ISSUE_DEPENDENCY_ALREADY_EXISTS')))
      .toEqual({ message: 'Already in this list' });
  });

  it('shows the message of a self dependency and of a 404', () => {
    expect(describeAddError(new ApiError(422, 'An issue cannot be blocked by itself', 'ISSUE_SELF_DEPENDENCY')))
      .toEqual({ message: 'An issue cannot be blocked by itself' });
    expect(describeAddError(new ApiError(404, 'Issue not found', 'NOT_FOUND'))).toEqual({ message: 'Issue not found' });
  });
});
