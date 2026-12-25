/** Asks the admin for its pages and sends its forms, as a signed in browser would. */
import { createAdmin } from '../../src/admin/app';
import { adminServices, ORIGIN, SIGNED } from './admin';

const admin = createAdmin(adminServices());

export const get = (path: string) => admin.request(`${ORIGIN}${path}`, { headers: SIGNED });

export const page = async (path: string) => (await get(path)).text();

/** A form as the browser sends it. A list sends its field once for each value. */
export function submit(
  path: string,
  fields: Record<string, string | string[]> = {},
  headers: Record<string, string> = {},
) {
  const body = new URLSearchParams();
  for (const [name, value] of Object.entries(fields)) {
    for (const one of [value].flat()) body.append(name, one);
  }
  return admin.request(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { ...SIGNED, 'Content-Type': 'application/x-www-form-urlencoded', ...headers },
    body: body.toString(),
  });
}

/** Every opening tag of a kind, as written. */
export const tags = (body: string, name: string) =>
  body.match(new RegExp(`<${name}\\b[^>]*>`, 'g')) ?? [];

export const attribute = (tag: string, name: string) =>
  new RegExp(` ${name}="([^"]*)"`).exec(tag)?.[1];

/** The values of the fields of a name, in the order of the page: inputs and textareas. */
export function valuesOf(body: string, name: string): string[] {
  const inputs = tags(body, 'input')
    .filter((tag) => attribute(tag, 'name') === name)
    .filter((tag) => !/type="(radio|checkbox)"/.test(tag) || / checked(=""| |\/|>)/.test(tag))
    .map((tag) => attribute(tag, 'value') ?? '');
  const areas = [...body.matchAll(/<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/g)]
    .filter(([, attributes]) => attribute(` ${attributes ?? ''}`, 'name') === name)
    .map(([, , text]) => text ?? '');
  return [...inputs, ...areas];
}

/** The values chosen in the selects of a name, in the order of the page. */
export function chosenIn(body: string, name: string): string[] {
  return [...body.matchAll(/<select\b([^>]*)>([\s\S]*?)<\/select>/g)]
    .filter(([, attributes]) => attribute(` ${attributes ?? ''}`, 'name') === name)
    .map(([, , options]) => {
      const selected = tags(options ?? '', 'option').find((tag) => / selected/.test(tag));
      return attribute(selected ?? '', 'value') ?? '';
    });
}

/** The text of a page without its tags, on one line. */
export const textOf = (body: string) =>
  body
    .replace(/<(style|script)\b[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
