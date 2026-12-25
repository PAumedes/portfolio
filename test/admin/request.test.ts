import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createAdmin } from '../../src/admin/app';
import { adminServices, ORIGIN, SIGNED } from '../support/admin';
import { submit, textOf } from '../support/admin-client';
import { freshDatabase } from '../support/database';

beforeEach(async () => {
  await freshDatabase();
});

const send = (body: string, type: string) =>
  createAdmin(adminServices()).request(`${ORIGIN}/admin/texts`, {
    method: 'POST',
    headers: { ...SIGNED, 'Content-Type': type },
    body,
  });

describe('a form', () => {
  it('is refused above 256 KB', async () => {
    const form = 'application/x-www-form-urlencoded';

    expect((await send(`about_es=${'a'.repeat(256 * 1024)}`, form)).status).toBe(413);
    // In a field that nothing reads, which no limit of its own applies to.
    expect((await send(`other=${'a'.repeat(200 * 1024)}`, form)).status).toBe(303);
  });

  it.each(['text/plain', 'application/json', 'multipart/form-data; boundary=x'])(
    'is not read as %s',
    async (type) => {
      expect((await send('about_es=a', type)).status).toBe(415);
    },
  );
});

describe('an order that does not fit what is stored', () => {
  it.each(['/admin/series/order', '/admin/home/order'])('is said in words by %s', async (path) => {
    const response = await submit(path, { ids: ['7'] });

    expect(response.status).toBe(422);
    expect(textOf(await response.text())).toContain('Reload it and try again');
  });
});

describe('an upload that fails unexpectedly', () => {
  it.each([
    '/admin/series/1/photos/some-key',
    '/admin/photos/some-key/sizes/480',
    '/admin/photos/some-key/discard',
  ])('is answered in JSON at %s', async (path) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const broken = () => Promise.reject(new Error('R2 is down'));
    const services = adminServices();
    const admin = createAdmin({
      ...services,
      series: { ...services.series, findById: broken },
      store: { ...services.store, makeSize: broken, delete: broken },
    });

    const response = await admin.request(`${ORIGIN}${path}`, { method: 'POST', headers: SIGNED });

    expect(response.status).toBe(500);
    expect(await response.json()).toHaveProperty('error');
    error.mockRestore();
  });
});
