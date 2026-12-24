import { fail, ok, type Result } from '../../src/domain/result';

export interface Arguments {
  /** A folder with manifest.json and JPEGs; null for the built-in sample. */
  readonly folder: string | null;
  /** Where Wrangler keeps the local database and files. */
  readonly state: string;
}

const USAGE = 'Usage: npm run sample -- [folder] [--persist-to directory]';

/**
 * The sample only ever fills the local database and bucket, so no option that Wrangler would
 * understand is passed on.
 */
export function parseArguments(args: readonly string[]): Result<Arguments> {
  let folder: string | null = null;
  let state = '.wrangler/state';
  const rest = [...args];
  for (let argument = rest.shift(); argument !== undefined; argument = rest.shift()) {
    if (argument === '--persist-to') {
      const directory = rest.shift();
      if (directory === undefined) return fail(USAGE);
      state = directory;
    } else if (argument.startsWith('-')) {
      return fail(`"${argument}" is not accepted: the sample is local only. ${USAGE}`);
    } else if (folder === null) {
      folder = argument;
    } else {
      return fail(USAGE);
    }
  }
  return ok({ folder, state });
}
