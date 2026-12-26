/**
 * Where the files of a photo are in the bucket. The master is the upload without its metadata;
 * only the sizes made from it are ever served.
 */
export const masterKey = (key: string): string => `masters/${key}.jpg`;

export const sizesPrefix = (key: string): string => `sizes/${key}/`;

export const sizeKey = (key: string, width: number): string => `${sizesPrefix(key)}${width}.webp`;

/** The share image of a photo on a paper of `colour`, beside its sizes and deleted with them. */
export const shareKey = (key: string, colour: string): string =>
  `${sizesPrefix(key)}share-${colour.slice(1)}.jpg`;

const FILE = /^(?:masters\/([\w-]+)\.jpg|sizes\/([\w-]+)\/(?:\d+\.webp|share-[0-9a-f]{6}\.jpg))$/;

/** The storage key of the photo a file belongs to; null for a file that is of none. */
export function keyOfFile(file: string): string | null {
  const [, master, size] = FILE.exec(file) ?? [];
  return master ?? size ?? null;
}
