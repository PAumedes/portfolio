/**
 * The structure of a JPEG: a list of segments, each with its length, and after each scan header
 * the compressed data up to the next marker. Segments are jumped over and the data is searched
 * for the byte 0xFF alone. Each one found is a step, and their number is limited, which bounds
 * the work a made-up file can ask for.
 */
import { colourWarning, profileName } from './colour-profile';
import { readExif, type Exif } from './exif';
import { fail, ok, type Result } from './result';

export interface Jpeg {
  /** As the photo is seen, which is after its orientation is applied. */
  readonly width: number;
  readonly height: number;
  readonly orientation: number;
  /** The name of its colour profile; null with none. */
  readonly profile: string | null;
  readonly warnings: readonly string[];
  /**
   * The file without EXIF, XMP, IPTC, comments or any other extra, and with nothing after its
   * end, as views of the bytes read. Joined, they are a JPEG of the same picture.
   */
  readonly pieces: readonly Uint8Array[];
}

export const MAXIMUM_BYTES = 20_000_000;
const MAXIMUM_SIDE = 12_000;
const MAXIMUM_PIXELS = 100_000_000;
/** A camera writes some dozens. Without a limit, a made-up file could use up the time. */
const MAXIMUM_SEGMENTS = 10_000;
/**
 * The bytes of 0xFF in scans, and those that fill. A scan has one about every 100 to 700 bytes,
 * and restarts add some, so a real file of 20 MB stays under half of this.
 */
const MAXIMUM_STEPS = 500_000;
/** Fill bytes in a row. Encoders write a few at most. */
const MAXIMUM_FILL = 1024;

const MARKER = {
  start: 0xd8,
  end: 0xd9,
  scan: 0xda,
  huffman: 0xc4,
  extension: 0xc8,
  arithmetic: 0xcc,
  app0: 0xe0,
  app1: 0xe1,
  app2: 0xe2,
  app14: 0xee,
} as const;
/** The other segments a decoder needs: Huffman and quantisation tables, and the restart interval. */
const TABLES: readonly number[] = [MARKER.huffman, 0xdb, 0xdd];

/** Baseline, extended and progressive, with Huffman coding: what cameras and editors write. */
const TAKEN_FRAMES: readonly number[] = [0xc0, 0xc1, 0xc2];

const DAMAGED = 'The JPEG is damaged';
const CUT_SHORT = 'The JPEG is cut short';

interface Frame {
  readonly width: number;
  readonly height: number;
}

/** A colour profile too large for one segment is in several, each with its number. */
interface ProfilePart {
  readonly number: number;
  readonly data: Uint8Array;
}

interface Found {
  frame: Frame | null;
  scanned: boolean;
  exif: Exif | null;
  readonly profileParts: ProfilePart[];
  readonly pieces: Uint8Array[];
}

/** Counts the bytes of 0xFF gone through, and how many of them fill in a row. */
class Steps {
  private total = 0;
  private filled = 0;

  /** A byte that fills the space before another 0xFF. False once there are too many. */
  fill(): boolean {
    this.filled++;
    return ++this.total <= MAXIMUM_STEPS && this.filled <= MAXIMUM_FILL;
  }

  /** A byte of 0xFF among the compressed data. False once there are too many. */
  data(): boolean {
    this.filled = 0;
    return ++this.total <= MAXIMUM_STEPS;
  }

  marker(): void {
    this.filled = 0;
  }
}

export function readJpeg(bytes: Uint8Array): Result<Jpeg> {
  if (bytes.length > MAXIMUM_BYTES) return fail('The file is above 20 MB');
  if (bytes[0] !== 0xff || bytes[1] !== MARKER.start) return fail('Not a JPEG file');

  const found: Found = {
    frame: null,
    scanned: false,
    exif: null,
    profileParts: [],
    pieces: [bytes.subarray(0, 2)],
  };
  let at = 2;
  const steps = new Steps();
  for (let segments = 0; segments < MAXIMUM_SEGMENTS; segments++) {
    if (at >= bytes.length) return fail(CUT_SHORT);
    if (bytes[at] !== 0xff) return fail(DAMAGED);
    // 0xFF bytes may fill the space before a marker.
    for (; bytes[at + 1] === 0xff; at++) if (!steps.fill()) return fail(DAMAGED);
    steps.marker();
    const marker = bytes[at + 1];
    if (marker === undefined) return fail(CUT_SHORT);
    if (marker === MARKER.end) {
      found.pieces.push(bytes.subarray(at, at + 2));
      return described(found);
    }
    // These stand alone, and none belongs between segments.
    if (marker <= 0x01 || (marker >= 0xd0 && marker <= MARKER.start)) return fail(DAMAGED);

    const high = bytes[at + 2];
    const low = bytes[at + 3];
    if (high === undefined || low === undefined) return fail(CUT_SHORT);
    const length = (high << 8) | low;
    if (length < 2) return fail(DAMAGED);
    const end = at + 2 + length;
    if (end > bytes.length) return fail(CUT_SHORT);

    const read = readSegment(found, marker, bytes.subarray(at, end));
    if (!read.ok) return read;
    at = end;
    if (marker === MARKER.scan) {
      const next = endOfData(bytes, end, steps);
      if (!next.ok) return next;
      found.pieces.push(bytes.subarray(end, next.value));
      found.scanned = true;
      at = next.value;
    }
  }
  return fail(DAMAGED);
}

/** Takes what the segment says, and keeps it if it belongs in the cleaned file. */
function readSegment(found: Found, marker: number, segment: Uint8Array): Result<null> {
  const payload = segment.subarray(4);
  if (isFrame(marker)) {
    if (found.frame) return fail(DAMAGED);
    const frame = readFrame(marker, payload);
    if (!frame.ok) return frame;
    found.frame = frame.value;
  } else if (marker === MARKER.app1 && startsWith(payload, 'Exif\0\0')) {
    found.exif ??= readExif(payload.subarray(6));
  } else if (marker === MARKER.app2 && startsWith(payload, 'ICC_PROFILE\0')) {
    // Its number and the count of parts come before the data.
    found.profileParts.push({ number: payload[12] ?? 0, data: payload.subarray(14) });
  }
  if (isKept(marker, payload)) found.pieces.push(segment);
  return ok(null);
}

function isKept(marker: number, payload: Uint8Array): boolean {
  switch (marker) {
    case MARKER.app0:
      // The plain header alone: a JFIF or JFXX thumbnail may show what was cropped away.
      return payload.length === 14 && startsWith(payload, 'JFIF\0') && payload[12] === 0;
    case MARKER.app2:
      return startsWith(payload, 'ICC_PROFILE\0');
    case MARKER.app14:
      return payload.length === 12 && startsWith(payload, 'Adobe');
    case MARKER.scan:
      return true;
    default:
      return isFrame(marker) || TABLES.includes(marker);
  }
}

/** A start of frame, of any of the kinds of JPEG. */
function isFrame(marker: number): boolean {
  const others: readonly number[] = [MARKER.huffman, MARKER.extension, MARKER.arithmetic];
  return marker >= 0xc0 && marker <= 0xcf && !others.includes(marker);
}

function readFrame(marker: number, payload: Uint8Array): Result<Frame> {
  const [precision, high = 0, low = 0, wideHigh = 0, wideLow = 0, components = 0] = payload;
  if (payload.length !== 6 + components * 3) return fail(DAMAGED);
  if (!TAKEN_FRAMES.includes(marker) || precision !== 8) {
    return fail('This kind of JPEG is not taken. Export it again as a plain 8-bit JPEG.');
  }
  if (components === 4) return fail('The JPEG is in CMYK. Export it as sRGB.');
  const height = (high << 8) | low;
  const width = (wideHigh << 8) | wideLow;
  if ((components !== 1 && components !== 3) || width === 0 || height === 0) return fail(DAMAGED);
  if (width > MAXIMUM_SIDE || height > MAXIMUM_SIDE) return fail('A side is above 12,000 px');
  if (width * height > MAXIMUM_PIXELS) return fail('The photo is above 100 megapixels');
  return ok({ width, height });
}

/** Where the compressed data that starts at `from` ends: at the next marker. */
function endOfData(bytes: Uint8Array, from: number, steps: Steps): Result<number> {
  for (let at = bytes.indexOf(0xff, from); at >= 0; at = bytes.indexOf(0xff, at)) {
    const next = bytes[at + 1];
    if (next === undefined) break;
    // 0xFF 0x00 is a byte of data, 0xD0 to 0xD7 restart it, and 0xFF 0xFF fills.
    if (next === 0x00 || (next >= 0xd0 && next <= 0xd7)) {
      if (!steps.data()) return fail(DAMAGED);
      at += 2;
    } else if (next === 0xff) {
      if (!steps.fill()) return fail(DAMAGED);
      at += 1;
    } else {
      steps.marker();
      return ok(at);
    }
  }
  return fail(CUT_SHORT);
}

function startsWith(payload: Uint8Array, text: string): boolean {
  return Array.from(text).every((letter, index) => payload[index] === letter.charCodeAt(0));
}

function described({ frame, scanned, exif, profileParts, pieces }: Found): Result<Jpeg> {
  if (!frame || !scanned) return fail('The JPEG has no picture in it');
  const orientation = exif?.orientation ?? 1;
  // Orientations 5 to 8 turn the photo a quarter.
  const turned = orientation >= 5;
  const profile =
    profileParts.length === 0 ? null : (profileName(joined(profileParts)) ?? 'unnamed');
  const warning = colourWarning(profile, exif?.adobeRgb ?? false);
  return ok({
    width: turned ? frame.height : frame.width,
    height: turned ? frame.width : frame.height,
    orientation,
    profile,
    warnings: warning ? [warning] : [],
    pieces,
  });
}

function joined(numbered: readonly ProfilePart[]): Uint8Array {
  const parts = numbered.toSorted((a, b) => a.number - b.number).map(({ data }) => data);
  const whole = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  let at = 0;
  for (const part of parts) {
    whole.set(part, at);
    at += part.length;
  }
  return whole;
}
