import type { Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import { UPRIGHT } from './screens';
import { photoUrl } from './urls';

interface Props {
  readonly photo: Photo;
  readonly language: Language;
  readonly className?: string;
  /** Makes a `<picture>` that shows this other photo on upright screens. */
  readonly upright?: Photo | undefined;
  /** `first` is the one the page is judged by; `eager` is also visible at once. */
  readonly priority?: 'first' | 'eager' | undefined;
}

export function Picture({ photo, language, className, upright, priority }: Props) {
  const image = (
    <img
      class={className}
      src={photoUrl(photo)}
      width={photo.width}
      height={photo.height}
      alt={photo.alt[language]}
      decoding="async"
      loading={priority ? 'eager' : 'lazy'}
      fetchpriority={priority === 'first' ? 'high' : undefined}
    />
  );
  if (!upright) return image;
  // The browser fetches only the file of the source that matches the screen.
  return (
    <picture>
      <source
        media={UPRIGHT}
        srcset={photoUrl(upright)}
        width={upright.width}
        height={upright.height}
      />
      {image}
    </picture>
  );
}
