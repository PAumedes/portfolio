import type { SiteServices } from '../../src/web/site';

/** A site with an empty database behind it, unless told otherwise. */
export function services(overrides: Partial<SiteServices> = {}): SiteServices {
  return {
    databaseAnswers: () => Promise.resolve(true),
    series: {
      listPublished: () => Promise.resolve([]),
      listRack: () => Promise.resolve([]),
      listPublishedByPerson: () => Promise.resolve([]),
    },
    people: { findBySlug: () => Promise.resolve(null) },
    settings: {
      read: () => Promise.resolve({ about_es: '', about_en: '', email: '', instagram: '' }),
    },
    assets: {
      css: '/a.css',
      font: '/a.woff2',
      favicon: '/a.svg',
      blank: '/b.svg',
      touchIcon: '/t.png',
      manifest: '/m.webmanifest',
      rack: '/r.js',
      wall: '/w.js',
      photos: '/p.js',
    },
    origin: 'https://example.com',
    ...overrides,
  };
}
