import { test as base, expect, type Locator, type Page } from '@playwright/test';

export const SIZES = [
  { width: 1280, height: 680 },
  { width: 1440, height: 900 },
  { width: 1920, height: 1080 },
  { width: 390, height: 844 },
  { width: 360, height: 640 },
  { width: 820, height: 1180 },
  // Phones on their side: one narrow, one wide, both too short for the stage to fit.
  { width: 568, height: 320 },
  { width: 844, height: 390 },
];

/** The screens that show one photo under its title. */
export const isUpright = ({ width, height }: { width: number; height: number }) =>
  width <= 600 || height >= width;

export const PHONE = { width: 390, height: 844 };

export const PAGES = [
  '/',
  '/work',
  '/series/lila',
  '/series/menta-y-manteca',
  '/series/sastreria',
  '/series/ciudad',
  '/series/gloss',
  '/people/invented-model-one',
  '/about',
  '/en/',
  '/en/work',
  '/en/series/ciudad',
  '/en/people/invented-stylist',
  '/en/about',
];

/** Every test also fails on a console error or a broken Content-Security-Policy. */
export const test = base.extend<{ problems: string[] }>({
  problems: [
    async ({ context }, use) => {
      const problems: string[] = [];
      await context.exposeFunction('reportViolation', (what: string) => problems.push(what));
      await context.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) => {
          const report = (window as unknown as { reportViolation: (what: string) => void })
            .reportViolation;
          report(`CSP ${event.violatedDirective}: ${event.blockedURI}`);
        });
      });
      context.on('console', (message) => {
        if (message.type() === 'error') problems.push(message.text());
      });
      context.on('weberror', (error) => problems.push(error.error().message));
      await use(problems);
      expect(problems).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * On a test that needs a mouse, or what a phone keeps in its menu: the iPhone project leaves it
 * out (playwright.config.ts).
 */
export const DESKTOP_ONLY = { tag: '@desktop' };

/** On a test of forced colours, which WebKit does not have: its projects leave it out. */
export const FORCED_COLOURS = { tag: '@forced-colors' };

export const roll = (page: Page, slug: string): Locator => page.locator(`[data-roll="${slug}"]`);

export const scene = (page: Page, slug: string): Locator => page.locator(`[data-scene="${slug}"]`);

export const opacity = (element: Locator): Promise<number> =>
  element.evaluate((node) => Number(getComputedStyle(node).opacity));

/** Waits until nothing on the page is animating. */
export const settled = (page: Page): Promise<unknown> =>
  page.waitForFunction(() =>
    document.getAnimations().every((animation) => animation.playState === 'finished'),
  );
