import { IssueDependencyRemovalQueue } from '../issue-dependency-removal-queue.js';

describe('IssueDependencyRemovalQueue', () => {
  let queue: IssueDependencyRemovalQueue;

  beforeEach(() => {
    queue = new IssueDependencyRemovalQueue();
  });

  it('drains what was enqueued, in insertion order', () => {
    queue.enqueue(1, 10);
    queue.enqueue(1, 11);

    expect(queue.drain(1)).toEqual([10, 11]);
  });

  it('drains nothing for a blocked issue with no queued removal', () => {
    expect(queue.drain(1)).toEqual([]);
  });

  it('clears the queue once drained: a second drain answers empty', () => {
    queue.enqueue(1, 10);
    queue.drain(1);

    expect(queue.drain(1)).toEqual([]);
  });

  it('dedupes the same pair queued twice', () => {
    queue.enqueue(1, 10);
    queue.enqueue(1, 10);

    expect(queue.drain(1)).toEqual([10]);
  });

  it('keeps separate blocked issues apart', () => {
    queue.enqueue(1, 10);
    queue.enqueue(2, 20);

    expect(queue.drain(1)).toEqual([10]);
    expect(queue.drain(2)).toEqual([20]);
  });
});
