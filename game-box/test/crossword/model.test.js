import { describe, it, expect } from 'vitest';
import { ORIGINALS } from '../../src/games/crossword/originals.js';
import { fromRows, answerOf, nextAfterTyping, nextWord, isSolved, step } from '../../src/games/crossword/model.js';
import { parsePuz, parseIpuz } from '../../src/games/crossword/formats.js';

const build = (o, i) => fromRows({ id: `mini-${i + 1}`, title: `Mini #${i + 1}`, rows: o.rows, clues: o.clues });

describe('original minis', () => {
  it('has at least 30 puzzles', () => expect(ORIGINALS.length).toBeGreaterThanOrEqual(30));

  ORIGINALS.forEach((o, i) => {
    it(`mini #${i + 1} is a valid 5x5 with a clue for every answer and no spare clues`, () => {
      expect(o.rows).toHaveLength(5);
      o.rows.forEach((r) => expect(r).toMatch(/^[A-Z#]{5}$/));
      const p = build(o, i);
      const answers = p.words.map((w) => answerOf(p, w));
      expect(new Set(answers).size).toBe(answers.length);
      for (const w of p.words) expect(w.clue, `${w.num}${w.dir[0]} ${answerOf(p, w)}`).not.toBe('');
      expect(Object.keys(o.clues).sort()).toEqual([...answers].sort());
    });
  });
});

describe('navigation', () => {
  const p = build(ORIGINALS[0], 0); // EACH# / ALLOW / STOLE / TENDS / #REST
  const empty = new Array(25).fill('');

  it('numbers the grid like a printed crossword', () => {
    expect(p.words.filter((w) => w.dir === 'across').map((w) => w.num)).toEqual([1, 5, 7, 8, 9]);
    expect(p.words.filter((w) => w.dir === 'down').map((w) => w.num)).toEqual([1, 2, 3, 4, 6]);
  });

  it('moves to the next empty cell, then the next unfinished word', () => {
    const e = [...empty];
    e[0] = 'E';
    expect(nextAfterTyping(p, e, 0, 0)).toEqual({ wi: 0, i: 1 });
    const full = [...empty];
    'EAC'.split('').forEach((ch, k) => (full[k] = ch));
    full[3] = 'H';
    const nxt = nextAfterTyping(p, full, 0, 3);
    expect(p.words[nxt.wi].num).toBe(5);
  });

  it('skips filled cells but steps one cell when overwriting a full word', () => {
    const e = [...empty];
    e[0] = 'E';
    e[2] = 'C';
    e[1] = 'A';
    expect(nextAfterTyping(p, e, 0, 1)).toEqual({ wi: 0, i: 3 });
    e[3] = 'H';
    expect(nextAfterTyping(p, e, 0, 1, { wasFull: true })).toEqual({ wi: 0, i: 2 });
  });

  it('wraps word order and arrow keys stop at blocks', () => {
    expect(nextWord(p, empty, p.words.length - 1, 1).wi).toBe(0);
    expect(step(p, 3, 0, 1)).toBe(3); // cell 4 is a block, nothing beyond
  });

  it('knows when it is solved', () => {
    const sol = p.cells.map((c) => c.solution || '');
    expect(isSolved(p, sol)).toBe(true);
    sol[6] = 'Z';
    expect(isSolved(p, sol)).toBe(false);
  });
});

/** Build a minimal .puz file in memory for the parser test. */
function makePuz({ width, height, solution, title, author, copyright, clues, notes = '' }) {
  const enc = (s) => [...new TextEncoder().encode(s), 0];
  const size = width * height;
  const header = new Uint8Array(0x34);
  header.set(new TextEncoder().encode('ACROSS&DOWN\0'), 0x02);
  header.set(new TextEncoder().encode('1.3\0'), 0x18);
  header[0x2c] = width;
  header[0x2d] = height;
  new DataView(header.buffer).setUint16(0x2e, clues.length, true);
  const sol = new TextEncoder().encode(solution);
  const state = new TextEncoder().encode(solution.replace(/[A-Z]/g, '-'));
  const strings = [...enc(title), ...enc(author), ...enc(copyright), ...clues.flatMap(enc), ...enc(notes)];
  const out = new Uint8Array(0x34 + 2 * size + strings.length);
  out.set(header, 0);
  out.set(sol, 0x34);
  out.set(state, 0x34 + size);
  out.set(strings, 0x34 + 2 * size);
  return out;
}

describe('file import', () => {
  it('reads a .puz file and assigns clues in cell order', () => {
    // CAT / O.A / WEB: 1A CAT, 1D COW, 2D TAB, 3A WEB
    const bytes = makePuz({
      width: 3,
      height: 3,
      solution: 'CAT' + 'O.A' + 'WEB',
      title: 'Tiny',
      author: 'Tester',
      copyright: '(c) nobody',
      clues: ['Feline', 'Farm animal', 'Levy', "Spider's home"],
    });
    const p = parsePuz(bytes);
    expect(p.title).toBe('Tiny');
    expect(p.cells[4].solution).toBeNull();
    expect(p.clues.across).toEqual({ 1: 'Feline', 3: "Spider's home" });
    expect(p.clues.down).toEqual({ 1: 'Farm animal', 2: 'Levy' });
  });

  it('reads an .ipuz file', () => {
    const p = parseIpuz({
      kind: ['http://ipuz.org/crossword#1'],
      dimensions: { width: 3, height: 3 },
      puzzle: [[1, 0, 2], [0, '#', 0], [3, 0, 0]],
      solution: [['C', 'A', 'T'], ['O', '#', 'A'], ['W', 'E', 'B']],
      clues: { Across: [[1, 'Feline'], [3, 'Spider’s home']], Down: [{ number: 1, clue: 'Farm animal' }, [2, 'Levy']] },
      title: 'Tiny ipuz',
    });
    expect(p.cells[4].solution).toBeNull();
    expect(p.clues.down[1]).toBe('Farm animal');
    expect(p.clues.across[3]).toBe('Spider’s home');
  });
});
