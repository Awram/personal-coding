// Crossword puzzle model: numbering, words, navigation and checking. No DOM.
//
// A puzzle is { id, title, author, copyright, notes, source, width, height,
//   cells: [{ solution: 'A' | 'REBUS' | null (block), circle?: bool }],
//   clues: { across: { [num]: text }, down: { [num]: text } } }

export function isBlock(p, i) {
  return !p.cells[i] || p.cells[i].solution == null;
}

/** Add numbers and the list of words (with their cells and clues) to a puzzle. */
export function prepare(p) {
  const { width: W, height: H } = p;
  const numbers = new Array(W * H).fill(0);
  const words = [];
  const open = (r, c) => r >= 0 && c >= 0 && r < H && c < W && !isBlock(p, r * W + c);
  let n = 0;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (!open(r, c)) continue;
      const startsAcross = !open(r, c - 1) && open(r, c + 1);
      const startsDown = !open(r - 1, c) && open(r + 1, c);
      if (!startsAcross && !startsDown) continue;
      n += 1;
      numbers[r * W + c] = n;
      if (startsAcross) {
        const cells = [];
        for (let k = c; open(r, k); k++) cells.push(r * W + k);
        words.push({ dir: 'across', num: n, cells, clue: p.clues.across?.[n] ?? '' });
      }
      if (startsDown) {
        const cells = [];
        for (let k = r; open(k, c); k++) cells.push(k * W + c);
        words.push({ dir: 'down', num: n, cells, clue: p.clues.down?.[n] ?? '' });
      }
    }
  }
  // Across words first, then down, each in number order (the clue-list order).
  words.sort((a, b) => (a.dir === b.dir ? a.num - b.num : a.dir === 'across' ? -1 : 1));
  // For each cell, which across / down word it belongs to.
  const wordAt = { across: new Array(W * H).fill(-1), down: new Array(W * H).fill(-1) };
  words.forEach((w, wi) => w.cells.forEach((ci) => (wordAt[w.dir][ci] = wi)));
  return { ...p, numbers, words, wordAt };
}

export function answerOf(p, word) {
  return word.cells.map((i) => p.cells[i].solution).join('');
}

/** Is an entry right for a cell? Rebus cells also accept their first letter. */
export function isCorrect(p, i, entry) {
  const sol = p.cells[i].solution;
  if (!entry) return false;
  const e = entry.toUpperCase();
  return e === sol || (sol.length > 1 && e === sol[0]);
}

export function isFilled(p, entries) {
  return p.cells.every((c, i) => c.solution == null || !!entries[i]);
}

export function isSolved(p, entries) {
  return p.cells.every((c, i) => c.solution == null || isCorrect(p, i, entries[i]));
}

/** The word index under a cell in a direction, falling back to the other direction. */
export function wordFor(p, i, dir) {
  const wi = p.wordAt[dir][i];
  if (wi >= 0) return { wi, dir };
  const other = dir === 'across' ? 'down' : 'across';
  return { wi: p.wordAt[other][i], dir: other };
}

/**
 * Where the cursor goes after typing in cell `i` of word `wi`. `wasFull` says whether
 * the word was already complete before this keystroke (i.e. the solver is overwriting).
 *  - skipFilled: go to the next empty cell in the word, wrapping to earlier gaps.
 *  - When the keystroke completes the word, jump to the next unfinished word
 *    (if jumpToNext). When overwriting a full word, just step forward one cell.
 */
export function nextAfterTyping(p, entries, wi, i, { skipFilled = true, jumpToNext = true, wasFull = false } = {}) {
  const w = p.words[wi];
  const pos = w.cells.indexOf(i);
  const later = w.cells.slice(pos + 1);
  if (!skipFilled || wasFull) {
    if (later.length) return { wi, i: later[0] };
  } else {
    const gap = later.find((ci) => !entries[ci]) ?? w.cells.slice(0, pos).find((ci) => !entries[ci]);
    if (gap != null) return { wi, i: gap };
  }
  if (jumpToNext) return nextWord(p, entries, wi, 1, true) ?? { wi, i: later[0] ?? i };
  return { wi, i: later[0] ?? i };
}

/** Move to the next/previous word (`step` = 1 / -1), optionally skipping finished ones. */
export function nextWord(p, entries, wi, step = 1, skipFull = false) {
  const N = p.words.length;
  for (let k = 1; k <= N; k++) {
    const j = (((wi + step * k) % N) + N) % N;
    const w = p.words[j];
    const empty = w.cells.find((ci) => !entries[ci]);
    if (skipFull && empty == null) continue;
    return { wi: j, i: empty ?? w.cells[0] };
  }
  return null;
}

/** Neighbouring open cell in a grid direction (arrow keys). */
export function step(p, i, dr, dc) {
  const { width: W, height: H } = p;
  let r = Math.floor(i / W);
  let c = i % W;
  for (;;) {
    r += dr;
    c += dc;
    if (r < 0 || c < 0 || r >= H || c >= W) return i;
    if (!isBlock(p, r * W + c)) return r * W + c;
  }
}

/** Build a puzzle from rows of letters ('#' = block) and clues keyed by answer word. */
export function fromRows({ id, title, author = 'Game Box', rows, clues }) {
  const height = rows.length;
  const width = rows[0].length;
  const cells = rows.join('').split('').map((ch) => ({ solution: ch === '#' ? null : ch }));
  const base = { id, title, author, copyright: '', notes: '', source: 'original', width, height, cells, clues: { across: {}, down: {} } };
  const p = prepare(base);
  for (const w of p.words) {
    const ans = answerOf(p, w);
    base.clues[w.dir][w.num] = clues[ans] ?? '';
  }
  return prepare(base);
}
