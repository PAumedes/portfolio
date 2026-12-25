import { describe, expect, it } from 'vitest';
import { limiter, refusalOf, turns } from '../../src/client/admin/queue';

/** A task that ends when told to. */
function held() {
  let finish = (): void => undefined;
  const done = new Promise<void>((resolve) => {
    finish = resolve;
  });
  return { done, finish };
}

const settle = () => new Promise((resolve) => setTimeout(resolve));

describe('the queue of uploads', () => {
  it('runs two at a time, the rest as room comes, in the order asked', async () => {
    const run = limiter(2);
    const started: number[] = [];
    const tasks = [held(), held(), held(), held()];
    for (const [number, task] of tasks.entries()) {
      void run(() => {
        started.push(number);
        return task.done;
      });
    }
    await settle();
    expect(started).toEqual([0, 1]);

    tasks[1]?.finish();
    await settle();
    expect(started).toEqual([0, 1, 2]);

    tasks[0]?.finish();
    await settle();
    expect(started).toEqual([0, 1, 2, 3]);
  });

  it('goes on after a task that breaks', async () => {
    const run = limiter(1);

    await expect(run(() => Promise.reject(new Error('broke')))).rejects.toThrow('broke');
    await expect(run(() => Promise.resolve('next'))).resolves.toBe('next');
  });

  it('gives turns in the order they were taken', async () => {
    const take = turns();
    const [first, second, third] = [take(), take(), take()];
    const came: number[] = [];
    void third.wait.then(() => came.push(3));
    void second.wait.then(() => came.push(2));

    await settle();
    expect(came).toEqual([]);
    second.done();
    await settle();
    expect(came).toEqual([]);

    first.done();
    await settle();
    expect(came).toEqual([2, 3]);
  });
});

describe('a file that is refused before it is sent', () => {
  const file = (name: string, type: string, size = 1000) => ({ name, type, size });

  it.each([
    [file('a.jpg', 'image/jpeg'), null],
    [file('a.JPEG', ''), null],
    [file('big.jpg', 'image/jpeg', 20_000_000), null],
    [file('big.jpg', 'image/jpeg', 20_000_001), 'tooLarge'],
    [file('a.png', 'image/png'), 'notJpeg'],
    [file('a.jpg', 'image/png'), 'notJpeg'],
    [file('IMG_1.HEIC', ''), 'heic'],
    [file('IMG_1', 'image/heif'), 'heic'],
  ])('%o: %s', (chosen, refusal) => {
    expect(refusalOf(chosen)).toBe(refusal);
  });
});
