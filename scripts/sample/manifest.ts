/**
 * The shape of a sample: `manifest.json` in a folder of the owner's photos, or the built-in one.
 * See README.md. The domain rules decide what is valid.
 */
import { parseColour, type Colour } from '../../src/domain/colour';
import { parseRole, type Role } from '../../src/domain/credits';
import { flatPaper, parsePaper, type Paper } from '../../src/domain/paper';
import { createPerson, type Person } from '../../src/domain/person';
import { createPhoto, type PhotoInput } from '../../src/domain/photo';
import { fail, ok, type Result } from '../../src/domain/result';
import { createSeries, type Series } from '../../src/domain/series';
import { SETTING_KEYS, type Settings } from '../../src/domain/settings';

export interface SamplePhoto {
  readonly file: string;
  /** Everything but what comes from the file itself. */
  readonly details: Omit<PhotoInput, 'storageKey' | 'width' | 'height'>;
  /** Known beforehand only for generated images. */
  readonly size: { readonly width: number; readonly height: number } | null;
}

export interface SampleSeries {
  readonly series: Series;
  readonly credits: readonly { readonly name: string; readonly role: Role }[];
  readonly photos: readonly SamplePhoto[];
}

export interface Sample {
  readonly people: readonly Person[];
  readonly series: readonly SampleSeries[];
  readonly settings: Partial<Settings>;
}

/** A name in the folder itself, nothing above or below it. */
const FILE = /^[^/\\]+\.jpe?g$/i;

/** The same sample with the series at `slug` first in the rack, and the rest as they were. */
export function openingWith(sample: Sample, slug: string): Result<Sample> {
  const chosen = sample.series.find(({ series }) => series.slug === slug);
  if (!chosen || chosen.series.homePosition === null) {
    return fail(`There is no series "${slug}" in the rack`);
  }
  const rack = sample.series.filter((one) => one.series.homePosition !== null && one !== chosen);
  const places = new Map([chosen, ...rack].map((one, place) => [one, place]));
  return ok({
    ...sample,
    series: sample.series.map((one) => ({
      ...one,
      series: { ...one.series, homePosition: places.get(one) ?? null },
    })),
  });
}

/** Thrown while reading, and returned as a failed result by `parseManifest`. */
class Invalid extends Error {}

export function parseManifest(data: unknown): Result<Sample> {
  try {
    return ok(readSample(data));
  } catch (error) {
    if (error instanceof Invalid) return fail(error.message);
    throw error;
  }
}

function readSample(data: unknown): Sample {
  const manifest = record(data, 'manifest');
  const listed = list(manifest.people ?? [], 'manifest people').map((item) => {
    const { name, url } = record(item, 'manifest people');
    return { name: text(name, 'manifest people'), url: optional(url) };
  });
  let rackPlace = 0;
  const series = list(manifest.series, 'manifest series').map((item, index) => {
    const where = `series ${index + 1}`;
    const entry = record(item, where);
    const inRack = entry.rack !== false && entry.published !== false;
    return readSeries(entry, inRack ? rackPlace++ : null, where);
  });

  const addresses = new Map(listed.map(({ name, url }) => [name, url]));
  const names = new Set(series.flatMap((one) => one.credits.map(({ name }) => name)));
  const people = [...names].map((name) =>
    must(createPerson({ name, url: addresses.get(name) ?? null }), 'manifest people'),
  );
  refuseRepeats(series, people);
  return { people, series, settings: readSettings(manifest.settings ?? {}) };
}

/**
 * What the database keeps unique, checked here because loading starts by clearing it: finding
 * out halfway would leave it half filled.
 */
function refuseRepeats(series: readonly SampleSeries[], people: readonly Person[]): void {
  const once = (values: readonly (string | number)[], complaint: string) => {
    const repeated = values.find((value, index) => values.indexOf(value) !== index);
    if (repeated !== undefined) throw new Invalid(`${complaint}: ${repeated}`);
  };
  once(
    series.map((one) => one.series.slug),
    'manifest series: the same address twice',
  );
  once(
    people.map((person) => person.slug),
    'manifest people: the same address for two names',
  );
  for (const [index, one] of series.entries()) {
    const where = `series ${index + 1}`;
    once(
      one.credits.map(({ name, role }) => `${name} as ${role}`),
      `${where}: a credit given twice`,
    );
    once(
      one.photos.flatMap(({ details }) => details.homePosition ?? []),
      `${where}: the same opening place twice`,
    );
  }
}

function readSeries(
  entry: Record<string, unknown>,
  homePosition: number | null,
  where: string,
): SampleSeries {
  const series = createSeries({
    title: localised(entry.title, where),
    category: text(entry.category, `${where} category`),
    publication: optional(entry.publication),
    paper: readPaper(entry.paper, where),
    ink: readInk(entry.ink, where),
    layout: text(entry.layout, `${where} layout`),
    published: entry.published !== false,
    homePosition,
  });
  return {
    series: must(series, where),
    credits: list(entry.credits ?? [], `${where} credits`).map((item) => {
      const { person, role } = record(item, `${where} credits`);
      return {
        name: text(person, `${where} credits`).trim(),
        role: must(parseRole(text(role, `${where} credits`)), where),
      };
    }),
    photos: list(entry.photos, `${where} photos`).map((item, index) =>
      readPhoto(item, `${where}, photo ${index + 1}`),
    ),
  };
}

function readPhoto(data: unknown, where: string): SamplePhoto {
  const entry = record(data, where);
  const file = text(entry.file, `${where} file`);
  if (!FILE.test(file)) throw new Invalid(`${where}: "${file}" is not a JPEG in the folder`);
  const focus = entry.focus === undefined ? undefined : record(entry.focus, where);
  const details = {
    alt: localised(entry.alt, where),
    startsDeveloped: entry.developed === true,
    title: entry.title === undefined ? null : localised(entry.title, where),
    paper: entry.paper === undefined ? null : readPaper(entry.paper, where),
    ink: entry.ink === undefined ? null : readInk(entry.ink, where),
    homePosition: typeof entry.home === 'number' ? entry.home : null,
    ...(focus && { focus: { x: Number(focus.x), y: Number(focus.y) } }),
  };
  const { width, height } = entry;
  const size = typeof width === 'number' && typeof height === 'number' ? { width, height } : null;
  // The rules of a photo are checked now, before anything is cleared.
  must(createPhoto({ ...details, storageKey: file, width: 1, height: 1 }), where);
  return { file, details, size };
}

/** A colour for a flat paper, or a direction with stops. */
function readPaper(data: unknown, where: string): Paper {
  if (typeof data === 'string') return flatPaper(readInk(data, where));
  return must(parsePaper(JSON.stringify(data ?? null)), `${where} paper`);
}

function readInk(data: unknown, where: string): Colour {
  return must(parseColour(text(data, `${where} colour`)), where);
}

function readSettings(data: unknown): Partial<Settings> {
  const given = record(data, 'manifest settings');
  return Object.fromEntries(
    SETTING_KEYS.flatMap((key) =>
      given[key] === undefined ? [] : [[key, text(given[key], 'manifest settings')]],
    ),
  );
}

function must<T>(result: Result<T>, where: string): T {
  if (!result.ok) throw new Invalid(`${where}: ${result.error}`);
  return result.value;
}

function record(data: unknown, where: string): Record<string, unknown> {
  if (typeof data !== 'object' || data === null || Array.isArray(data)) {
    throw new Invalid(`${where}: expected an object`);
  }
  return data as Record<string, unknown>;
}

function list(data: unknown, where: string): unknown[] {
  if (!Array.isArray(data)) throw new Invalid(`${where}: expected a list`);
  return data as unknown[];
}

function text(data: unknown, where: string): string {
  if (typeof data !== 'string') throw new Invalid(`${where}: expected text`);
  return data;
}

function optional(data: unknown): string | null {
  return typeof data === 'string' ? data : null;
}

function localised(data: unknown, where: string) {
  const { es, en } = record(data, where);
  return { es: text(es, where), en: text(en, where) };
}
