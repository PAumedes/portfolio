import type { Photo } from '../domain/photo';
import { widthsFor } from '../domain/sizes';
import type { Addresses } from './urls';
import type { View } from './view';

interface Props {
  readonly photo: Photo;
  readonly view: View;
  /** How wide the whole photo is drawn, from web/photo-sizes.ts. */
  readonly sizes: string;
  readonly className?: string;
  /** `first` is the one the page is judged by; `eager` is also visible at once. */
  readonly priority?: 'first' | 'eager' | undefined;
  /** For a photo inside a link that its words already name: its text is not read with them. */
  readonly unread?: boolean;
}

/** The width for what does not choose by itself. */
const PLAIN_WIDTH = 1200;

/** The files of a photo: what `srcset` offers, and the one for what does not choose. */
function sourcesOf(photo: Photo, addresses: Addresses) {
  const widths = widthsFor(photo.width);
  const plain = widths.findLast((width) => width <= PLAIN_WIDTH) ?? Math.min(...widths);
  return {
    src: addresses.photo(photo, plain),
    srcset: widths.map((width) => `${addresses.photo(photo, width)} ${width}w`).join(', '),
  };
}

export function Picture({ photo, view, sizes, className, priority, unread }: Props) {
  const { src, srcset } = sourcesOf(photo, view.addresses);
  return (
    <img
      class={className}
      src={src}
      srcset={srcset}
      sizes={sizes}
      width={photo.width}
      height={photo.height}
      alt={photo.alt[view.language]}
      aria-hidden={unread ? 'true' : undefined}
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      fetchpriority={priority === 'first' ? 'high' : undefined}
    />
  );
}
