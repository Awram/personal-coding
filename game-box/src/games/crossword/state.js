// Saved crossword data, kept on this device only.
//  crossword:v1       settings, per-puzzle progress, daily picks, streak
//  crossword:imports  puzzles the player imported from .puz / .ipuz files
import { store, todayKey } from '../../box/box.js';
import { fromRows, prepare } from './model.js';
import { ORIGINALS } from './originals.js';

const KEY = 'crossword:v1';
const IMPORTS = 'crossword:imports';
// Day 0 of the daily rotation. Changing it reshuffles which mini is "today's".
const EPOCH = new Date(2026, 0, 1);

export const DEFAULT_SETTINGS = {
  skipFilled: true, // typing skips squares that already have a letter
  jumpToNext: true, // finishing a word jumps to the next unfinished clue
  autocheck: false, // mark wrong letters as you type
  showTimer: true,
};

export function emptyState() {
  return { settings: { ...DEFAULT_SETTINGS }, progress: {}, daily: {}, streak: { current: 0, best: 0, lastDate: null } };
}

export function load() {
  const s = store.get(KEY) || {};
  const base = emptyState();
  return {
    settings: { ...base.settings, ...s.settings },
    progress: s.progress || {},
    daily: s.daily || {},
    streak: { ...base.streak, ...s.streak },
  };
}

export function save(state) {
  store.set(KEY, state);
}

/** Wipe progress and streaks but keep the player's settings and imported files. */
export function resetHistory(state) {
  const fresh = emptyState();
  fresh.settings = state.settings;
  save(fresh);
  return fresh;
}

// ---------- puzzles ----------

let originals;
export function originalPuzzles() {
  originals ??= ORIGINALS.map((o, k) =>
    fromRows({ id: `mini-${k + 1}`, title: `Mini #${k + 1}`, author: 'Game Box', rows: o.rows, clues: o.clues }),
  );
  return originals;
}

export function loadImports() {
  return store.get(IMPORTS, []);
}

export function saveImports(list) {
  store.set(IMPORTS, list);
}

/** Stable id for an imported puzzle, so importing the same file twice is a no-op. */
export function importId(p) {
  const s = p.title + '|' + p.cells.map((c) => c.solution ?? '#').join('');
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `imp-${(h >>> 0).toString(36)}`;
}

export function findPuzzle(id) {
  const o = originalPuzzles().find((p) => p.id === id);
  if (o) return o;
  const imp = loadImports().find((p) => p.id === id);
  return imp ? prepare(imp) : null;
}

export function daysSinceEpoch(d = new Date()) {
  const a = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const b = Date.UTC(EPOCH.getFullYear(), EPOCH.getMonth(), EPOCH.getDate());
  return Math.round((a - b) / 86400000);
}

/** Today's mini. Recorded once per day so the pick never shifts under the player. */
export function dailyId(state, d = new Date()) {
  const key = todayKey(d);
  if (!state.daily[key]) {
    const list = originalPuzzles();
    const n = list.length;
    state.daily[key] = list[((daysSinceEpoch(d) % n) + n) % n].id;
  }
  return state.daily[key];
}

// ---------- progress, streak, stats ----------

export function progressFor(state, p) {
  let pr = state.progress[p.id];
  if (!pr || pr.entries?.length !== p.cells.length) {
    pr = state.progress[p.id] = {
      entries: new Array(p.cells.length).fill(''),
      pencil: new Array(p.cells.length).fill(false),
      marks: new Array(p.cells.length).fill(''), // '' | 'wrong' | 'right' | 'revealed'
      time: 0,
      solvedAt: null,
      revealed: false,
      checked: false,
    };
  }
  return pr;
}

function yesterdayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return todayKey(new Date(y, m - 1, d - 1));
}

/**
 * Called when a puzzle is solved. The streak counts days on which the daily mini
 * was solved that same day without revealing any answers. Checking is allowed.
 */
export function recordSolve(state, id, d = new Date()) {
  const key = todayKey(d);
  if (state.daily[key] !== id) return false;
  const pr = state.progress[id];
  if (pr.revealed) return false;
  const st = state.streak;
  if (st.lastDate === key) return false;
  st.current = st.lastDate === yesterdayKey(key) ? st.current + 1 : 1;
  st.best = Math.max(st.best, st.current);
  st.lastDate = key;
  return true;
}

/** The streak as it stands today: it lapses once a whole day passes without a solve. */
export function liveStreak(state, d = new Date()) {
  const key = todayKey(d);
  const { lastDate, current } = state.streak;
  return lastDate === key || lastDate === yesterdayKey(key) ? current : 0;
}

export function stats(state) {
  const solved = Object.values(state.progress).filter((p) => p.solvedAt);
  const clean = solved.filter((p) => !p.revealed);
  const minis = Object.entries(state.progress)
    .filter(([id, p]) => id.startsWith('mini-') && p.solvedAt && !p.revealed)
    .map(([, p]) => p.time);
  return {
    solved: solved.length,
    clean: clean.length,
    best: minis.length ? Math.min(...minis) : null,
    average: minis.length ? Math.round(minis.reduce((a, b) => a + b, 0) / minis.length) : null,
    streak: liveStreak(state),
    bestStreak: state.streak.best,
  };
}

export function fmtTime(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = String(sec % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
