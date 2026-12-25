/** Real JPEG files of a flat colour, made by the local Images binding from a PNG built here. */
import { env } from 'cloudflare:workers';

/** The bytes as the Images binding takes them. */
export const streamOf = (bytes: Uint8Array): ReadableStream<Uint8Array> =>
  new Blob([bytes]).stream() as ReadableStream<Uint8Array>;

export async function picture(width: number, height: number): Promise<Uint8Array> {
  const result = await env.IMAGES.input(streamOf(await png(width, height))).output({
    format: 'image/jpeg',
  });
  return new Uint8Array(await result.response().arrayBuffer());
}

async function png(width: number, height: number): Promise<Uint8Array> {
  // Each row is a filter byte and then three bytes of colour for each pixel.
  const rows = new Uint8Array((width * 3 + 1) * height).fill(0x80);
  for (let row = 0; row < height; row++) rows[row * (width * 3 + 1)] = 0;
  const data = new Blob([rows]).stream().pipeThrough(new CompressionStream('deflate'));
  const header = new Uint8Array([...four(width), ...four(height), 8, 2, 0, 0, 0]);
  return new Uint8Array([
    ...[0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    ...chunk('IHDR', header),
    ...chunk('IDAT', new Uint8Array(await new Response(data).arrayBuffer())),
    ...chunk('IEND', new Uint8Array()),
  ]);
}

const four = (value: number) => [24, 16, 8, 0].map((bits) => (value >>> bits) & 0xff);

function chunk(type: string, data: Uint8Array): number[] {
  const body = [...Array.from(type, (letter) => letter.charCodeAt(0)), ...data];
  let crc = 0xffffffff;
  for (const byte of body) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return [...four(data.length), ...body, ...four((crc ^ 0xffffffff) >>> 0)];
}
