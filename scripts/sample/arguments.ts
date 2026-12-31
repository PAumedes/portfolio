import { fail, ok, type Result } from '../../src/domain/result';

export interface Arguments {
  /** A folder with manifest.json and JPEGs; null for the built-in sample. */
  readonly folder: string | null;
  /** Where Wrangler keeps the local database and files. */
  readonly state: string;
  /** The series that opens the rack instead of the first, to look at its opening. */
  readonly first: string | null;
  /** Where else to leave a copy of what was loaded, without loading it again. */
  readonly copies: readonly Copy[];
}

export interface Copy {
  readonly directory: string;
  /** The series that opens the rack of this copy; null to leave it as loaded. */
  readonly first: string | null;
}

const USAGE = [
  'Usage: npm run sample -- [folder] [--persist-to directory] [--first series]',
  '[--copy directory] [--copy-opening series directory]',
].join(' ');

/**
 * The sample only ever fills the local database and bucket, so no option that Wrangler would
 * understand is passed on.
 */
export function parseArguments(args: readonly string[]): Result<Arguments> {
  let folder: string | null = null;
  let state = '.wrangler/state';
  let first: string | null = null;
  const copies: Copy[] = [];
  const rest = [...args];
  for (let argument = rest.shift(); argument !== undefined; argument = rest.shift()) {
    if (argument === '--persist-to') {
      const directory = rest.shift();
      if (directory === undefined) return fail(USAGE);
      state = directory;
    } else if (argument === '--first') {
      const slug = rest.shift();
      if (slug === undefined) return fail(USAGE);
      first = slug;
    } else if (argument === '--copy') {
      const directory = rest.shift();
      if (directory === undefined) return fail(USAGE);
      copies.push({ directory, first: null });
    } else if (argument === '--copy-opening') {
      const [slug, directory] = rest.splice(0, 2);
      if (slug === undefined || directory === undefined) return fail(USAGE);
      copies.push({ directory, first: slug });
    } else if (argument.startsWith('-')) {
      return fail(`"${argument}" is not accepted: the sample is local only. ${USAGE}`);
    } else if (folder === null) {
      folder = argument;
    } else {
      return fail(USAGE);
    }
  }
  return ok({ folder, state, first, copies });
}
