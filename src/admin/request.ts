/** What a request brings, read with a limit on its size. */
import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { Step } from '../domain/move';
import { readLimited } from './body';

const MAXIMUM_FORM_BYTES = 256 * 1024;
const FORM_TYPE = 'application/x-www-form-urlencoded';

/** The kind of body the request says it has, without its parameters. */
export const contentType = (c: Context): string =>
  c.req.header('Content-Type')?.split(';')[0]?.trim().toLowerCase() ?? '';

/** The fields of a submitted form. */
export async function formOf(c: Context): Promise<URLSearchParams> {
  if (contentType(c) !== FORM_TYPE) throw new HTTPException(415);
  const body = await readLimited(c.req.raw, MAXIMUM_FORM_BYTES);
  if (!body) throw new HTTPException(413);
  return new URLSearchParams(new TextDecoder().decode(body));
}

/** Which way the button of a move that was pressed goes. */
export const stepOf = (form: URLSearchParams): Step => (form.get('by') === '-1' ? -1 : 1);
