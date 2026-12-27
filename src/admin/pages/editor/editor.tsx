/** The editor of a series: its sections, one after another, each saved by itself. */
import type { StoredSeries } from '../../../data/rows';
import { Form, type Refused } from '../../fields';
import { State } from '../../state';
import type { AdminView } from '../../view';
import { WORDS } from '../../words';
import { CreditsSection } from './credits';
import { DetailsSection } from './details';
import { LookSection } from './look';
import { PhotosSection } from './photos';
import { PublishSection } from './publish';

export interface EditorState {
  readonly series: StoredSeries;
  /** The papers of the home page once it is published, in their order. */
  readonly rack: readonly StoredSeries[];
  /** The names of the people known, to suggest. */
  readonly names: readonly string[];
  /** What was just saved, from the address. */
  readonly saved: string | undefined;
  /** The one form that was refused, if any. */
  readonly refused?: { readonly section: string; readonly refused: Refused };
}

export interface SectionProps {
  readonly view: AdminView;
  readonly state: EditorState;
}

/** The form of a section: with what was typed if it was the one refused. */
export const formOfSection = (state: EditorState, section: string): Form =>
  new Form(section, state.refused?.section === section ? state.refused.refused : null);

export function Editor({ view, state }: SectionProps) {
  const { series } = state;
  const words = WORDS.editor;
  const sections = [
    ['photos', words.photos],
    ['look', words.look],
    ['details', words.details],
    ['credits', words.credits],
    ['publish', words.publish],
    ['delete', words.remove],
  ];
  return (
    <main class="editor">
      <header class={`head ${view.theme.look(series)}`} data-head>
        <h1>{series.title.en}</h1>
        <p>
          <State published={series.published} />
        </p>
        {series.published && <p>{words.live}</p>}
      </header>
      <nav class="sections" aria-label={words.sections}>
        {sections.map(([id, name]) => (
          <a href={`#${id}`}>{name}</a>
        ))}
      </nav>
      <div class="content">
        <PhotosSection view={view} state={state} />
        <LookSection view={view} state={state} />
        <DetailsSection view={view} state={state} />
        <CreditsSection view={view} state={state} />
        <PublishSection view={view} state={state} />
        <section id="delete" aria-labelledby="delete-heading">
          <h2 id="delete-heading">{words.remove}</h2>
          <p>
            <a href={`/admin/series/${series.id}/delete`}>{WORDS.remove.link}</a>
          </p>
        </section>
      </div>
    </main>
  );
}
