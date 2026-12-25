import type { Language } from '../domain/language';
import type { Photo } from '../domain/photo';
import { photoUrl } from './urls';

interface Props {
  readonly photo: Photo;
  readonly language: Language;
  readonly className?: string;
  /** `first` is the one the page is judged by; `eager` is also visible at once. */
  readonly priority?: 'first' | 'eager' | undefined;
}

export function Picture({ photo, language, className, priority }: Props) {
  return (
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
}
