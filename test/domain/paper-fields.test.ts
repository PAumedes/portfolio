import { describe, expect, it } from 'vitest';
import { paperFromFields } from '../../src/domain/paper-fields';

const read = (fields: Record<string, string>) => paperFromFields(new URLSearchParams(fields));

describe('a paper from the fields of a form', () => {
  it('has the first colour and each other that is in use', () => {
    const paper = read({
      direction: 'vertical',
      colour0: '#112233',
      colour1: '#445566',
      use2: 'on',
      colour2: '#778899',
      position2: '80',
    });

    expect(paper).toEqual({
      ok: true,
      value: {
        direction: 'vertical',
        stops: [
          { colour: '#112233', position: 0 },
          { colour: '#778899', position: 80 },
        ],
      },
    });
  });

  it.each([
    [{ direction: 'up' }, 'direction', 'direction'],
    [{ colour0: 'red' }, 'colour0', 'colour'],
    [{ position0: '101' }, 'paper', 'positions'],
  ])('names the field that is wrong for %o', (change, field, problem) => {
    expect(read({ direction: 'vertical', colour0: '#112233', ...change })).toEqual({
      ok: false,
      field,
      problem,
    });
  });
});
