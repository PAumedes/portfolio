/** Reads the look of a photo and has it saved: the part of it that needs no page. */
import type { Colour } from '../../domain/colour';
import type { Look } from '../../domain/own-look';
import type { Paper } from '../../domain/paper';
import { fieldsOfPaper } from '../../domain/paper-fields';
import type { Layout } from '../../domain/series';
import { lookToTake, type Pixels } from '../../domain/suggest-look';
import { ask, type Send } from './ask';

/** A look as it was saved. */
export interface Taken {
  readonly paper: Paper;
  readonly ink: Colour;
  readonly layout: Layout;
  /** What the form is to carry from now on. */
  readonly mark: string;
}

/** A look was chosen since the page was read, so nothing was saved: the one stored. */
export interface Chosen {
  readonly chosen: Look;
  readonly mark: string;
}

/** Null when the photo could not be read or the look not saved: then nothing was changed. */
export async function takeLook(options: {
  read: () => Promise<Pixels>;
  send: Send;
  address: string;
  /** What the form carries of what it was loaded with. */
  mark: string;
}): Promise<Taken | Chosen | null> {
  const { read, send, address, mark } = options;
  let pixels: Pixels;
  try {
    pixels = await read();
  } catch {
    return null;
  }
  const { paper, busy, ink } = lookToTake(pixels);
  const body = new URLSearchParams({
    ...fieldsOfPaper(paper),
    ink,
    mark,
    ...(busy && { busy: '1' }),
  });
  const reply = await ask<{ layout: Layout; look: Look; mark: string }>(send, address, { body });
  if (reply.ok) return { paper, ink, layout: reply.body.layout, mark: reply.body.mark };
  if (!('status' in reply) || reply.status !== 409) return null;
  return { chosen: reply.body.look, mark: reply.body.mark };
}
