import { describe, expect, it } from 'vitest';
import { takeLook } from '../../src/client/admin/take-look';
import type { Send } from '../../src/client/admin/ask';

/** A photo of one colour: nearly black, so that only a light ink reads on it. */
const night = () => {
  const data = new Uint8ClampedArray(40 * 60 * 4);
  for (let at = 0; at < data.length; at += 4) data.set([2, 8, 10, 255], at);
  return Promise.resolve({ width: 40, height: 60, data });
};
const ADDRESS = '/admin/series/1/look/auto';

function server(answer: () => Response | Promise<Response>) {
  const asked: { address: string; body: Record<string, string> }[] = [];
  const send: Send = async (address, init) => {
    asked.push({ address, body: Object.fromEntries(init.body as URLSearchParams) });
    return answer();
  };
  return { asked, send };
}

describe('the look read from a photo', () => {
  it('is sent to be saved, and returned with the layout it was given', async () => {
    const { asked, send } = server(() => Response.json({ layout: 'pair', mark: 'taken' }));

    const taken = await takeLook({ read: night, send, address: ADDRESS, mark: 'loaded' });

    expect(asked).toEqual([
      {
        address: ADDRESS,
        body: {
          direction: 'vertical',
          colour0: '#02080a',
          position0: '0',
          ink: '#ffffff',
          mark: 'loaded',
        },
      },
    ]);
    expect(taken).toEqual({
      paper: { direction: 'vertical', stops: [{ colour: '#02080a', position: 0 }] },
      ink: '#ffffff',
      layout: 'pair',
      mark: 'taken',
    });
  });

  it('says when the edges are busy', async () => {
    const { asked, send } = server(() => Response.json({ layout: 'framed' }));
    const busy = async () => {
      const photo = await night();
      // Blocks of loud colours all over.
      for (let at = 0; at < photo.data.length; at += 4) {
        const [x, y] = [(at / 4) % 40, Math.floor(at / 160)];
        const block = (Math.floor(x / 2) * 7 + Math.floor(y / 2) * 3) % 3;
        photo.data.set(
          [block === 0 ? 220 : 20, block === 1 ? 200 : 20, block === 2 ? 210 : 20],
          at,
        );
      }
      return photo;
    };

    await takeLook({ read: busy, send, address: ADDRESS, mark: 'loaded' });

    expect(asked[0]?.body.busy).toBe('1');
  });

  it('is the one stored, when a look was chosen meanwhile', async () => {
    const stored = {
      paper: { direction: 'vertical', stops: [{ colour: '#fde9fb', position: 0 }] },
      ink: '#14110f',
      layout: 'framed',
      feather: 3,
    };
    const { send } = server(() =>
      Response.json({ error: 'No', look: stored, mark: 'chosen' }, { status: 409 }),
    );

    expect(await takeLook({ read: night, send, address: ADDRESS, mark: 'loaded' })).toEqual({
      chosen: stored,
      mark: 'chosen',
    });
  });

  it.each([
    ['refused', () => Response.json({ error: 'No' }, { status: 422 })],
    ['not answered', () => Promise.reject(new TypeError('offline'))],
    ['answered with a page', () => new Response('<html>', { status: 200 })],
  ])('is nothing when it is %s', async (_what, answer) => {
    const { send } = server(answer);

    expect(await takeLook({ read: night, send, address: ADDRESS, mark: 'loaded' })).toBeNull();
  });

  it('is nothing, and nothing is sent, when the photo cannot be read', async () => {
    const { asked, send } = server(() => Response.json({ layout: 'pair' }));
    const broken = () => Promise.reject(new Error('No photo'));

    expect(await takeLook({ read: broken, send, address: ADDRESS, mark: 'loaded' })).toBeNull();
    expect(asked).toEqual([]);
  });
});
