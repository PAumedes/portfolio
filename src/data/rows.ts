import { parseColour } from '../domain/colour';
import { parseRole, type Credit } from '../domain/credits';
import { parsePaper } from '../domain/paper';
import { createPerson, type Person } from '../domain/person';
import { createPhoto, type Photo } from '../domain/photo';
import { createSeries, type Series } from '../domain/series';
import { intact } from './corrupt';

export type Stored<T> = T & { readonly id: number };

export type StoredPerson = Stored<Person>;

export interface PersonRow {
  id: number;
  name: string;
  slug: string;
  url: string | null;
}

export function toPerson({ id, ...row }: PersonRow): StoredPerson {
  return { id, ...intact(createPerson(row), `person "${row.slug}"`) };
}

export type StoredPhoto = Stored<Photo>;

export type StoredSeries = Stored<Series> & {
  readonly photos: readonly StoredPhoto[];
  readonly credits: readonly Credit<StoredPerson>[];
  /** When it, its photos or its credits last changed, as `YYYY-MM-DD HH:MM:SS` in UTC. */
  readonly updatedAt: string;
};

export interface SeriesRow {
  id: number;
  slug: string;
  title_es: string;
  title_en: string;
  category: string;
  publication: string | null;
  paper: string;
  ink: string;
  layout: string;
  feather: number;
  home_position: number | null;
  published: number;
  updated_at: string;
}

export interface PhotoRow {
  id: number;
  series_id: number;
  storage_key: string;
  width: number;
  height: number;
  alt_es: string;
  alt_en: string;
  starts_developed: number;
  title_es: string | null;
  title_en: string | null;
  paper: string | null;
  ink: string | null;
  focus_x: number;
  focus_y: number;
  home_position: number | null;
  on_phone: number;
}

export type CreditRow = PersonRow & { series_id: number; role: string };

export function toSeries(row: SeriesRow): Stored<Series> {
  const record = `series "${row.slug}"`;
  const series = createSeries({
    slug: row.slug,
    title: { es: row.title_es, en: row.title_en },
    category: row.category,
    publication: row.publication,
    paper: intact(parsePaper(row.paper), record),
    ink: intact(parseColour(row.ink), record),
    layout: row.layout,
    feather: row.feather,
    homePosition: row.home_position,
    published: row.published === 1,
  });
  return { id: row.id, ...intact(series, record) };
}

export function toPhoto(row: PhotoRow, seriesSlug: string): StoredPhoto {
  const record = `series "${seriesSlug}", photo ${row.id}`;
  const { title_es: es, title_en: en } = row;
  const photo = createPhoto({
    storageKey: row.storage_key,
    width: row.width,
    height: row.height,
    alt: { es: row.alt_es, en: row.alt_en },
    startsDeveloped: row.starts_developed === 1,
    title: es !== null && en !== null ? { es, en } : null,
    paper: row.paper === null ? null : intact(parsePaper(row.paper), record),
    ink: row.ink === null ? null : intact(parseColour(row.ink), record),
    focus: { x: row.focus_x, y: row.focus_y },
    homePosition: row.home_position,
    onPhone: row.on_phone === 1,
  });
  return { id: row.id, ...intact(photo, record) };
}

export function toCredit(row: CreditRow, seriesSlug: string): Credit<StoredPerson> {
  return {
    role: intact(parseRole(row.role), `series "${seriesSlug}", credit`),
    person: toPerson({ id: row.id, name: row.name, slug: row.slug, url: row.url }),
  };
}
