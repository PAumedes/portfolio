/**
 * What the editor's one form says of a series: what of it differs from what is stored, what
 * cannot be read, and the series as it would be. The save and the preview read a form alike.
 * What a form does not send is not touched, and what is as stored is never refused.
 */
import { parseColour } from './colour';
import { resolveCredits, rowsOfCredits, type CreditProblem, type CreditRow } from './credit-rows';
import { ROLES, type Credit } from './credits';
import { charactersIn, MOST_CHARACTERS } from './limits';
import { openingPhotos, OPENING_ROOM } from './opening';
import { NEUTRAL, NEW_LAYOUT } from './own-look';
import { serialisePaper } from './paper';
import { paperFromFields, type Fields } from './paper-fields';
import { cleanName, type Person } from './person';
import type { Photo } from './photo';
import {
  CATEGORIES,
  DEFAULT_FEATHER,
  LAYOUTS,
  MAXIMUM_FEATHER,
  type Category,
  type Layout,
  type Series,
} from './series';
import { parseSlug, slugFromName } from './slug';
import { optionalText } from './text';

export interface FormFields extends Fields {
  getAll(name: string): string[];
}

export interface Editable<P extends Person = Person> extends Series {
  /** In series page order. */
  readonly photos: readonly (Photo & { readonly id: number })[];
  readonly credits: readonly Credit<P>[];
}

export type DraftProblem = { readonly field: string } & (
  | { readonly kind: 'title' | 'unsluggable' | 'slug' | 'choice' }
  | { readonly kind: 'colour' | 'positions' | 'feather' }
  | { readonly kind: 'tooLong'; readonly most: number; readonly length: number }
  | { readonly kind: 'credit'; readonly credit: CreditProblem }
);

type Columns = Pick<
  Series,
  'slug' | 'title' | 'category' | 'publication' | 'paper' | 'ink' | 'layout' | 'feather'
>;

/** What to change of a series. Each part that is absent stays as stored. */
export interface Edit {
  readonly series: Partial<Columns>;
  /** To give it a place on the home page, or to take it out. */
  readonly onHome?: boolean;
  /** Every photo, in its new order. */
  readonly order?: readonly number[];
  /** The photos it opens with, in the order they do. */
  readonly openings?: readonly number[];
  /** The photo chosen for phones; null to leave it to them. */
  readonly onPhone?: number | null;
  /** The rows of the credits, which replace all there are. */
  readonly rows?: readonly CreditRow[];
}

type Changes = { -readonly [Key in keyof Columns]?: Columns[Key] };

/** Where a reader of one part puts what it finds. */
interface Reading {
  readonly stored: Editable;
  readonly fields: FormFields;
  readonly changes: Changes;
  readonly problems: DraftProblem[];
}

/** Adds a problem if `text` is above `most` characters; says whether it was not. */
function short(reading: Reading, field: string, text: string, most: number): boolean {
  const length = charactersIn(text);
  if (length <= most) return true;
  reading.problems.push({ field, kind: 'tooLong', most, length });
  return false;
}

/** The typed titles: the English one is the Spanish one unless another is asked for. */
function typedTitles({ stored, fields }: Reading) {
  const es = fields.get('title_es')?.trim() ?? stored.title.es;
  const asked = fields.getAll('own_en');
  const own = asked.length === 0 || asked.includes('1');
  const en = own ? (fields.get('title_en')?.trim() ?? stored.title.en) : es;
  return { es, en };
}

function readTitle(reading: Reading): void {
  const { stored, fields, changes, problems } = reading;
  if (!fields.has('title_es')) return;
  const title = typedTitles(reading);
  let readable = true;
  for (const language of ['es', 'en'] as const) {
    const [field, text] = [`title_${language}`, title[language]];
    if (text === stored.title[language]) continue;
    // Unticked, a problem of the English title is that of the Spanish one, said once.
    if (language === 'en' && text === title.es && !readable) continue;
    if (!text) problems.push({ field, kind: 'title' });
    else if (language === 'es' && !slugFromName(text).ok) {
      problems.push({ field, kind: 'unsluggable' });
    } else if (short(reading, field, text, MOST_CHARACTERS.title)) continue;
    readable = false;
  }
  const differs = title.es !== stored.title.es || title.en !== stored.title.en;
  if (readable && differs) changes.title = title;
}

/** An address left empty is made from the Spanish title. */
function readSlug(reading: Reading): void {
  const { fields, stored, changes, problems } = reading;
  const typed = fields.get('slug')?.trim();
  if (typed === undefined || typed === stored.slug) return;
  const title = fields.get('title_es')?.trim() || stored.title.es;
  const slug = typed ? parseSlug(typed) : slugFromName(title);
  if (!slug.ok) {
    // A title that makes no address is said beside the title.
    if (typed) problems.push({ field: 'slug', kind: 'slug' });
  } else if (slug.value !== stored.slug) changes.slug = slug.value;
}

function readCategory({ fields, stored, changes, problems }: Reading): void {
  const typed = fields.get('category');
  if (typed === null || typed === stored.category) return;
  if ((CATEGORIES as readonly string[]).includes(typed)) changes.category = typed as Category;
  else problems.push({ field: 'category', kind: 'choice' });
}

function readPublication(reading: Reading): void {
  const { fields, stored, changes } = reading;
  const typed = fields.get('publication');
  if (typed === null) return;
  const publication = optionalText(typed);
  if (publication === stored.publication) return;
  if (short(reading, 'publication', publication ?? '', MOST_CHARACTERS.publication)) {
    changes.publication = publication;
  }
}

/**
 * Whether a choice of the look is one to write. A form loaded before the series had a look says
 * so with `look_new`: what is still as a new series has it was not chosen, and what the series
 * has taken from its photos meanwhile stays.
 */
const chosen = (fields: FormFields, differs: boolean, untouched: boolean): boolean =>
  differs && !(untouched && fields.has('look_new'));

function readLayout({ fields, stored, changes, problems }: Reading): void {
  const typed = fields.get('layout');
  if (typed === null) return;
  if (!(LAYOUTS as readonly string[]).includes(typed)) {
    problems.push({ field: 'layout', kind: 'choice' });
  } else if (chosen(fields, typed !== stored.layout, typed === NEW_LAYOUT)) {
    changes.layout = typed as Layout;
  }
}

const PAPER_PROBLEMS = { direction: 'choice', colour: 'colour', positions: 'positions' } as const;

function readPaper({ fields, stored, changes, problems }: Reading): void {
  if (!fields.has('colour0')) return;
  const paper = paperFromFields(fields);
  if (!paper.ok) {
    problems.push({ field: paper.field, kind: PAPER_PROBLEMS[paper.problem] });
    return;
  }
  const typed = serialisePaper(paper.value);
  const differs = typed !== serialisePaper(stored.paper);
  if (chosen(fields, differs, typed === serialisePaper(NEUTRAL.paper))) changes.paper = paper.value;
}

function readInk({ fields, stored, changes, problems }: Reading): void {
  const typed = fields.get('ink');
  if (typed === null) return;
  const ink = parseColour(typed);
  if (!ink.ok) problems.push({ field: 'ink', kind: 'colour' });
  else if (chosen(fields, ink.value !== stored.ink, ink.value === NEUTRAL.ink)) {
    changes.ink = ink.value;
  }
}

function readFeather({ fields, stored, changes, problems }: Reading): void {
  const typed = fields.get('feather')?.trim();
  if (typed === undefined) return;
  const feather = Number(typed);
  if (!/^\d+$/.test(typed) || feather > MAXIMUM_FEATHER) {
    problems.push({ field: 'feather', kind: 'feather' });
  } else if (chosen(fields, feather !== stored.feather, feather === DEFAULT_FEATHER)) {
    changes.feather = feather;
  }
}

/** The place on the home page: the box, and beside it a field that says the box was there. */
function readHome({ fields, stored }: Reading): Pick<Edit, 'onHome'> {
  const sent = fields.getAll('home');
  const ticked = sent.includes('1');
  return sent.length > 0 && ticked !== (stored.homePosition !== null) ? { onHome: ticked } : {};
}

/** The ids of a list that are photos of the series, each once. */
function known(series: Editable, ids: readonly string[]): number[] {
  const theirs = new Set(series.photos.map(({ id }) => id));
  return [...new Set(ids.map(Number))].filter((id) => theirs.has(id));
}

const sameList = (a: readonly number[], b: readonly number[]) =>
  a.length === b.length && a.every((one, at) => b[at] === one);

/** Those the form does not know, added since it was loaded, stay at the end. */
function orderOf(stored: Editable, sent: readonly number[]): number[] {
  const rest = stored.photos.map(({ id }) => id).filter((id) => !sent.includes(id));
  return [...sent, ...rest];
}

function readOrder({ fields, stored }: Reading): Pick<Edit, 'order'> {
  const order = orderOf(stored, known(stored, fields.getAll('photo')));
  const before = stored.photos.map(({ id }) => id);
  return sameList(order, before) ? {} : { order };
}

/**
 * The photos it opens with, from the boxes ticked and, where the script has taps to tell, the
 * order of those. Beside the script, nothing without a tap: its boxes may lag behind what opens by
 * itself. Without it, nothing while they are what opens by itself.
 */
function readOpenings(reading: Reading): Pick<Edit, 'openings'> {
  const { stored, fields, changes } = reading;
  const sheet = known(stored, fields.getAll('photo'));
  const byId = new Map(stored.photos.map((photo) => [photo.id, photo]));
  const onSheet = sheet.flatMap((id) => byId.get(id) ?? []);
  const inStoredOrder = stored.photos.filter(({ id }) => sheet.includes(id));
  const layout = changes.layout ?? stored.layout;
  const byItself = (shown: Layout, photos: Editable['photos']) =>
    openingPhotos(shown, photos).map(({ id }) => id);
  const loaded = byItself(stored.layout, inStoredOrder);
  const ticked = known(stored, fields.getAll('opens')).filter((id) => sheet.includes(id));
  const tapped = known(stored, (fields.get('openingOrder') ?? '').split(','));

  const ticks = (ids: readonly number[]) =>
    ticked.length === ids.length && ticked.every((id) => ids.includes(id));
  const room = OPENING_ROOM[layout];
  const marked = stored.photos.filter((photo) => photo.homePosition !== null);
  const before = openingPhotos(stored.layout, marked).map(({ id }) => id);
  // The script tells of every tap: with none told, what its boxes show was chosen by nobody.
  const told = fields.get('tapsTold') === '1';
  const untouched =
    tapped.length === 0 && (told || ticks(loaded) || ticks(byItself(layout, onSheet)));
  // A layout chosen with less room lets go of what no longer fits.
  if (untouched || ticked.length === 0) {
    return changes.layout && before.length > room ? { openings: before.slice(0, room) } : {};
  }

  const base = tapped.length > 0 ? tapped : loaded;
  const kept = base.filter((id) => ticked.includes(id));
  const added = sheet.filter((id) => ticked.includes(id) && !base.includes(id));
  let openings = [...kept, ...added];
  // Without the script nothing let go of the oldest as the others were ticked.
  if (tapped.length === 0 && added.length > 0) openings = openings.slice(-room);
  openings = openings.slice(0, room);
  return sameList(openings, before) ? {} : { openings };
}

/** The photo chosen for phones: its id, or empty for none. A form that does not say keeps it. */
function readOnPhone({ fields, stored }: Reading): Pick<Edit, 'onPhone'> {
  const typed = fields.get('onPhone');
  if (typed === null) return {};
  const onPhone = typed === '' ? null : known(stored, [typed])[0];
  const before = stored.photos.find((photo) => photo.onPhone)?.id ?? null;
  return onPhone === undefined || onPhone === before ? {} : { onPhone };
}

const comparable = (rows: readonly CreditRow[]) =>
  JSON.stringify(
    rows
      .filter(({ name }) => name.trim())
      .map(({ name, roles }) => [
        cleanName(name),
        [...ROLES.filter((role) => roles.includes(role)), ...roles.filter(isNoRole)],
      ]),
  );
const isNoRole = (role: string) => !(ROLES as readonly string[]).includes(role);

/**
 * The rows of the credits as typed. Each sends its number, which its ticked roles are named
 * after.
 */
export function typedRows(fields: FormFields): CreditRow[] {
  const numbers = fields.getAll('row');
  return fields.getAll('name').map((name, at) => ({
    name,
    roles: fields.getAll(`roles-${numbers[at] ?? at}`),
  }));
}

function readRows({ fields, stored, problems }: Reading): Pick<Edit, 'rows'> {
  if (!fields.has('credits') && !fields.has('name')) return {};
  const rows = typedRows(fields);
  if (comparable(rows) === comparable(rowsOfCredits(stored.credits))) return {};
  const resolved = resolveCredits(
    rows,
    stored.credits.map(({ person }) => person),
  );
  if (resolved.ok) return { rows };
  problems.push({ field: `credit:${resolved.row}`, kind: 'credit', credit: resolved.problem });
  return {};
}

export function readDraft(
  stored: Editable,
  fields: FormFields,
): { readonly edit: Edit; readonly problems: readonly DraftProblem[] } {
  const reading: Reading = { stored, fields, changes: {}, problems: [] };
  for (const read of [
    readTitle,
    readSlug,
    readCategory,
    readPublication,
    readLayout,
    readPaper,
    readInk,
    readFeather,
  ]) {
    read(reading);
  }
  const edit: Edit = {
    series: reading.changes,
    ...readHome(reading),
    ...readOrder(reading),
    ...readOpenings(reading),
    ...readOnPhone(reading),
    ...readRows(reading),
  };
  return { edit, problems: reading.problems };
}

/** The credits of these rows, leaving out each row that cannot be read yet. */
function creditsOf<P extends Person>(
  rows: readonly CreditRow[],
  people: readonly P[],
): Credit<P | Person>[] {
  const readable = rows.reduce<CreditRow[]>(
    (kept, row) => (resolveCredits([...kept, row], people).ok ? [...kept, row] : kept),
    [],
  );
  const resolved = resolveCredits(readable, people);
  if (!resolved.ok) return [];
  const bySlug = new Map([...people, ...resolved.newPeople].map((one) => [one.slug, one]));
  return resolved.credits.flatMap(({ role, slug }) => {
    const person = bySlug.get(slug);
    return person ? [{ role, person }] : [];
  });
}

function photosOf<S extends Editable>(stored: S, edit: Edit): S['photos'] {
  const { order, openings, onPhone } = edit;
  const byId = new Map(stored.photos.map((photo) => [photo.id, photo]));
  const ordered = order
    ? order.flatMap((id) => byId.get(id) ?? [])
    : (stored.photos as S['photos']);
  const opened = openings
    ? ordered.map((photo) => {
        const place = openings.indexOf(photo.id);
        return { ...photo, homePosition: place < 0 ? null : place };
      })
    : ordered;
  if (onPhone === undefined) return opened;
  return opened.map((photo) => ({ ...photo, onPhone: photo.id === onPhone }));
}

/** A place after every other, for a series that is to be given the last one. */
const LAST = Number.MAX_SAFE_INTEGER;

/** The series as `edit` would leave it, for showing alone: nothing is written from it. */
export function applyEdit<P extends Person, S extends Editable<P>>(
  stored: S,
  edit: Edit,
  people: readonly P[],
): Omit<S, 'credits'> & { readonly credits: readonly Credit<P | Person>[] } {
  const { onHome, rows } = edit;
  const home = onHome === undefined ? {} : { homePosition: onHome ? LAST : null };
  return {
    ...stored,
    ...edit.series,
    ...home,
    photos: photosOf(stored, edit),
    credits: rows ? creditsOf(rows, people) : stored.credits,
  };
}
