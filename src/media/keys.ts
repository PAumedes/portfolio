/**
 * Where the files of a photo are in the bucket. The master is the upload without its metadata;
 * only the sizes made from it are ever served.
 */
export const masterKey = (key: string): string => `masters/${key}.jpg`;

export const sizesPrefix = (key: string): string => `sizes/${key}/`;

export const sizeKey = (key: string, width: number): string => `${sizesPrefix(key)}${width}.webp`;
