import { describe, expect, it } from 'vitest';
import { createPaper, flatPaper } from '../../src/domain/paper';
import { fieldsOfPaper, paperFromFields } from '../../src/domain/paper-fields';
import { colour } from '../support/builders';
import { valueOf } from '../support/result';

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

describe('the fields of a paper', () => {
  it.each([
    ['flat', flatPaper(colour('#02080a'))],
    [
      'graded',
      valueOf(
        createPaper('horizontal', [
          { colour: colour('#112233'), position: 0 },
          { colour: colour('#445566'), position: 35 },
          { colour: colour('#778899'), position: 100 },
        ]),
      ),
    ],
  ])('read back as the same %s paper', (_what, paper) => {
    expect(paperFromFields(new URLSearchParams(fieldsOfPaper(paper)))).toEqual({
      ok: true,
      value: paper,
    });
  });
});
