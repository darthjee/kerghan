import { IssueDependencyRemovalQueue } from '../issue-dependency-removal-queue.js';

describe('IssueDependencyRemovalQueue', () => {
  let queue: IssueDependencyRemovalQueue;

  beforeEach(() => {
    queue = new IssueDependencyRemovalQueue();
  });

  it('lists what was enqueued, in insertion order, without removing it', () => {
    queue.enqueue(1, 10);
    queue.enqueue(1, 11);

    expect(queue.pending(1)).toEqual([10, 11]);
    expect(queue.pending(1)).toEqual([10, 11]);
  });

  it('has nothing for a blocked issue with no queued removal', () => {
    expect(queue.pending(1)).toEqual([]);
  });

  it('forgets one removal at a time', () => {
    queue.enqueue(1, 10);
    queue.enqueue(1, 11);
    queue.discard(1, 10);

    expect(queue.pending(1)).toEqual([11]);

    queue.discard(1, 11);
    queue.discard(1, 11);

    expect(queue.pending(1)).toEqual([]);
  });

  it('never duplicates a pair enqueued twice', () => {
    queue.enqueue(1, 10);
    queue.enqueue(1, 10);

    expect(queue.pending(1)).toEqual([10]);
  });

  it('keeps blocked issues independent', () => {
    queue.enqueue(1, 10);
    queue.enqueue(2, 20);
    queue.discard(1, 10);

    expect(queue.pending(2)).toEqual([20]);
  });
});
