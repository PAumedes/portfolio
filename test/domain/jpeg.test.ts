import { describe, expect, it } from 'vitest';
import { readJpeg } from '../../src/domain/jpeg';
import {
  EOI,
  SOI,
  exif,
  frame,
  iccProfile,
  iccSegments,
  jfif,
  join,
  jpeg,
  scan,
  segment,
} from '../support/jpeg';
import { errorOf, valueOf } from '../support/result';

const cleaned = (file: Uint8Array) => join(...valueOf(readJpeg(file)).pieces);
const text = (file: Uint8Array) => String.fromCharCode(...file);

describe('what a JPEG says about itself', () => {
  it('has a size and, with no EXIF, is upright', () => {
    expect(valueOf(readJpeg(jpeg()))).toMatchObject({
      width: 3000,
      height: 2000,
      orientation: 1,
      profile: null,
      warnings: [],
    });
  });

  it.each([1, 2, 3, 4])('keeps its size under orientation %i', (orientation) => {
    expect(valueOf(readJpeg(jpeg(exif({ orientation }))))).toMatchObject({
      width: 3000,
      height: 2000,
      orientation,
    });
  });

  it.each([5, 6, 7, 8])('swaps its sides under orientation %i', (orientation) => {
    expect(valueOf(readJpeg(jpeg(exif({ orientation, littleEndian: true }))))).toMatchObject({
      width: 2000,
      height: 3000,
      orientation,
    });
  });

  it.each([0, 9, 65535])('treats an orientation of %i as upright', (orientation) => {
    expect(valueOf(readJpeg(jpeg(exif({ orientation })))).orientation).toBe(1);
  });

  it.each([2, 4] as const)('names a profile of version %i, in one part or several', (version) => {
    for (const parts of [1, 3]) {
      const file = jpeg(...iccSegments(iccProfile('sRGB IEC61966-2.1', version), parts));

      expect(valueOf(readJpeg(file))).toMatchObject({
        profile: 'sRGB IEC61966-2.1',
        warnings: [],
      });
    }
  });

  it('warns about a profile that is not sRGB', () => {
    const { profile, warnings } = valueOf(
      readJpeg(jpeg(...iccSegments(iccProfile('Adobe RGB (1998)')))),
    );

    expect(profile).toBe('Adobe RGB (1998)');
    expect(warnings).toEqual([expect.stringContaining('Export as sRGB')]);
  });

  it('warns about a profile it cannot read the name of', () => {
    const { profile, warnings } = valueOf(
      readJpeg(jpeg(...iccSegments(new Uint8Array([1, 2, 3])))),
    );

    expect(profile).toBe('unnamed');
    expect(warnings).toHaveLength(1);
  });

  it.each([
    ['colour space 2', { colourSpace: 2 }],
    ['the interoperability index R03', { colourSpace: 0xffff, interoperability: 'R03' }],
  ])('warns of Adobe RGB from %s with no profile', (_name, tags) => {
    expect(valueOf(readJpeg(jpeg(exif(tags)))).warnings).toEqual([
      expect.stringContaining('Adobe RGB'),
    ]);
  });

  it('does not warn of Adobe RGB where an sRGB profile says otherwise', () => {
    const file = jpeg(exif({ colourSpace: 2 }), ...iccSegments(iccProfile('sRGB')));

    expect(valueOf(readJpeg(file)).warnings).toEqual([]);
  });
});

describe('the cleaned file', () => {
  const profile = iccSegments(iccProfile('sRGB'), 2);
  const adobe = segment(0xee, 'Adobe', [0, 100, 0, 0, 0, 0, 1]);

  const dirty = join(
    SOI,
    jfif(),
    segment(0xe0, 'JFXX\0', [0x10], 'JFXX-THUMBNAIL'),
    exif({ orientation: 6 }),
    segment(0xe1, 'http://ns.adobe.com/xap/1.0/\0', 'XMP-SECRET'),
    segment(0xed, 'Photoshop 3.0\0', 'IPTC-SECRET'),
    segment(0xfe, 'COMMENT-SECRET'),
    segment(0xe2, 'MPF\0', 'MPF-SECRET'),
    ...profile,
    adobe,
    segment(0xec, 'DUCKY-SECRET'),
    segment(0xf7, 'EXTENSION-SECRET'),
    frame(3000, 2000, 3, 0xc2),
    scan(),
    segment(0xfe, 'BETWEEN-SCANS-SECRET'),
    segment(0xc4, [0, 1, 2]),
    [0xff],
    scan([0x77, 0xff, 0xff]),
    EOI,
    'TRAILING-SECRET',
    SOI,
    'APPENDED-PREVIEW',
    EOI,
  );

  it('keeps the picture, the JFIF header, the profile and the Adobe marker alone', () => {
    expect(cleaned(dirty)).toEqual(
      join(
        SOI,
        jfif(),
        ...profile,
        adobe,
        frame(3000, 2000, 3, 0xc2),
        scan(),
        segment(0xc4, [0, 1, 2]),
        scan([0x77, 0xff, 0xff]),
        EOI,
      ),
    );
    expect(text(cleaned(dirty))).not.toMatch(/SECRET|THUMBNAIL|PREVIEW|Exif/);
  });

  it('is made of views of the file, not copies', () => {
    const file = jpeg();

    for (const piece of valueOf(readJpeg(file)).pieces) expect(piece.buffer).toBe(file.buffer);
  });

  it('reads the same once cleaned', () => {
    const again = valueOf(readJpeg(cleaned(dirty)));

    expect(join(...again.pieces)).toEqual(cleaned(dirty));
  });

  it('drops a JFIF header that carries a thumbnail', () => {
    const thumbnail = segment(0xe0, 'JFIF\0', [1, 1, 0, 0, 1, 0, 1, 1, 1], 'RGB');
    const file = join(SOI, thumbnail, frame(3, 2), scan(), EOI);

    expect(cleaned(file)).toEqual(join(SOI, frame(3, 2), scan(), EOI));
  });
});

describe('a file that is refused', () => {
  const sized = (width: number, height: number) => join(SOI, frame(width, height), scan(), EOI);

  it.each([
    ['nothing', new Uint8Array(), 'Not a JPEG'],
    ['a PNG', join([0x89], 'PNG\r\n'), 'Not a JPEG'],
    ['one without its end', join(SOI, frame(3, 2), scan()), 'cut short'],
    ['one without a picture', join(SOI, jfif(), EOI), 'no picture'],
    ['one with no scan', join(SOI, frame(3, 2), EOI), 'no picture'],
    ['a CMYK one', join(SOI, frame(3, 2, 4), scan(), EOI), 'CMYK'],
    ['a length under 2', join(SOI, [0xff, 0xe1, 0, 1], EOI), 'damaged'],
    ['a length past the end', join(SOI, [0xff, 0xe1, 0xff, 0xff, 1]), 'cut short'],
    ['rubbish between segments', join(SOI, [1, 2, 3], EOI), 'damaged'],
    ['a second start', join(SOI, SOI, frame(3, 2), scan(), EOI), 'damaged'],
    ['a frame too short to hold a size', join(SOI, segment(0xc0, [8, 0]), scan(), EOI), 'damaged'],
    ['two frames', join(SOI, frame(3, 2), frame(3, 2), scan(), EOI), 'damaged'],
    ['a width of 0', sized(0, 2), 'damaged'],
    ['a side above 12,000 px', sized(12_001, 2), '12,000 px'],
    ['more than 100 megapixels', sized(12_000, 9000), '100 megapixels'],
    [
      'more segments than any camera writes',
      join(SOI, ...Array.from({ length: 10_001 }, () => segment(0xfe)), EOI),
      'damaged',
    ],
  ])('%s', (_name, file, message) => {
    expect(errorOf(readJpeg(file))).toContain(message);
  });

  it('accepts exactly the largest sides', () => {
    expect(valueOf(readJpeg(sized(12_000, 8333))).width).toBe(12_000);
  });

  it('one above 20 MB', () => {
    const file = new Uint8Array(20_000_001);
    file.set(jpeg());

    expect(errorOf(readJpeg(file))).toContain('20 MB');
  });
});

describe('hostile bytes', () => {
  const whole = jpeg(
    exif({ orientation: 8, colourSpace: 2, interoperability: 'R03' }),
    ...iccSegments(iccProfile('Display P3', 4), 2),
  );

  it('are refused wherever the file is cut off', () => {
    for (let length = 0; length < whole.length; length++) {
      expect(readJpeg(whole.slice(0, length)).ok, `cut at ${length}`).toBe(false);
    }
  });

  it('never make it throw or hang, whatever is changed', () => {
    // A fixed seed, so that a failure happens again.
    let seed = 1;
    const random = (below: number) => {
      seed = (seed * 48_271) % 2_147_483_647;
      return seed % below;
    };
    const likely = [0, 1, 2, 0x7f, 0xd8, 0xd9, 0xda, 0xe1, 0xfe, 0xff];
    for (let round = 0; round < 20_000; round++) {
      const file = whole.slice(0, round % 4 === 0 ? random(whole.length + 1) : whole.length);
      for (let change = random(8); change >= 0; change--) {
        file[random(file.length || 1)] = round % 2 ? random(256) : (likely[random(10)] ?? 0);
      }

      expect(() => readJpeg(file), `round ${round}`).not.toThrow();
    }
  });
});

describe('a file made to take long', () => {
  // A real 20 MB photo has a stuffed 0xFF about every 100 to 700 bytes, so under 200,000.
  const stuffed = (times: number) =>
    scan(Array.from({ length: times * 2 }, (_, index) => (index % 2 ? 0x00 : 0xff)));
  const withScan = (data: Uint8Array) => join(SOI, frame(3, 2), data, EOI);
  const filled = (length: number) => Array.from({ length }, () => 0xff);

  it('may have 500,000 bytes of 0xFF in its scans, and no more', () => {
    expect(readJpeg(withScan(stuffed(500_000))).ok).toBe(true);
    expect(errorOf(readJpeg(withScan(stuffed(500_001))))).toContain('damaged');
  });

  it('counts them over all its scans', () => {
    const twice = join(stuffed(250_001), stuffed(250_000));

    expect(errorOf(readJpeg(withScan(twice)))).toContain('damaged');
  });

  it.each([
    ['before a marker', (fill: number[]) => join(SOI, fill, frame(3, 2), scan(), EOI)],
    ['inside a scan', (fill: number[]) => withScan(scan([0x12, ...fill, 0x00]))],
  ])('may fill with 1,024 bytes %s, and no more', (_name, file) => {
    // Before a stuffed zero or a marker, the last 0xFF belongs to it and is not fill.
    expect(readJpeg(file(filled(1024))).ok).toBe(true);
    expect(errorOf(readJpeg(file(filled(1026))))).toContain('damaged');
  });
});

describe('the segments a decoder needs', () => {
  const file = (extra: Uint8Array) => join(SOI, extra, frame(3, 2), scan(), EOI);

  it.each([
    ['Huffman tables', 0xc4],
    ['quantisation tables', 0xdb],
    ['the restart interval', 0xdd],
  ])('are kept: %s', (_name, marker) => {
    const table = segment(marker, [1, 2, 3]);

    expect(cleaned(file(table))).toEqual(file(table));
  });

  // A line count after the scan, and what only kinds that are refused use.
  it.each([0xdc, 0xcc, 0xde, 0xdf])('are all that is kept: marker %i is not', (marker) => {
    expect(cleaned(file(segment(marker, 'SECRET')))).toEqual(join(SOI, frame(3, 2), scan(), EOI));
  });
});

describe('a profile in parts', () => {
  it('is put together by the number of each part, not their order in the file', () => {
    const parts = iccSegments(iccProfile('Display P3'), 3).toReversed();

    expect(valueOf(readJpeg(jpeg(...parts))).profile).toBe('Display P3');
  });
});

describe('the kinds of JPEG', () => {
  const file = (marker: number, precision = 8) =>
    join(SOI, frame(3, 2, 3, marker, precision), scan(), EOI);

  it.each([0xc0, 0xc1, 0xc2])('takes a frame of marker %i at 8 bits', (marker) => {
    expect(readJpeg(file(marker)).ok).toBe(true);
  });

  it.each([
    ['lossless', 0xc3, 8],
    ['hierarchical', 0xc5, 8],
    ['hierarchical progressive', 0xc6, 8],
    ['hierarchical lossless', 0xc7, 8],
    ['arithmetic', 0xc9, 8],
    ['arithmetic progressive', 0xca, 8],
    ['arithmetic lossless', 0xcb, 8],
    ['arithmetic hierarchical', 0xcd, 8],
    ['arithmetic hierarchical progressive', 0xce, 8],
    ['arithmetic hierarchical lossless', 0xcf, 8],
    ['12-bit', 0xc0, 12],
    ['12-bit progressive', 0xc2, 12],
  ])('refuses a %s one', (_name, marker, precision) => {
    expect(errorOf(readJpeg(file(marker, precision)))).toContain('8-bit');
  });
});

describe('the details of the structure', () => {
  const file = (...parts: Uint8Array[]) => join(SOI, ...parts, EOI);
  const plain = file(frame(3, 2), scan());

  it('goes on past each of the eight restart markers', () => {
    const restarts = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((number) => [0x11, 0xff, 0xd0 + number]);
    const whole = file(frame(3, 2), scan(restarts));

    expect(cleaned(whole)).toEqual(whole);
  });

  it.each([1, 2, 3])('keeps %i fill bytes inside a scan, before a byte of data', (fills) => {
    const whole = file(frame(3, 2), scan([0x11, ...Array<number>(fills).fill(0xff), 0, 0x22]));

    expect(cleaned(whole)).toEqual(whole);
  });

  it.each([
    ['a JFIF header longer than its fields', 0xe0, 'JFIF\0', [1, 1, 0, 0, 1, 0, 1, 0, 0]],
    ['an Adobe marker longer than its fields', 0xee, 'Adobe', [0, 100, 0, 0, 0, 0, 1]],
  ])('drops %s', (_name, marker, name, fields) => {
    const long = segment(marker, name, fields, 'SECRET');

    expect(cleaned(file(long, frame(3, 2), scan()))).toEqual(plain);
  });

  it('refuses a height above 12,000 px', () => {
    expect(errorOf(readJpeg(file(frame(2, 12_001), scan())))).toContain('12,000 px');
  });

  it('refuses two components, and takes one', () => {
    expect(errorOf(readJpeg(file(frame(3, 2, 2), scan())))).toContain('damaged');
    expect(readJpeg(file(frame(3, 2, 1), scan())).ok).toBe(true);
  });

  it('goes by the first EXIF where there are two', () => {
    const two = jpeg(exif({ orientation: 6 }), exif({ orientation: 3 }));

    expect(valueOf(readJpeg(two)).orientation).toBe(6);
  });

  it.each([true, false])('finds tags among many, little endian %s', (littleEndian) => {
    const tags = { littleEndian, others: 20 };
    const spaced = jpeg(exif({ ...tags, orientation: 6, colourSpace: 2 }));
    const indexed = jpeg(exif({ ...tags, interoperability: 'R03' }));

    expect(valueOf(readJpeg(spaced))).toMatchObject({ orientation: 6, width: 2000 });
    expect(valueOf(readJpeg(spaced)).warnings).toHaveLength(1);
    expect(valueOf(readJpeg(indexed)).warnings).toHaveLength(1);
  });

  it.each([2, 4] as const)('finds the name after another tag, version %i', (version) => {
    const file = jpeg(...iccSegments(iccProfile('Display P3', version, 'cprt')));

    expect(valueOf(readJpeg(file)).profile).toBe('Display P3');
  });
});
