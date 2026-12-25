/** The order of uploads: how many go at once, whose turn it is, and which are not sent at all. */
import { MAXIMUM_BYTES } from '../../domain/jpeg';

/** Runs what it is given, `limit` at a time, the rest in the order asked. */
export function limiter(limit: number) {
  let running = 0;
  const waiting: (() => void)[] = [];
  return async <T>(task: () => Promise<T>): Promise<T> => {
    if (running >= limit) {
      // The one that ends hands its place on, so none is taken in between.
      await new Promise<void>((resolve) => waiting.push(resolve));
    } else {
      running++;
    }
    try {
      return await task();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else running--;
    }
  };
}

export interface Turn {
  /** Ends when every turn taken before this one is done with. */
  readonly wait: Promise<void>;
  readonly done: () => void;
}

/** Turns in the order they are taken, so that photos join a series in the order they were chosen. */
export function turns(): () => Turn {
  let last = Promise.resolve();
  return () => {
    const wait = last;
    let done: () => void = () => undefined;
    const own = new Promise<void>((resolve) => {
      done = resolve;
    });
    last = Promise.all([wait, own]).then(() => undefined);
    return { wait, done };
  };
}

export type Refusal = 'heic' | 'notJpeg' | 'tooLarge';

/** Why a file is not worth sending, or null. The server looks at what is in it. */
export function refusalOf(file: { name: string; type: string; size: number }): Refusal | null {
  if (/^image\/hei[cf]/.test(file.type) || /\.hei[cf]$/i.test(file.name)) return 'heic';
  const jpeg = file.type ? file.type === 'image/jpeg' : /\.jpe?g$/i.test(file.name);
  if (!jpeg) return 'notJpeg';
  return file.size > MAXIMUM_BYTES ? 'tooLarge' : null;
}
