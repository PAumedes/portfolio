import { fail, ok, type Result } from './result';
import { optionalText } from './text';

/** A link to someone's site, or none where it is blank. */
export function parseWebAddress(input: string | null | undefined): Result<string | null> {
  const url = optionalText(input);
  return url === null || /^https?:\/\/[^\s/?#]+[^\s]*$/i.test(url)
    ? ok(url)
    : fail('A web address starts with http:// or https://');
}
