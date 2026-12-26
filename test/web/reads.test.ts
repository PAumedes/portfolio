/** The database is far from the visitors, so what a page reads, it reads at once. */
import { env } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { peopleRepository } from '../../src/data/people';
import { photoRepository } from '../../src/data/photos';
import { seriesRepository } from '../../src/data/series';
import { settingsRepository } from '../../src/data/settings';
import { createSite, type SiteServices } from '../../src/web/site';
import { person, photo, series } from '../support/builders';
import { freshDatabase } from '../support/database';
import { valueOf } from '../support/result';
import { services } from '../support/services';

/** Services whose reads do not answer until all those a page needs have been asked. */
function readingTogether(expected: number): SiteServices {
  let asked = 0;
  let open: () => void = () => undefined;
  const all = new Promise<void>((resolve) => (open = resolve));
  const held = async <T>(value: T): Promise<T> => {
    if (++asked === expected) open();
    await all;
    return value;
  };
  const nothing = services();
  return services({
    series: {
      listPublished: () => held([]),
      listRack: () => held([]),
      listPublishedByPerson: () => held([]),
    },
    people: { findBySlug: () => held(null) },
    settings: { read: async () => held(await nothing.settings.read()) },
  });
}

describe('the reads of a page', () => {
  it.each([
    ['/', 2],
    ['/work', 2],
    ['/series/lila', 2],
    ['/people/someone', 3],
    ['/about', 1],
  ])(
    'of %s are asked together',
    async (path, reads) => {
      const response = await createSite(readingTogether(reads)).request(path);

      expect(response.status).toBeLessThan(500);
    },
    2000,
  );
});

/** The database, counting the trips made to it: a statement or a whole batch is one. */
function counting(db: D1Database) {
  const trips = { count: 0 };
  const real = new WeakMap<object, D1PreparedStatement>();
  const counted = (statement: D1PreparedStatement): D1PreparedStatement => {
    const proxy = new Proxy(statement, {
      get(target, name) {
        const member = Reflect.get(target, name) as unknown;
        if (typeof member !== 'function') return member;
        return (...values: unknown[]) => {
          if (name === 'bind') return counted(target.bind(...values));
          trips.count++;
          return Reflect.apply(member, target, values) as unknown;
        };
      },
    });
    real.set(proxy, statement);
    return proxy;
  };
  const database = {
    prepare: (sql: string) => counted(db.prepare(sql)),
    batch: (statements: D1PreparedStatement[]) => {
      trips.count++;
      return db.batch(statements.map((one) => real.get(one) ?? one));
    },
  } as unknown as D1Database;
  return { trips, database };
}

function siteOn(db: D1Database) {
  return createSite(
    services({
      series: seriesRepository(db),
      people: peopleRepository(db),
      settings: settingsRepository(db),
    }),
  );
}

describe('the trips to the database of a page', () => {
  beforeEach(async () => {
    await freshDatabase();
    const all = seriesRepository(env.DB);
    const them = valueOf(await peopleRepository(env.DB).create(person('Someone')));
    for (const name of ['Lila', 'Gris']) {
      const id = valueOf(await all.create(series(name, { published: true, homePosition: 0 })));
      valueOf(await photoRepository(env.DB).add(id, photo(name)));
      valueOf(await all.setCredits(id, [{ personId: them, role: 'model' }]));
    }
  });

  it.each([
    ['/', 2],
    ['/work', 2],
    ['/series/lila', 2],
    ['/people/someone', 3],
    ['/about', 1],
  ])('of %s are %i, however many series there are', async (path, expected) => {
    const { trips, database } = counting(env.DB);

    const response = await siteOn(database).request(path);
    await response.text();

    expect(response.status).toBe(200);
    expect(trips.count).toBe(expected);
  });
});
