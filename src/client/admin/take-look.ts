/** Reads the look of a photo and has it saved: the part of it that needs no page. */
import type { Colour } from '../../domain/colour';
import { inkFor } from '../../domain/own-look';
import type { Paper } from '../../domain/paper';
import { fieldsOfPaper } from '../../domain/paper-fields';
import type { Layout } from '../../domain/series';
import { suggestLook, type Pixels } from '../../domain/suggest-look';
import { ask, type Send } from './ask';

/** A look as it was saved. */
export interface Taken {
  readonly paper: Paper;
  readonly ink: Colour;
  readonly layout: Layout;
}

/** Null when the photo could not be read or the look not saved: then nothing was changed. */
export async function takeLook(options: {
  read: () => Promise<Pixels>;
  send: Send;
  address: string;
}): Promise<Taken | null> {
  const { read, send, address } = options;
  let pixels: Pixels;
  try {
    pixels = await read();
  } catch {
    return null;
  }
  const { paper, busy, inks } = suggestLook(pixels);
  const ink = inkFor(inks, paper);
  const body = new URLSearchParams({ ...fieldsOfPaper(paper), ink, ...(busy && { busy: '1' }) });
  const reply = await ask<{ layout: Layout }>(send, address, { body });
  return reply.ok ? { paper, ink, layout: reply.body.layout } : null;
}
