import { parseColour, type Colour } from '../../src/domain/colour';
import { flatPaper } from '../../src/domain/paper';
import { createPerson, type Person } from '../../src/domain/person';
import type { PhotoInput } from '../../src/domain/photo';
import type { SeriesInput } from '../../src/domain/series';
import { valueOf } from './result';

export const colour = (hex: string): Colour => valueOf(parseColour(hex));

export function seriesInput(overrides: Partial<SeriesInput> = {}): SeriesInput {
  return {
    title: { es: 'Lila', en: 'Lilac' },
    category: 'beauty',
    paper: flatPaper(colour('#fde9fb')),
    ink: colour('#a3125f'),
    layout: 'single',
    ...overrides,
  };
}

export function photoInput(overrides: Partial<PhotoInput> = {}): PhotoInput {
  return {
    storageKey: 'photos/invented-1',
    width: 2000,
    height: 3000,
    alt: { es: 'Retrato inventado', en: 'Invented portrait' },
    ...overrides,
  };
}

export function person(name: string, url?: string): Person {
  return valueOf(createPerson(url === undefined ? { name } : { name, url }));
}
