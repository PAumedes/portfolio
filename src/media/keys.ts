/**
 * Where the files of a photo are in the bucket. The master is the upload without its metadata;
 * only the sizes made from it are ever served.
 */
export const masterKey = (key: string): string => `masters/${key}.jpg`;

export const sizesPrefix = (key: string): string => `sizes/${key}/`;

export const sizeKey = (key: string, width: number): string => `${sizesPrefix(key)}${width}.webp`;

const FILE = /^(?:masters\/([\w-]+)\.jpg|sizes\/([\w-]+)\/\d+\.webp)$/;

/** The storage key of the photo a file belongs to; null for a file that is of none. */
export function keyOfFile(file: string): string | null {
  const [, master, size] = FILE.exec(file) ?? [];
  return master ?? size ?? null;
}
