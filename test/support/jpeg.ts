/**
 * The bytes of JPEG files, segment by segment, for what reads their structure. The entropy data
 * is invented, so these do not decode to pictures.
 */

const bytes = (...parts: (number[] | Uint8Array | string)[]): Uint8Array =>
  Uint8Array.from(
    parts.flatMap((part) =>
      typeof part === 'string' ? Array.from(part, (letter) => letter.charCodeAt(0)) : [...part],
    ),
  );

const two = (value: number) => [(value >> 8) & 0xff, value & 0xff];
const four = (value: number) => [...two(value >>> 16), ...two(value & 0xffff)];

export const SOI = bytes([0xff, 0xd8]);
export const EOI = bytes([0xff, 0xd9]);

export function segment(marker: number, ...payload: (number[] | Uint8Array | string)[]) {
  const body = bytes(...payload);
  return bytes([0xff, marker], two(body.length + 2), body);
}

export const jfif = () => segment(0xe0, 'JFIF\0', [1, 1, 0, 0, 1, 0, 1, 0, 0]);

export const frame = (
  width: number,
  height: number,
  components = 3,
  marker = 0xc0,
  precision = 8,
) =>
  segment(
    marker,
    [precision],
    two(height),
    two(width),
    [components],
    Array.from({ length: components }, (_, index) => [index + 1, 0x11, 0]).flat(),
  );

/** A scan and its data, with a stuffed byte and a restart marker among it. */
export const scan = (data: number[] = [0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]) =>
  bytes(segment(0xda, [1, 1, 0, 0, 63, 0]), data);

interface Tags {
  readonly orientation?: number;
  readonly colourSpace?: number;
  readonly interoperability?: string;
  readonly littleEndian?: boolean;
}

/** An APP1 segment with a TIFF structure that holds the tags given. */
export function exif({ orientation, colourSpace, interoperability, littleEndian }: Tags) {
  const short = (value: number) => (littleEndian ? two(value).reverse() : two(value));
  const long = (value: number) => (littleEndian ? four(value).reverse() : four(value));
  type Entry = [tag: number, type: number, count: number, value: number[]];
  const directory = (entries: Entry[]) => [
    ...short(entries.length),
    ...entries.flatMap(([tag, type, count, value]) => [
      ...short(tag),
      ...short(type),
      ...long(count),
      ...value,
    ]),
    ...long(0),
  ];
  const size = (entries: number) => 2 + entries * 12 + 4;

  const inMain = (orientation === undefined ? 0 : 1) + 1;
  const exifAt = 8 + size(inMain);
  const inExif = (colourSpace === undefined ? 0 : 1) + (interoperability === undefined ? 0 : 1);
  const interoperabilityAt = exifAt + size(inExif);
  const main: Entry[] = [];
  if (orientation !== undefined) main.push([0x0112, 3, 1, [...short(orientation), 0, 0]]);
  main.push([0x8769, 4, 1, long(exifAt)]);
  const sub: Entry[] = [];
  if (colourSpace !== undefined) sub.push([0xa001, 3, 1, [...short(colourSpace), 0, 0]]);
  if (interoperability !== undefined) sub.push([0xa005, 4, 1, long(interoperabilityAt)]);
  const inner: Entry[] = [[1, 2, 4, [...bytes(`${interoperability ?? ''}\0`)]]];

  return segment(0xe1, 'Exif\0\0', littleEndian ? 'II' : 'MM', short(42), long(8), [
    ...directory(main),
    ...directory(sub),
    ...(interoperability === undefined ? [] : directory(inner)),
  ]);
}

/** A colour profile with a description, as version 2 or version 4 writes it. */
export function iccProfile(name: string, version: 2 | 4 = 2): Uint8Array {
  const description =
    version === 2
      ? bytes('desc', four(0), four(name.length + 1), `${name}\0`)
      : bytes(
          'mluc',
          four(0),
          four(1),
          four(12),
          'enUS',
          four(name.length * 2),
          four(28),
          Array.from(name, (letter) => two(letter.charCodeAt(0))).flat(),
        );
  return bytes(
    new Uint8Array(128),
    four(1),
    'desc',
    four(144),
    four(description.length),
    description,
  );
}

/** The APP2 segments that carry a profile, in as many parts as asked. */
export function iccSegments(profile: Uint8Array, parts = 1): Uint8Array[] {
  const length = Math.ceil(profile.length / parts);
  return Array.from({ length: parts }, (_, index) =>
    segment(
      0xe2,
      'ICC_PROFILE\0',
      [index + 1, parts],
      profile.subarray(index * length, (index + 1) * length),
    ),
  );
}

export const join = (...parts: (number[] | Uint8Array | string)[]) => bytes(...parts);

/** A whole file: the parts given between the start and the frame. */
export const jpeg = (...before: Uint8Array[]) =>
  bytes(SOI, jfif(), ...before, frame(3000, 2000), scan(), EOI);
