/**
 * The upload of one photo, step by step: the file, then each size, then the photo itself. A step
 * that fails is tried again from where it was.
 */
import { WORDS } from '../../admin/words';
import { ask, type Send } from './ask';

export type { Send } from './ask';

export type Step =
  | { readonly name: 'uploading' }
  | { readonly name: 'sizes'; readonly number: number; readonly total: number }
  | { readonly name: 'adding' };

export type Outcome = { readonly ok: true } | { readonly ok: false; readonly error: string };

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

/** The answer to one step, which throws what to say when it is not a yes. */
async function step(send: Send, address: string, file?: Blob): Promise<Body> {
  const reply = await ask<Body>(send, address, file && { body: file, type: 'image/jpeg' });
  if (reply.ok) return reply.body;
  if ('failure' in reply) throw new Refused(WORDS.upload[reply.failure]);
  throw new Refused(reply.body.error ?? WORDS.failed, reply.status, reply.body.missing);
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
  /** Whether the server was ever asked to add the photo: it may have, and the answer got lost. */
  let mayBeAdded = false;
  const made = new Set<number>();

  const receive = async (): Promise<string> => {
    const received = await step(send, address, file);
    if (!received.key) throw new Refused(WORDS.failed);
    ({ widths = [], warnings = [] } = received);
    made.clear();
    mayBeAdded = false;
    return received.key;
  };

  const makeSizes = async (of: string, report: (step: Step) => void) => {
    for (const [place, width] of widths.entries()) {
      if (made.has(width)) continue;
      report({ name: 'sizes', number: place + 1, total: widths.length });
      await step(send, `/admin/photos/${of}/sizes/${width}`);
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
    const add = () => {
      mayBeAdded = true;
      return step(send, `${address}/${of}`);
    };
    try {
      await add();
    } catch (error) {
      if (!(error instanceof Refused) || error.missing.length === 0) throw error;
      for (const width of error.missing) made.delete(width);
      await makeSizes(of, report);
      await add();
    }
  };

  /** The steps, once more from the file if what was sent turns out to be gone. */
  const allSteps = async (report: (step: Step) => void, turn: Promise<void>) => {
    try {
      await steps(report, turn);
    } catch (error) {
      if (!(error instanceof Refused) || error.status !== 404 || !key) throw error;
      // Its files were swept, as the upload was left unfinished for a day.
      key = null;
      await steps(report, turn);
    }
  };

  return {
    warnings: () => warnings,
    /** Takes every step not yet taken. The photo is added once `turn` ends. */
    async run(report: (step: Step) => void, turn = Promise.resolve()): Promise<Outcome> {
      try {
        await allSteps(report, turn);
        return { ok: true };
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        // What was sent is gone, so it is sent anew.
        if (error.status === 404) key = null;
        return { ok: false, error: error.message };
      }
    },
    /**
     * Gives the photo up, removing its files. 'added' when it turns out to be in the series, and
     * an error when that cannot be told. What is missed of the files, the daily sweep finds.
     */
    async discard(): Promise<Outcome | 'added'> {
      if (!key) return { ok: true };
      try {
        await step(send, `/admin/photos/${key}/discard`);
      } catch (error) {
        if (!(error instanceof Refused)) throw error;
        if (error.status === 409) return 'added';
        if (mayBeAdded) return { ok: false, error: error.message };
      }
      return { ok: true };
    },
  };
}
