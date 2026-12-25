/** What brings a stored picture upright. The flip comes before the turn, as Images applies them. */
export interface Turn {
  readonly flip?: 'h' | 'v';
  /** Degrees clockwise. */
  readonly rotate?: 90 | 180 | 270;
}

/** By EXIF orientation. */
const TURNS: Readonly<Record<number, Turn>> = {
  2: { flip: 'h' },
  3: { rotate: 180 },
  4: { flip: 'v' },
  5: { flip: 'h', rotate: 270 },
  6: { rotate: 90 },
  7: { flip: 'h', rotate: 90 },
  8: { rotate: 270 },
};

export const uprightTurn = (orientation: number): Turn => TURNS[orientation] ?? {};
