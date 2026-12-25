/**
 * A request of the script to the admin, and what came of it. Three failures are told apart, as
 * each is put right in its own way.
 */

/** No connection; the sign-in has ended; or the server failed. */
export type Failure = 'offline' | 'signedOut' | 'serverFailed';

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
    body?: Blob | URLSearchParams;
  },
) => Promise<Answer>;

export type Reply<T> =
  | { readonly ok: true; readonly body: T }
  /** The admin said no, and why. */
  | { readonly ok: false; readonly status: number; readonly body: T }
  | { readonly ok: false; readonly failure: Failure };

export async function ask<T>(
  send: Send,
  address: string,
  options: { body?: Blob | URLSearchParams; type?: string } = {},
): Promise<Reply<T>> {
  const { body, type } = options;
  let answer: Answer;
  try {
    answer = await send(address, {
      method: 'POST',
      headers: { Accept: 'application/json', ...(type && { 'Content-Type': type }) },
      redirect: 'manual',
      ...(body && { body }),
    });
  } catch {
    return { ok: false, failure: 'offline' };
  }
  const { status } = answer;
  // Access answers for the admin when the sign-in has ended. A browser hides where a redirect
  // leads, and gives it the status 0.
  if (status === 0 || (status >= 300 && status < 400) || status === 401 || status === 403) {
    return { ok: false, failure: 'signedOut' };
  }
  if (status >= 500) return { ok: false, failure: 'serverFailed' };
  let read: T;
  try {
    read = (await answer.json()) as T;
  } catch {
    return { ok: false, failure: 'serverFailed' };
  }
  return status < 300 ? { ok: true, body: read } : { ok: false, status, body: read };
}
