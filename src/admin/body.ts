/**
 * The body of a request, or null when it is above `limit` bytes. The length it claims is not
 * trusted: the bytes are counted as they arrive, and the rest is left unread.
 */
export async function readLimited(request: Request, limit: number): Promise<Uint8Array | null> {
  if (Number(request.headers.get('Content-Length')) > limit) return null;
  if (!request.body) return new Uint8Array();

  const chunks: Uint8Array[] = [];
  let length = 0;
  const reader = (request.body as ReadableStream<Uint8Array>).getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > limit) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const whole = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    whole.set(chunk, at);
    at += chunk.length;
  }
  return whole;
}

/**
 * A large body, which must say its length. It is read by the runtime in one go: a free Worker
 * has 10 ms of CPU, which gathering 20 MB piece by piece in JavaScript would use up.
 */
export async function readDeclared(
  request: Request,
  limit: number,
): Promise<Uint8Array | 'unsized' | 'tooLarge'> {
  const declared = request.headers.get('Content-Length');
  if (declared === null || !/^\d+$/.test(declared)) return 'unsized';
  if (Number(declared) > limit) return 'tooLarge';
  const bytes = await request.arrayBuffer();
  // A view of what was read, not a copy.
  return bytes.byteLength > limit ? 'tooLarge' : new Uint8Array(bytes);
}
