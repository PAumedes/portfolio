import { describe, expect, it, vi } from 'vitest';
import { readDeclared, readLimited } from '../../src/admin/body';

/** A request whose body arrives in `chunks`, saying whatever length it likes. */
function sending(chunks: number[][], claimed?: number, pulled: () => void = () => undefined) {
  const left = [...chunks];
  const body = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        const next = left.shift();
        if (!next) {
          controller.close();
          return;
        }
        pulled();
        controller.enqueue(new Uint8Array(next));
      },
    },
    { highWaterMark: 0 },
  );
  const headers = claimed === undefined ? undefined : { 'Content-Length': String(claimed) };
  return new Request('https://example.com/', { method: 'POST', body, ...(headers && { headers }) });
}

describe('readLimited', () => {
  it('gives the whole body up to the limit', async () => {
    const read = await readLimited(sending([[1, 2], [3], [4, 5]]), 5);

    expect(read).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });

  it('gives nothing for no body', async () => {
    const request = new Request('https://example.com/', { method: 'POST' });

    expect(await readLimited(request, 5)).toEqual(new Uint8Array());
  });

  it('stops reading a body that outgrows the limit', async () => {
    const pulled = vi.fn();

    expect(await readLimited(sending([[1, 2], [3, 4], [5], [6]], 2, pulled), 3)).toBeNull();
    expect(pulled).toHaveBeenCalledTimes(2);
  });

  it('does not read a body that says it is above the limit', async () => {
    const pulled = vi.fn();

    expect(await readLimited(sending([[1]], 6, pulled), 5)).toBeNull();
    expect(pulled).not.toHaveBeenCalled();
  });
});

describe('readDeclared', () => {
  it('gives the whole body as one, without reading it piece by piece', async () => {
    const request = sending([[1, 2], [3]], 3);
    const read = vi.spyOn(request, 'arrayBuffer');

    expect(await readDeclared(request, 3)).toEqual(new Uint8Array([1, 2, 3]));
    expect(read).toHaveBeenCalledOnce();
  });

  it('takes no body that does not say its length', async () => {
    const pulled = vi.fn();

    expect(await readDeclared(sending([[1]], undefined, pulled), 5)).toBe('unsized');
    expect(pulled).not.toHaveBeenCalled();
  });

  it('does not read a body that says it is above the limit', async () => {
    const pulled = vi.fn();

    expect(await readDeclared(sending([[1]], 6, pulled), 5)).toBe('tooLarge');
    expect(pulled).not.toHaveBeenCalled();
  });

  it('refuses a body that is longer than it said, and than the limit', async () => {
    expect(await readDeclared(sending([[1, 2, 3, 4]], 2), 3)).toBe('tooLarge');
  });
});
