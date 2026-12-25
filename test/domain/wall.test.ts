import { describe, expect, it } from 'vitest';
import { developInListOrder } from '../../src/domain/wall';
import { flatPaper, type Paper } from '../../src/domain/paper';
import { colour } from '../support/builders';

const pink = flatPaper(colour('#fde9fb'));
const green = flatPaper(colour('#b0c8a6'));
const plain = (paper: Paper) => ({ startsDeveloped: false, paper });
const developed = (paper: Paper) => ({ startsDeveloped: true, paper });

describe('developInListOrder', () => {
  it('keeps what each tile asks for when no two plain ones would merge', () => {
    expect(developInListOrder([plain(pink), plain(green), developed(pink), plain(pink)])).toEqual([
      false,
      false,
      true,
      false,
    ]);
  });

  it('develops a plain tile that would follow a plain one of the same paper', () => {
    expect(developInListOrder([plain(pink), plain(pink), plain(pink), plain(pink)])).toEqual([
      false,
      true,
      false,
      true,
    ]);
  });

  it('compares papers by their colours, not by identity', () => {
    const again = flatPaper(colour('#fde9fb'));

    expect(developInListOrder([plain(pink), plain(again)])).toEqual([false, true]);
  });
});
