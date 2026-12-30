/** Dragging the items of a list into order, as the tests of the admin do it. */
import type { Locator, Page } from '@playwright/test';

import { expect } from './fixtures';

export const centre = async (item: Locator) => {
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  if (!box) throw new Error('Nothing to take hold of');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
};

export const ids = (page: Page) =>
  page
    .locator('[data-reorder] > li')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-item') ?? ''));

export async function drag(page: Page, from: number, to: number): Promise<void> {
  // A photo of the editor is taken hold of by itself, and not by the link to its page.
  const items = page.locator('[data-reorder] > li :is([data-handle], a:not(.edit))');
  const [start, end] = [await centre(items.nth(from)), await centre(items.nth(to))];
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
}

/** Drags the first item onto the second, and sees that the new order stays. */
export async function firstPastSecond(page: Page): Promise<void> {
  const before = await ids(page);
  const address = page.url();
  const saved = page.waitForResponse(/\/order$/);

  await drag(page, 0, 1);

  expect((await saved).status()).toBe(200);
  await expect(page.getByRole('status').filter({ hasText: 'Saved' })).toBeVisible();
  const after = [before[1], before[0], ...before.slice(2)];
  expect(await ids(page)).toEqual(after);
  // The drag did not follow the link it began on.
  expect(page.url()).toBe(address);
  await page.reload();
  expect(await ids(page)).toEqual(after);
}
