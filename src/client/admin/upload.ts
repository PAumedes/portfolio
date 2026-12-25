/**
 * The upload of one photo, step by step: the file, then each size, then the photo itself. A step
 * that fails is tried again from where it was.
 */
import { WORDS } from '../../admin/words';

export type Step =
  | { readonly name: 'uploading' }
  | { readonly name: 'sizes'; readonly number: number; readonly total: number }
  | { readonly name: 'adding' };

export type Outcome = { readonly ok: true } | { readonly ok: false; readonly error: string };

interface Answer {
  readonly status: number;
  json(): Promise<unknown>;
}

/** As much of `fetch` as is used. */
export type Send = (
  address: string,
  init: {
    method: 'POST';
    headers: Record<string, string>;
    redirect: 'manual';
    body?: Blob;
  },
) => Promise<Answer>;

interface Body {
  readonly error?: string;
  readonly key?: string;
  readonly widths?: readonly number[];
  readonly warnings?: readonly string[];
  readonly missing?: readonly number[];
}

/** What a step came to: a refusal carries the words to show. */
class Refused extends Error {
  constructor(
    message: string,
    readonly status = 0,
    readonly missing: readonly number[] = [],
  ) {
    super(message);
  }
}

/** Access answers for the admin when the sign-in has ended: not with JSON. */
async function ask(send: Send, address: string, body?: Blob): Promise<Body> {
  let answer: Answer;
  let read: Body;
  try {
    answer = await send(address, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(body && { 'Content-Type': 'image/jpeg' }) },
      redirect: 'manual',
      ...(body && { body }),
    });
    read = (await answer.json()) as Body;
  } catch {
    throw new Refused(WORDS.upload.signedOut);
  }
  if (answer.status >= 200 && answer.status < 300) return read;
  throw new Refused(read.error ?? WORDS.failed, answer.status, read.missing);
}

export function createUpload(options: {
  file: Blob;
  /** Where the file is sent: `/admin/series/:id/photos`. */
  address: string;
  send: Send;
}) {
  const { file, address, send } = options;
  let key: string | null = null;
  let widths: readonly number[] = [];
  let warnings: readonly string[] = [];
  const made = new Set<number>();

  const receive = async (): Promise<string> => {
    const received = await ask(send, address, file);
    if (!received.key) throw new Refused(WORDS.failed);
    ({ widths = [], warnings = [] } = received);
    made.clear();
    return received.key;
  };

  const makeSizes = async (of: string, report: (step: Step) => void) => {
    for (const [place, width] of widths.entries()) {
      if (made.has(width)) continue;
      report({ name: 'sizes', number: place + 1, total: widths.length });
      await ask(send, `/admin/photos/${of}/sizes/${width}`);
      made.add(width);
    }
  };

  const steps = async (report: (step: Step) => void, turn: Promise<void>) => {
    if (!key) {
      report({ name: 'uploading' });
      key = await receive();
    }
    const of = key;
    await makeSizes(of, report);
    await turn;
    report({ name: 'adding' });
    const add = () => ask(send, `${address}/${of}`);
    try {
      await add();
    } catch (error) {
      if (!(error instanceof Refused) || error.missing.length === 0) throw error;
      for (const width of error.missing) made.delete(width);
      await makeSizes(of, report);
      await add();
    }
  };

  return {
    warnings: () => warnings,
    /** Takes every step not yet taken. The photo is added once `turn` ends. */
    async run(report: (step: Step) => void, turn = Promise.resolve()): Promise<Outcome> {
      try {
        await steps(report, turn);
        return { ok: true };
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        // What was sent is gone, so it is sent anew.
        if (error.status === 404) key = null;
        return { ok: false, error: error.message };
      }
    },
    /** Removes the files of a photo given up. What this misses, the daily sweep finds. */
    async discard(): Promise<void> {
      if (!key) return;
      await ask(send, `/admin/photos/${key}/discard`).catch(() => undefined);
    },
  };
}
