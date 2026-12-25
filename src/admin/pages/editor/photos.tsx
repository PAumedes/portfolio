import { Saved } from '../../respond';
import { WORDS } from '../../words';
import type { SectionProps } from './editor';

export function PhotosSection({ state }: SectionProps) {
  return (
    <section id="photos" aria-labelledby="photos-heading">
      <h2 id="photos-heading">{WORDS.editor.photos}</h2>
      <Saved when={state.saved === 'photos'} />
    </section>
  );
}
