/** What an ICC colour profile and EXIF say about the colours of a photo. */

/** The description of an ICC profile, or null where it has none that can be read. */
export function profileName(profile: Uint8Array): string | null {
  const tags = uint32(profile, 128) ?? 0;
  for (let index = 0; index < Math.min(tags, 100); index++) {
    const entry = 132 + index * 12;
    if (ascii(profile, entry, 4) !== 'desc') continue;
    const at = uint32(profile, entry + 4);
    return at === undefined ? null : description(profile, at);
  }
  return null;
}

/** Version 2 writes a `desc` tag in ASCII, version 4 an `mluc` tag in UTF-16. */
function description(profile: Uint8Array, at: number): string | null {
  const type = ascii(profile, at, 4);
  if (type === 'desc') return clean(ascii(profile, at + 12, uint32(profile, at + 8) ?? 0));
  if (type !== 'mluc') return null;
  const length = uint32(profile, at + 20) ?? 0;
  const offset = uint32(profile, at + 24) ?? 0;
  const letters = profile.subarray(at + offset, at + offset + Math.min(length, 512));
  let name = '';
  for (let index = 0; index + 1 < letters.length; index += 2) {
    name += String.fromCharCode(((letters[index] ?? 0) << 8) | (letters[index + 1] ?? 0));
  }
  return clean(name);
}

const clean = (name: string): string | null => name.replaceAll('\0', '').trim() || null;

const ascii = (data: Uint8Array, at: number, length: number): string =>
  String.fromCharCode(...data.subarray(at, at + Math.min(length, 256)));

function uint32(data: Uint8Array, at: number): number | undefined {
  if (at + 4 > data.length) return undefined;
  return new DataView(data.buffer, data.byteOffset + at, 4).getUint32(0);
}

/** A warning where the colours may not come out as they went in, or null. */
export function colourWarning(profile: string | null, taggedAdobeRgb: boolean): string | null {
  if (profile !== null && /srgb|61966/i.test(profile)) return null;
  const found =
    profile !== null
      ? `The colour profile is "${profile}"`
      : taggedAdobeRgb
        ? 'The camera marked this as Adobe RGB and there is no colour profile'
        : null;
  return found && `${found}, so colours may shift. Export as sRGB.`;
}
