/** The one form of the editor, sent as a browser sends it from the page as it loaded. */
import { attribute, page, submit, tags } from './admin-client';

const checked = (tag: string) => / checked(=""| |\/|>)/.test(tag);
const unescaped = (value: string) =>
  value
    .replaceAll('&quot;', '"')
    .replaceAll('&#39;', "'")
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&');

/** What the editor's form on a page would send, but for the button pressed. */
export function fieldsOfEditor(body: string): URLSearchParams {
  const form = /<form[^>]*id="editor"[^>]*>([\s\S]*?)<\/form>/.exec(body)?.[1];
  if (form === undefined) throw new Error('No editor on the page');
  const fields = new URLSearchParams();
  for (const tag of tags(form, 'input')) {
    const name = attribute(tag, 'name');
    const type = attribute(tag, 'type') ?? 'text';
    if (!name || (/radio|checkbox/.test(type) && !checked(tag))) continue;
    fields.append(name, unescaped(attribute(tag, 'value') ?? ''));
  }
  return fields;
}

/** A field with what is typed in it; null for one that is not sent. */
export type Typed = Record<string, string | readonly string[] | null>;

export function typedInto(fields: URLSearchParams, typed: Typed): URLSearchParams {
  const changed = new URLSearchParams(fields);
  for (const [name, value] of Object.entries(typed)) {
    changed.delete(name);
    for (const one of value === null ? [] : [value].flat()) changed.append(name, one);
  }
  return changed;
}

export const loaded = async (id: number) => fieldsOfEditor(await page(`/admin/series/${id}`));

const asRecord = (fields: URLSearchParams) =>
  Object.fromEntries([...new Set(fields.keys())].map((name) => [name, fields.getAll(name)]));

/** Sends a form that was loaded earlier, with what is typed in it. */
export const send = (id: number, fields: URLSearchParams, typed: Typed = {}, action = 'save') =>
  submit(`/admin/series/${id}`, {
    ...asRecord(typedInto(fields, typed)),
    action,
  });

/** Loads the editor, types, and presses a button. */
export const save = async (id: number, typed: Typed = {}, action = 'save') =>
  send(id, await loaded(id), typed, action);
