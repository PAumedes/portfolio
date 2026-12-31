/** What the tests of the admin do on its pages. */
import type { Page } from '@playwright/test';
import sharp from 'sharp';

import { ADMIN } from './admin-server';
import { expect } from './fixtures';

/** A generated photo: a dark block on a flat backdrop. */
export async function picture(width: number, height: number, backdrop: string): Promise<Buffer> {
  const block = await sharp({
    create: { width: width / 2, height: height / 2, channels: 3, background: '#3a1f2b' },
  })
    .png()
    .toBuffer();
  return sharp({ create: { width, height, channels: 3, background: backdrop } })
    .composite([{ input: block }])
    .jpeg()
    .toBuffer();
}

/** The steps of an upload, which the script of the editor takes. */
export async function upload(page: Page, series: string, bytes: Buffer): Promise<void> {
  const post = async (address: string, options: { data?: Buffer } = {}) => {
    const response = await page.request.post(address, {
      headers: { Origin: ADMIN, ...(options.data && { 'Content-Type': 'image/jpeg' }) },
      ...options,
    });
    expect(response.ok(), address).toBe(true);
    return response;
  };
  const received = await post(`/admin/series/${series}/photos`, { data: bytes });
  const { key, widths } = (await received.json()) as { key: string; widths: number[] };
  for (const width of widths) await post(`/admin/photos/${key}/sizes/${width}`);
  await post(`/admin/series/${series}/photos/${key}`);
}

/**
 * Does `act` and waits for the page it leads to, loaded and with its script run. What the old page
 * shows, such as "Saved" over a form with nothing to save, can look like what the new one will.
 */
export async function toNewPage(page: Page, act: () => Promise<unknown>): Promise<void> {
  const loaded = page.waitForEvent('load');
  await act();
  await loaded;
}

/** Makes a draft and returns its id. */
export async function newSeries(page: Page, title: string, category?: string): Promise<string> {
  await page.goto('/admin');
  await page.getByRole('link', { name: 'New series' }).click();
  await page.getByLabel('Title in Spanish').fill(title);
  await page.getByLabel('Title in English').fill(title);
  if (category) await page.getByLabel('Category').selectOption(category);
  await page.getByRole('button', { name: 'Create the series' }).click();
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible();
  return new URL(page.url()).pathname.split('/').at(-1) ?? '';
}

/** Makes a draft with one generated upright photo, and opens its editor. */
export async function seriesWithPhoto(page: Page, title: string, photo?: Buffer): Promise<string> {
  const id = await newSeries(page, title);
  await upload(page, id, photo ?? (await picture(600, 900, '#f4d9e8')));
  await page.reload();
  return id;
}

/**
 * Waits for each frame of the page to hold its page. They are lazy, so what looks into them, as
 * axe does, would otherwise find them empty or not by chance.
 */
export async function framesLoaded(page: Page): Promise<void> {
  for (const frame of await page.locator('iframe').all()) {
    await frame.scrollIntoViewIfNeeded();
    await expect
      .poll(() =>
        frame.evaluate((node: HTMLIFrameElement) => {
          const inside = node.contentDocument;
          return inside?.readyState === 'complete' && inside.querySelector('main') !== null;
        }),
      )
      .toBe(true);
  }
}

/** Brings one of the parts of the editor into sight. */
export async function openPart(
  page: Page,
  name: 'Photos' | 'Look' | 'Credits' | 'Details',
): Promise<void> {
  await page.getByRole('tab', { name }).click();
}
