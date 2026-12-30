/**
 * The editor of a series: a bar that saves, the four parts in one form, and the preview beside
 * them. It is complete without the script, which finds its hooks in the `data-` attributes.
 */
import type { StoredSeries } from '../../../data/rows';
import type { Editable } from '../../../domain/draft';
import { publishWarnings } from '../../../domain/publish-warnings';
import { Form, type Refused } from '../../fields';
import { State } from '../../state';
import type { AdminView } from '../../view';
import { WORDS } from '../../words';
import { CreditsSection } from './credits';
import { DetailsSection } from './details';
import { LookSection } from './look';
import { PhotosSection } from './photos';
import { PreviewPane } from './preview';
import { PARTS, partOfField, Warnings, type Part } from './warnings';

/** Why the page holds something that is not stored. */
export type Notice = 'refused' | 'changed' | 'failed' | 'draft';

export interface EditorState {
  /** As it is stored. */
  readonly series: StoredSeries;
  /** As what is typed would leave it: the same, when nothing is. */
  readonly drafted: Editable;
  /** The papers of the home page once it is published, in their order. */
  readonly rack: readonly StoredSeries[];
  /** The names of the people known, to suggest. */
  readonly names: readonly string[];
  /** What was just saved, from the address. */
  readonly saved: string | undefined;
  /** What the form holds in place of what is stored. */
  readonly typed: Refused | null;
  readonly notice: Notice | null;
  /** What the form is loaded with, to tell later whether it was changed elsewhere. */
  readonly mark: string;
}

export interface SectionProps {
  readonly view: AdminView;
  readonly state: EditorState;
  readonly form: Form;
}

/** The id of the one form, which the buttons outside it name. */
export const EDITOR = 'editor';

export function Editor({ view, state }: Omit<SectionProps, 'form'>) {
  const { series, typed, notice, mark } = state;
  const form = new Form(EDITOR, typed);
  const refused = new Set(Object.keys(typed?.errors ?? {}).map(partOfField));
  const sections = { view, state, form };
  return (
    <main class="editor" data-editor>
      <TopBar state={state} />
      <div class="panel">
        <Alert notice={notice} refused={refused} />
        <div data-refresh="warnings">
          <Warnings warnings={publishWarnings(series)} />
        </div>
        <nav class="tabs" aria-label={WORDS.editor.parts} data-tabs>
          {PARTS.map((part) => (
            <a href={`#${part}`} data-tab={part} data-refused={refused.has(part) ? '' : undefined}>
              {refused.has(part) ? WORDS.editor.toCheck(WORDS.editor[part]) : WORDS.editor[part]}
            </a>
          ))}
        </nav>
        <form
          id={EDITOR}
          method="post"
          action={`/admin/series/${series.id}`}
          data-editor-form
          data-look
          // A page opened again shows what is stored, not what the browser remembers typed.
          autocomplete="off"
          // The server says what is wrong: the browser would keep quiet about a field out of sight.
          novalidate
          data-unsaved={notice ? '' : undefined}
        >
          <input type="hidden" name="mark" value={mark} data-mark-of-loaded />
          <LookIsNew state={state} />
          <PhotosSection {...sections} />
          <LookSection {...sections} />
          <CreditsSection {...sections} />
          <DetailsSection {...sections} />
        </form>
      </div>
      <PreviewPane {...sections} />
    </main>
  );
}

/**
 * Says that the series had no look when the form was loaded, so that one it takes meanwhile from
 * its photos is not undone by saving. The script takes the field away once it shows that look.
 */
function LookIsNew({ state }: { state: EditorState }) {
  const isNew = state.typed ? state.typed.values.has('look_new') : state.mark.includes('.o.');
  return isNew ? <input type="hidden" name="look_new" value="1" data-look-new /> : null;
}

function TopBar({ state }: { state: EditorState }) {
  const { series, notice, saved } = state;
  const words = WORDS.editor;
  const unsaved = series.published ? words.unsaved : words.unsavedDraft;
  const said = notice ? unsaved : saved === undefined ? '' : words.saved;
  return (
    <header class="topbar" data-bar data-published={series.published ? '' : undefined}>
      <a class="back" href="/admin">
        {WORDS.series}
      </a>
      <h1>{series.title.en}</h1>
      <p class="standing">
        <State published={series.published} />
      </p>
      <p class="state" role="status" data-state={notice ? 'unsaved' : said ? 'saved' : 'clean'}>
        {said}
      </p>
      <a class="button undo" href={`/admin/series/${series.id}`} data-undo>
        <span>
          {words.undo}
          <span class="rest">{words.undoRest}</span>
        </span>
      </a>
      {/* The first button that sends the form is the one Enter presses: Save, which only saves. */}
      <button class="primary" form={EDITOR} name="action" value="save" data-save>
        {words.save}
      </button>
      {!series.published && (
        <button class="publish-wide" form={EDITOR} name="action" value="publish" data-publish>
          {WORDS.publishing.publish}
        </button>
      )}
    </header>
  );
}

/** Why nothing was saved, with the way to each part that has something wrong. */
function Alert({ notice, refused }: { notice: Notice | null; refused: ReadonlySet<Part> }) {
  if (notice === null || notice === 'draft') return null;
  return (
    <div class="notice" role="alert">
      {notice !== 'refused' ? (
        <p>{WORDS.editor[notice]}</p>
      ) : (
        <p>
          {WORDS.editor.refused}{' '}
          {PARTS.filter((part) => refused.has(part)).map((part) => (
            <a href={`#${part}`} data-tab-link={part}>
              {WORDS.editor[part]}
            </a>
          ))}
        </p>
      )}
    </div>
  );
}
