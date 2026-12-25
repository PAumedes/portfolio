/**
 * A stand-in for the Images binding that does what its documentation says of the three options
 * the store uses: flip, then turn, then resize. It takes no notice of EXIF.
 */
import sharp from 'sharp';

async function transformed(source: Uint8Array, { flip, rotate, width }: ImageTransform) {
  let mirrored = sharp(source);
  if (flip?.includes('h')) mirrored = mirrored.flop();
  if (flip?.includes('v')) mirrored = mirrored.flip();
  const turned = await sharp(await mirrored.png().toBuffer())
    .rotate(rotate ?? 0)
    .png()
    .toBuffer();
  const resized = sharp(turned);
  return (width === undefined ? resized : resized.resize(width)).webp().toBuffer();
}

export const flippingImages = {
  input(stream: ReadableStream<Uint8Array>) {
    let asked: ImageTransform = {};
    const transformer = {
      transform(transform: ImageTransform) {
        asked = transform;
        return transformer;
      },
      async output() {
        const source = new Uint8Array(await new Response(stream).arrayBuffer());
        const bytes = new Uint8Array(await transformed(source, asked));
        return { response: () => new Response(bytes) };
      },
    };
    return transformer;
  },
} as unknown as ImagesBinding;
