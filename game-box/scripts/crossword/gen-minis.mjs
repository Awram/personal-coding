// Generates candidate 5x5 mini grids from common English words. Clues are written by
// hand afterwards into src/games/crossword/originals.js; this only proposes fills.
// Usage: node scripts/crossword/gen-minis.mjs [count] [seed] > candidates.txt
import wl from 'wordlist-english';

const COUNT = Number(process.argv[2] || 40);
let seed = Number(process.argv[3] || 7);
const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);

// Commonness score: 3 = very common, 2 = common, 1 = known but less common.
const score = new Map();
for (const [k, s] of [['english/35', 1], ['english/20', 2], ['english/10', 3]]) {
  for (const w of wl[k]) if (/^[a-z]{3,5}$/.test(w)) score.set(w.toUpperCase(), s);
}
// Words that make poor answers (abbreviation-like, awkward plurals, offensive or dull).
const BLOCK = new Set(['ASS', 'ASSES', 'SEXY', 'NAZI', 'DAMN', 'HELL', 'KILL', 'GOD', 'GODS']);
for (const w of BLOCK) score.delete(w);

const byLen = new Map();
for (const [w, s] of score) {
  if (!byLen.has(w.length)) byLen.set(w.length, []);
  byLen.get(w.length).push({ w, s });
}

// Cache of pattern ("C.T..") -> matching words, so each lookup is fast.
const patCache = new Map();
function matching(pat, minScore) {
  const key = `${pat}|${minScore}`;
  let hit = patCache.get(key);
  if (!hit) {
    hit = (byLen.get(pat.length) || []).filter(({ w, s }) => s >= minScore && [...pat].every((ch, i) => ch === '.' || ch === w[i]));
    patCache.set(key, hit);
  }
  return hit;
}

const PATTERNS = [
  ['#....', '.....', '.....', '.....', '....#'],
  ['....#', '.....', '.....', '.....', '#....'],
  ['#...#', '.....', '.....', '.....', '#...#'],
  ['##...', '#....', '.....', '....#', '...##'],
  ['...##', '....#', '.....', '#....', '##...'],
];

function slots(pattern) {
  const out = [];
  const H = pattern.length;
  const W = pattern[0].length;
  const open = (r, c) => r >= 0 && c >= 0 && r < H && c < W && pattern[r][c] !== '#';
  for (let r = 0; r < H; r++)
    for (let c = 0; c < W; c++) {
      if (!open(r, c)) continue;
      if (!open(r, c - 1) && open(r, c + 1)) {
        const cells = [];
        for (let k = c; open(r, k); k++) cells.push([r, k]);
        out.push({ dir: 'A', cells });
      }
      if (!open(r - 1, c) && open(r + 1, c)) {
        const cells = [];
        for (let k = r; open(k, c); k++) cells.push([k, c]);
        out.push({ dir: 'D', cells });
      }
    }
  return out;
}

function fill(pattern, minScore, used) {
  const sl = slots(pattern);
  const grid = pattern.map((row) => row.split('').map((ch) => (ch === '#' ? '#' : null)));
  const chosen = new Set();
  let nodes = 0;
  const candidates = (s) => {
    const pat = s.cells.map(([r, c]) => grid[r][c] || '.').join('');
    return matching(pat, minScore).filter(({ w }) => !chosen.has(w));
  };
  const solve = () => {
    if (++nodes > 20000) return false;
    // Most constrained slot first
    let best = null;
    let bestList = null;
    for (const s of sl) {
      if (s.cells.every(([r, c]) => grid[r][c] !== null)) {
        const w = s.cells.map(([r, c]) => grid[r][c]).join('');
        if (!score.has(w) || (chosen.has(w) && !s.word)) return false;
        continue;
      }
      const list = candidates(s);
      if (!list.length) return false;
      if (!best || list.length < bestList.length) {
        best = s;
        bestList = list;
      }
    }
    if (!best) return true;
    // Prefer common words not used in earlier puzzles, with some randomness.
    bestList.sort((a, b) => b.s - a.s + (used.has(a.w) ? 1.5 : 0) - (used.has(b.w) ? 1.5 : 0) + (rand() - 0.5) * 1.5);
    for (const { w } of bestList.slice(0, 40)) {
      const prev = best.cells.map(([r, c]) => grid[r][c]);
      best.cells.forEach(([r, c], i) => (grid[r][c] = w[i]));
      chosen.add(w);
      best.word = w;
      if (solve()) return true;
      chosen.delete(w);
      best.word = null;
      best.cells.forEach(([r, c], i) => (grid[r][c] = prev[i]));
    }
    return false;
  };
  if (!solve()) return null;
  const words = sl.map((s) => s.cells.map(([r, c]) => grid[r][c]).join(''));
  if (new Set(words).size !== words.length) return null;
  const avg = words.reduce((a, w) => a + score.get(w), 0) / words.length;
  return { rows: grid.map((r) => r.join('')), words, avg };
}

const used = new Set();
const results = [];
let attempts = 0;
while (results.length < COUNT && attempts < COUNT * 20) {
  attempts++;
  const pattern = PATTERNS[attempts % PATTERNS.length];
  const r = fill(pattern, 2, used) || fill(pattern, 1, used);
  if (!r || r.avg < 2) continue;
  if (r.words.filter((w) => used.has(w)).length > 1) continue;
  r.words.forEach((w) => used.add(w));
  results.push(r);
}
for (const [i, r] of results.entries()) {
  console.log(`#${i + 1} avg ${r.avg.toFixed(2)}`);
  console.log(r.rows.join('\n'));
  console.log(r.words.join(' '));
  console.log();
}
