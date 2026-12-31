/**
 * A stand-in for the Images binding that does what its documentation says of the options the
 * store uses. Each transform is applied to what the one before made, and within one the trim
 * comes first, then the flip, the turn and the resize. It takes no notice of EXIF.
 */
import sharp, { type Sharp } from 'sharp';

/** The picture after one step, as a PNG, so that the next works on what this one made. */
async function stepped(source: Uint8Array, step: ImageTransform): Promise<Uint8Array> {
  const { trim, flip, rotate, width, height, fit, background } = step;
  const png = (image: Sharp) => image.png().toBuffer();
  let picture = source;
  if (typeof trim === 'object') {
    const { left = 0, top = 0, width: across = 0, height: down = 0 } = trim;
    picture = await png(sharp(picture).extract({ left, top, width: across, height: down }));
  }
  if (flip?.includes('h')) picture = await png(sharp(picture).flop());
  if (flip?.includes('v')) picture = await png(sharp(picture).flip());
  if (rotate) picture = await png(sharp(picture).rotate(rotate));
  if (width === undefined) return picture;
  const resized = {
    fit: fit === 'pad' ? 'contain' : fit === 'cover' ? 'cover' : 'inside',
  } as const;
  return png(
    sharp(picture).resize(width, height ?? null, {
      ...resized,
      ...(background === undefined ? {} : { background }),
    }),
  );
}

async function transformed(source: Uint8Array, steps: ImageTransform[], format: string) {
  let picture = source;
  for (const step of steps) picture = await stepped(picture, step);
  const image = sharp(picture);
  return (format === 'image/jpeg' ? image.jpeg({ quality: 95 }) : image.webp()).toBuffer();
}

export const flippingImages = {
  input(stream: ReadableStream<Uint8Array>) {
    const steps: ImageTransform[] = [];
    const transformer = {
      transform(transform: ImageTransform) {
        steps.push(transform);
        return transformer;
      },
      async output({ format }: ImageOutputOptions) {
        const source = new Uint8Array(await new Response(stream).arrayBuffer());
        const bytes = new Uint8Array(await transformed(source, steps, format));
        return { response: () => new Response(bytes) };
      },
    };
    return transformer;
  },
} as unknown as ImagesBinding;
