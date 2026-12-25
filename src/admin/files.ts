/** Where the admin sees the files of photos, published or not. */
export const FILES = '/admin/files';

export const photoUrl = (storageKey: string, width: number): string =>
  `${FILES}/${storageKey}/${width}.webp`;
