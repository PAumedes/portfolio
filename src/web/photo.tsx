import type { Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import { widthsFor } from '../domain/sizes';
import { photoUrl } from './urls';

interface Props {
  readonly photo: Photo;
  readonly language: Language;
  /** How wide the whole photo is drawn, from web/photo-sizes.ts. */
  readonly sizes: string;
  readonly className?: string;
  /** `first` is the one the page is judged by; `eager` is also visible at once. */
  readonly priority?: 'first' | 'eager' | undefined;
}

/** The width for what does not choose by itself. */
const PLAIN_WIDTH = 1200;

/** The files of a photo: what `srcset` offers, and the one for what does not choose. */
export function sourcesOf(photo: Photo) {
  const widths = widthsFor(photo.width);
  const plain = widths.findLast((width) => width <= PLAIN_WIDTH) ?? Math.min(...widths);
  return {
    src: photoUrl(photo, plain),
    srcset: widths.map((width) => `${photoUrl(photo, width)} ${width}w`).join(', '),
  };
}

export function Picture({ photo, language, sizes, className, priority }: Props) {
  const { src, srcset } = sourcesOf(photo);
  return (
    <img
      class={className}
      src={src}
      srcset={srcset}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={photo.alt[language]}
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      fetchpriority={priority === 'first' ? 'high' : undefined}
    />
  );
}
