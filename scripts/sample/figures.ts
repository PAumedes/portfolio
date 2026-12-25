/** Draws an abstract figure on an even backdrop, so a sample looks like the real thing. */
import sharp from 'sharp';
import type { Paper } from '../../src/domain/paper';
import type { Figure } from './built-in';

export interface Size {
  readonly width: number;
  readonly height: number;
}

/** Head centre and radius, as parts of the height. */
const POSES = {
  tight: { y: 0.29, radius: 0.21 },
  close: { y: 0.4, radius: 0.19 },
  half: { y: 0.34, radius: 0.13 },
  standing: { y: 0.2, radius: 0.065 },
} as const;

export async function drawFigure(figure: Figure, size: Size, paper: Paper): Promise<Buffer> {
  return sharp(Buffer.from(svg(figure, size, paper)))
    .jpeg({ quality: 86, chromaSubsampling: '4:4:4' })
    .toBuffer();
}

function svg(figure: Figure, { width, height }: Size, paper: Paper): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    backdrop(paper) +
    scenery(figure, width, height) +
    person(figure, width, height) +
    '</svg>'
  );
}

/** The same stops as the CSS of the paper, so the edges meet. */
function backdrop({ direction, stops }: Paper): string {
  const [x2, y2] = direction === 'horizontal' ? [1, 0] : [0, 1];
  const list = stops
    .map(({ colour, position }) => `<stop offset="${position}%" stop-color="${colour}"/>`)
    .join('');
  return (
    `<defs><linearGradient id="paper" x1="0" y1="0" x2="${x2}" y2="${y2}">${list}</linearGradient></defs>` +
    '<rect width="100%" height="100%" fill="url(#paper)"/>'
  );
}

function scenery({ scenery: colours = [] }: Figure, width: number, height: number): string {
  return colours
    .map((colour, index) => {
      const x = width * (0.12 + index * 0.3);
      const top = height * (0.45 - ((index * 2) % 3) * 0.16);
      return `<rect x="${x}" y="${top}" width="${width * 0.22}" height="${height - top}" fill="${colour}"/>`;
    })
    .join('');
}

function person(figure: Figure, width: number, height: number): string {
  const pose = POSES[figure.pose];
  const x = (figure.x / 100) * width;
  const y = pose.y * height;
  const r = pose.radius * height;
  const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string) =>
    `<ellipse cx="${x + cx * r}" cy="${y + cy * r}" rx="${rx * r}" ry="${ry * r}" fill="${fill}"/>`;
  const shape = (points: [number, number][], fill: string) =>
    `<path fill="${fill}" d="M${points.map(([px, py]) => `${x + px * r} ${y + py * r}`).join('L')}Z"/>`;
  const bottom = (height - y) / r;
  // A standing figure narrows to two legs; the others fill the frame from the shoulders down.
  const body =
    figure.pose === 'standing'
      ? shape(
          [
            [-1.5, 1.8],
            [1.5, 1.8],
            [1.2, 5.5],
            [1.7, bottom],
            [0.5, bottom],
            [0, 6.5],
            [-0.5, bottom],
            [-1.7, bottom],
            [-1.2, 5.5],
          ],
          figure.cloth,
        )
      : shape(
          [
            [-0.8, 1.6],
            [0.8, 1.6],
            [2, 2.3],
            [2.3, bottom],
            [-2.3, bottom],
            [-2, 2.3],
          ],
          figure.cloth,
        );
  return [
    ellipse(0, 0.15, 1.2, 1.45, figure.hair),
    body,
    shape(
      [
        [-0.38, 0.8],
        [0.38, 0.8],
        [0.44, 2],
        [-0.44, 2],
      ],
      figure.skin,
    ),
    ellipse(0, 0, 0.85, 1.12, figure.skin),
    ellipse(-0.35, -0.12, 0.2, 0.09, figure.lips),
    ellipse(0.35, -0.12, 0.2, 0.09, figure.lips),
    ellipse(-0.35, -0.08, 0.13, 0.065, '#1c1210'),
    ellipse(0.35, -0.08, 0.13, 0.065, '#1c1210'),
    ellipse(0, 0.58, 0.28, 0.12, figure.lips),
    ellipse(-0.3, -0.85, 0.9, 0.42, figure.hair),
  ].join('');
}
