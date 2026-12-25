import { describe, expect, it } from 'vitest';
import { WORDS } from '../../src/admin/words';
import { createUpload, type Send, type Step } from '../../src/client/admin/upload';

const json = (body: unknown, status = 200) => Response.json(body, { status });

const RECEIVED = {
  key: 'k1',
  width: 1000,
  height: 1500,
  widths: [480, 800, 1000],
  warnings: ['w'],
};

/** A server that answers each step, unless `instead` has another answer for it, once. */
function server(instead: Record<string, (() => Response | Promise<Response>)[]> = {}) {
  const asked: string[] = [];
  const send: Send = async (address, init) => {
    asked.push(address);
    expect(init).toMatchObject({ method: 'POST', redirect: 'manual' });
    const other = instead[address]?.shift();
    if (other) return other();
    if (address === '/admin/series/1/photos') return json(RECEIVED, 201);
    if (address.includes('/sizes/')) return json({ ok: true });
    return json({ id: 7 }, 201);
  };
  return { asked, send };
}

const file = new Blob(['photo'], { type: 'image/jpeg' });
const upload = (send: Send) => createUpload({ file, address: '/admin/series/1/photos', send });
const size = (width: number) => `/admin/photos/k1/sizes/${width}`;
const ATTACH = '/admin/series/1/photos/k1';
const RECEIVE = '/admin/series/1/photos';

describe('the upload of one photo', () => {
  it('sends the file, has each size made and then adds the photo, saying where it is', async () => {
    const { asked, send } = server();
    const steps: Step[] = [];
    const photo = upload(send);

    const done = await photo.run((step) => steps.push(step));

    expect(done).toEqual({ ok: true });
    expect(asked).toEqual([RECEIVE, size(480), size(800), size(1000), ATTACH]);
    expect(steps).toEqual([
      { name: 'uploading' },
      { name: 'sizes', number: 1, total: 3 },
      { name: 'sizes', number: 2, total: 3 },
      { name: 'sizes', number: 3, total: 3 },
      { name: 'adding' },
    ]);
    expect(photo.warnings()).toEqual(['w']);
  });

  it('waits for its turn before adding the photo', async () => {
    const { asked, send } = server();
    let turn = (): void => undefined;
    const wait = new Promise<void>((resolve) => {
      turn = resolve;
    });

    const done = upload(send).run(() => undefined, wait);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(asked).toHaveLength(4);

    turn();
    await done;
    expect(asked.at(-1)).toBe(ATTACH);
  });

  it('goes on from the step that failed when tried again', async () => {
    const { asked, send } = server({ [size(800)]: [() => json({ error: 'No more today' }, 422)] });
    const photo = upload(send);

    expect(await photo.run(() => undefined)).toEqual({ ok: false, error: 'No more today' });
    asked.length = 0;
    expect(await photo.run(() => undefined)).toEqual({ ok: true });

    expect(asked).toEqual([size(800), size(1000), ATTACH]);
  });

  it.each([
    ['offline', 'there is no connection', () => Promise.reject(new TypeError('offline'))],
    ['signedOut', 'Access refuses', () => new Response('Forbidden', { status: 403 })],
    ['signedOut', 'Access sends elsewhere', () => new Response(null, { status: 302 })],
    ['serverFailed', 'the server fails', () => json({ error: 'Unexpected' }, 500)],
    ['serverFailed', 'the runtime gives up', () => new Response('1102', { status: 503 })],
    ['serverFailed', 'no JSON comes back', () => new Response('<html>Hello</html>')],
  ] as const)('says %s when %s', async (kind, _why, answer) => {
    const photo = upload(server({ [RECEIVE]: [answer] }).send);

    expect(await photo.run(() => undefined)).toEqual({ ok: false, error: WORDS.upload[kind] });
    expect(await photo.run(() => undefined)).toEqual({ ok: true });
  });

  it('says to sign in again of a redirect that the browser hides', async () => {
    const hidden = { status: 0, json: () => Promise.reject(new Error('opaque')) };

    const outcome = await upload(() => Promise.resolve(hidden)).run(() => undefined);

    expect(outcome).toEqual({ ok: false, error: WORDS.upload.signedOut });
  });

  it('makes the sizes that are said to be missing, and adds the photo', async () => {
    const { asked, send } = server({
      [ATTACH]: [() => json({ error: 'Missing', missing: [800] }, 409)],
    });

    expect(await upload(send).run(() => undefined)).toEqual({ ok: true });

    expect(asked.slice(4)).toEqual([ATTACH, size(800), ATTACH]);
  });

  it('gives up where sizes stay missing', async () => {
    const missing = () => json({ error: 'Missing', missing: [800] }, 409);
    const photo = upload(server({ [ATTACH]: [missing, missing] }).send);

    expect(await photo.run(() => undefined)).toEqual({ ok: false, error: 'Missing' });
  });

  const gone = () => json({ error: 'Gone' }, 404);

  it.each([
    ['a size', size(800), [size(480), size(800)]],
    ['the photo', ATTACH, [size(480), size(800), size(1000), ATTACH]],
  ])('starts again from the file when %s finds it gone', async (_step, address, before) => {
    const { asked, send } = server({ [address]: [gone] });

    expect(await upload(send).run(() => undefined)).toEqual({ ok: true });

    expect(asked).toEqual([RECEIVE, ...before, RECEIVE, size(480), size(800), size(1000), ATTACH]);
  });

  it('starts again only once by itself', async () => {
    const { asked, send } = server({ [size(480)]: [gone, gone] });
    const photo = upload(send);

    expect(await photo.run(() => undefined)).toEqual({ ok: false, error: 'Gone' });
    expect(asked).toEqual([RECEIVE, size(480), RECEIVE, size(480)]);

    asked.length = 0;
    await photo.run(() => undefined);
    expect(asked[0]).toBe(RECEIVE);
  });

  it('discards what it sent, and nothing before it sent anything', async () => {
    const { asked, send } = server({ [size(480)]: [() => json({ error: 'No' }, 422)] });
    const photo = upload(send);
    expect(await photo.discard()).toEqual({ ok: true });
    expect(asked).toEqual([]);

    await photo.run(() => undefined);
    asked.length = 0;

    expect(await photo.discard()).toEqual({ ok: true });
    expect(asked).toEqual(['/admin/photos/k1/discard']);
  });

  const DISCARD = '/admin/photos/k1/discard';
  const lost = () => Promise.reject(new TypeError('offline'));

  it('learns on discarding that the photo was added, though the answer was lost', async () => {
    const photo = upload(
      server({ [ATTACH]: [lost], [DISCARD]: [() => json({ error: 'In use' }, 409)] }).send,
    );
    await photo.run(() => undefined);

    expect(await photo.discard()).toBe('added');
  });

  it('cannot say a photo is gone when it may have been added and the discard fails', async () => {
    const photo = upload(server({ [ATTACH]: [lost], [DISCARD]: [lost] }).send);
    await photo.run(() => undefined);

    expect(await photo.discard()).toEqual({ ok: false, error: WORDS.upload.offline });
  });

  it('gives up a photo that was never added, whether or not the server hears', async () => {
    const photo = upload(server({ [size(480)]: [lost], [DISCARD]: [lost] }).send);
    await photo.run(() => undefined);

    // The sweep finds its files.
    expect(await photo.discard()).toEqual({ ok: true });
  });
});
