/** The two things read from EXIF. It is never copied anywhere: it says where a photo was taken. */

export interface Exif {
  /** 1 to 8, as EXIF numbers the ways a camera can be held. */
  readonly orientation: number;
  readonly adobeRgb: boolean;
}

const ORIENTATION = 0x0112;
const EXIF_DIRECTORY = 0x8769;
const COLOUR_SPACE = 0xa001;
const INTEROPERABILITY_DIRECTORY = 0xa005;
const INTEROPERABILITY_INDEX = 0x0001;

/** Reads a TIFF structure. Whatever cannot be read is taken as absent. */
export function readExif(tiff: Uint8Array): Exif {
  const littleEndian = tiff[0] === 0x49;
  const view = new DataView(tiff.buffer, tiff.byteOffset, tiff.byteLength);
  const short = (at: number) =>
    at + 2 <= tiff.length ? view.getUint16(at, littleEndian) : undefined;
  const long = (at: number) =>
    at + 4 <= tiff.length ? view.getUint32(at, littleEndian) : undefined;

  /** Where the value of each tag of a directory is. */
  const directory = (at: number | undefined): Map<number, number> => {
    const tags = new Map<number, number>();
    const count = at === undefined ? 0 : (short(at) ?? 0);
    for (let index = 0; index < Math.min(count, 500); index++) {
      const entry = (at ?? 0) + 2 + index * 12;
      const tag = short(entry);
      if (tag !== undefined) tags.set(tag, entry + 8);
    }
    return tags;
  };
  const pointed = (tags: Map<number, number>, tag: number) => {
    const at = tags.get(tag);
    return at === undefined ? undefined : long(at);
  };
  const value = (tags: Map<number, number>, tag: number) => {
    const at = tags.get(tag);
    return at === undefined ? undefined : short(at);
  };

  const main = directory(long(4));
  const exif = directory(pointed(main, EXIF_DIRECTORY));
  const interoperability = directory(pointed(exif, INTEROPERABILITY_DIRECTORY));
  const index = interoperability.get(INTEROPERABILITY_INDEX);
  const orientation = value(main, ORIENTATION) ?? 1;

  return {
    orientation: orientation >= 1 && orientation <= 8 ? orientation : 1,
    // Colour space 2 is what some cameras write; the standard way is the index "R03".
    adobeRgb:
      value(exif, COLOUR_SPACE) === 2 ||
      (index !== undefined && String.fromCharCode(...tiff.subarray(index, index + 3)) === 'R03'),
  };
}
