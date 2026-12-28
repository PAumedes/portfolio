/**
 * The built-in sample: invented series, people and publication, and a description of the
 * abstract figure that stands in for each photo. It has the shape of an owner's manifest.json,
 * plus the `figure` that scripts/sample/figures.ts draws.
 */

export interface Figure {
  /** Where the head is, in percent of the width. */
  readonly x: number;
  /** `tight` is a close crop, with dark hair up to the top edge. */
  readonly pose: 'tight' | 'close' | 'half' | 'standing';
  readonly skin: string;
  readonly hair: string;
  readonly cloth: string;
  readonly lips: string;
  /** Blocks of colour behind, for places without a plain backdrop. */
  readonly scenery?: readonly string[];
}

// About as large as the largest size served, so that every width is made of them.
const TALL = { width: 2000, height: 3000 };
const WIDE = { width: 3000, height: 2000 };

function shot(
  file: string,
  shape: { width: number; height: number },
  figure: Figure,
  alt: [es: string, en: string],
  extra: object = {},
) {
  const [es, en] = alt;
  // The face sits high in the frame; keep it there when cropping.
  const focus = { x: figure.x, y: { tight: 25, close: 33, half: 33, standing: 20 }[figure.pose] };
  return { file, ...shape, figure, alt: { es, en }, focus, ...extra };
}

const figure = (
  pose: Figure['pose'],
  x: number,
  [skin, hair, cloth, lips]: [string, string, string, string],
  scenery?: string[],
): Figure => ({ pose, x, skin, hair, cloth, lips, ...(scenery && { scenery }) });

const credit = (person: string, role: string) => ({ person, role });

const blend = (direction: 'horizontal' | 'vertical', ...stops: [string, number][]) => ({
  direction,
  stops: stops.map(([colour, position]) => ({ colour, position })),
});

const MINT = '#b0c8a6';
const BUTTER = '#ead9b1';

export const BUILT_IN = {
  series: [
    {
      title: { es: 'Lila', en: 'Lilac' },
      category: 'beauty',
      paper: '#fde9fb',
      ink: '#a3125f',
      layout: 'cover',
      credits: [
        credit('Invented Model One', 'model'),
        credit('Invented Agency', 'agency'),
        credit('Invented Makeup Artist', 'makeup'),
        credit('Invented Hair Stylist', 'hair'),
        credit('Invented Retouch Studio', 'retouch'),
      ],
      photos: [
        shot(
          'lilac-wind.jpg',
          WIDE,
          figure('close', 34, ['#d9a58c', '#3a1f2b', '#f4c3ea', '#b0136a']),
          ['Figura abstracta sobre papel lila', 'Abstract figure on lilac paper'],
          { home: 0, developed: true, title: { es: 'Lila, viento', en: 'Lilac, wind' } },
        ),
        shot(
          'lilac-front.jpg',
          TALL,
          figure('half', 50, ['#e0ac93', '#2b1a22', '#d977c0', '#a3125f']),
          ['Figura de frente sobre lila', 'Figure facing forward on lilac'],
          { developed: true },
        ),
        shot(
          'lilac-close.jpg',
          TALL,
          figure('close', 52, ['#d9a58c', '#4a2430', '#e9a8dc', '#c2187a']),
          ['Primer plano abstracto sobre lila', 'Abstract close-up on lilac'],
          { title: { es: 'Lila, cerca', en: 'Lilac, close' }, paper: '#a3125f', ink: '#ffe3f3' },
        ),
        shot(
          'lilac-profile.jpg',
          TALL,
          figure('half', 46, ['#dca68d', '#231219', '#b54f97', '#a3125f']),
          ['Figura con pelo largo sobre lila', 'Figure with long hair on lilac'],
        ),
      ],
    },
    {
      title: { es: 'Menta y manteca', en: 'Mint, butter' },
      category: 'beauty',
      paper: blend('horizontal', [MINT, 50], [BUTTER, 50]),
      ink: '#7a0d0a',
      layout: 'pair',
      credits: [
        credit('Invented Makeup Artist', 'makeup'),
        credit('Invented Makeup Artist', 'hair'),
      ],
      photos: [
        shot(
          'mint.jpg',
          TALL,
          figure('tight', 50, ['#e3b49a', '#3b2318', '#5f8f6a', '#b3201a']),
          ['Figura sobre papel menta', 'Figure on mint paper'],
          { home: 0, title: { es: 'Menta', en: 'Mint' }, paper: MINT, ink: '#7a0d0a' },
        ),
        shot(
          'butter.jpg',
          TALL,
          figure('close', 50, ['#c98f6d', '#2a1a10', '#c7a449', '#8c2f1d']),
          ['Figura sobre papel manteca', 'Figure on butter paper'],
          {
            home: 1,
            developed: true,
            title: { es: 'Manteca', en: 'Butter' },
            paper: BUTTER,
            ink: '#5b2420',
          },
        ),
      ],
    },
    {
      title: { es: 'Gloss', en: 'Gloss' },
      category: 'beauty',
      paper: '#7d2f31',
      ink: '#ffd9cf',
      layout: 'pair',
      photos: [
        shot(
          'gloss-front.jpg',
          TALL,
          figure('close', 50, ['#e0a991', '#1e0d0d', '#b8506a', '#e8566d']),
          ['Figura de frente sobre rojo', 'Figure facing forward on red'],
          { home: 0, developed: true },
        ),
        shot(
          'gloss-cheek.jpg',
          TALL,
          figure('close', 47, ['#d69a83', '#2a1210', '#a8404a', '#f07a8a']),
          ['Figura de tres cuartos sobre rojo', 'Three-quarter figure on red'],
          { home: 1, title: { es: 'Gloss, mejilla', en: 'Gloss, cheek' } },
        ),
        shot(
          'gloss-still.jpg',
          TALL,
          figure('half', 50, ['#dda48c', '#140808', '#5a1c22', '#d8455c']),
          ['Figura quieta sobre rojo', 'Still figure on red'],
        ),
      ],
    },
    {
      title: { es: 'Sastrería', en: 'Tailoring' },
      category: 'test',
      paper: blend(
        'vertical',
        ['#e7e6e4', 0],
        ['#e6e5e3', 35],
        ['#e2e1df', 60],
        ['#dedddb', 80],
        ['#d2cdc9', 100],
      ),
      ink: '#14110f',
      layout: 'single',
      credits: [
        credit('Invented Model Two', 'model'),
        credit('Invented Agency', 'agency'),
        credit('Invented Stylist', 'styling'),
      ],
      photos: [
        shot(
          'tailoring-stand.jpg',
          TALL,
          figure('standing', 50, ['#c9936f', '#17110e', '#201d1c', '#8f3b34']),
          ['Figura de pie con traje negro', 'Standing figure in a black suit'],
          { home: 0, developed: true },
        ),
        shot(
          'tailoring-floor.jpg',
          WIDE,
          figure('half', 40, ['#cf9a77', '#1c1410', '#262322', '#97413a']),
          ['Figura con saco negro', 'Figure in a black jacket'],
          { title: { es: 'Sastrería, piso', en: 'Tailoring, floor' } },
        ),
        shot(
          'tailoring-crouch.jpg',
          TALL,
          figure('half', 54, ['#c68f6b', '#140e0b', '#1a1817', '#8a352f']),
          ['Figura agachada de negro', 'Crouching figure in black'],
        ),
      ],
    },
    {
      title: { es: 'Gris', en: 'Grey' },
      category: 'test',
      paper: blend(
        'vertical',
        ['#b2aba5', 0],
        ['#bcb5af', 20],
        ['#c0b9b3', 45],
        ['#b9b2ac', 70],
        ['#a29b95', 100],
      ),
      ink: '#14110f',
      layout: 'single',
      credits: [credit('Invented Model One', 'model'), credit('Invented Makeup Artist', 'makeup')],
      photos: [
        shot(
          'grey.jpg',
          TALL,
          figure('half', 50, ['#cfa18a', '#c9b084', '#171514', '#8f4a44']),
          ['Figura rubia sobre gris', 'Blonde figure on grey'],
          { home: 0, developed: true },
        ),
        shot(
          'grey-close.jpg',
          TALL,
          figure('close', 50, ['#c89882', '#bfa479', '#211e1d', '#884039']),
          ['Primer plano sobre gris', 'Close-up on grey'],
        ),
      ],
    },
    {
      title: { es: 'Costa', en: 'Coast' },
      category: 'editorial',
      paper: blend(
        'vertical',
        ['#023867', 0],
        ['#023c68', 18],
        ['#02506b', 38],
        ['#026078', 50],
        ['#40818f', 62],
        ['#558f9c', 74],
        ['#6f9ea6', 90],
        ['#69979f', 100],
      ),
      ink: '#ffffff',
      layout: 'single',
      photos: [
        shot(
          'coast.jpg',
          TALL,
          figure('standing', 50, ['#c88a68', '#2c1a12', '#f2efe8', '#9c3f33']),
          ['Figura de blanco contra el cielo', 'Figure in white against the sky'],
          { home: 0, developed: true },
        ),
        shot(
          'coast-dusk.jpg',
          TALL,
          figure('half', 48, ['#bd7f5e', '#24150f', '#e9e2d3', '#93382c']),
          ['Figura al atardecer', 'Figure at dusk'],
          { title: { es: 'Costa, tarde', en: 'Coast, dusk' }, paper: '#1c2540', ink: '#f0b46a' },
        ),
      ],
    },
    {
      title: { es: 'Ciudad', en: 'City' },
      category: 'editorial',
      publication: 'Invented Magazine',
      paper: '#6b2412',
      ink: '#fbe6bd',
      layout: 'framed',
      credits: [
        credit('Invented Model Two', 'model'),
        credit('Invented Stylist', 'styling'),
        credit('Invented Retouch Studio', 'retouch'),
      ],
      photos: [
        shot(
          'city-low.jpg',
          TALL,
          figure(
            'standing',
            55,
            ['#d1a088', '#3a2014', '#f4efe6', '#a33a2c'],
            ['#2a5569', '#8e3a22', '#d8c4a0'],
          ),
          ['Figura de blanco ante una torre', 'Figure in white before a tower'],
          { home: 0, developed: true, paper: '#6b2412' },
        ),
        shot(
          'city-wall.jpg',
          TALL,
          figure(
            'half',
            46,
            ['#c9957c', '#2e1a10', '#efe8dc', '#98342a'],
            ['#7c2f1c', '#b0573a', '#2a5569'],
          ),
          ['Figura apoyada en un muro', 'Figure leaning on a wall'],
          { home: 1 },
        ),
        shot(
          'city-street.jpg',
          WIDE,
          figure(
            'standing',
            62,
            ['#c38d72', '#22130c', '#e8e0d0', '#8e2f26'],
            ['#2a5569', '#4d7488', '#8e3a22'],
          ),
          ['Figura en la calle', 'Figure in the street'],
          { developed: true },
        ),
      ],
    },
    {
      title: { es: 'Borrador', en: 'Draft' },
      category: 'test',
      paper: '#066349',
      ink: '#ffe27a',
      layout: 'single',
      published: false,
      photos: [
        shot('draft.jpg', TALL, figure('half', 50, ['#cfa18a', '#101010', '#0b3b2d', '#a02a2a']), [
          'Borrador sin publicar',
          'Unpublished draft',
        ]),
      ],
    },
  ],
};
