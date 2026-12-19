import { describe, expect, it } from 'vitest';
import { dailyId, emptyState, liveStreak, originalPuzzles, progressFor, recordSolve } from '../../src/games/crossword/state.js';

describe('crossword daily and streak', () => {
  it('picks a stable daily mini and counts clean solves on consecutive days', () => {
    const s = emptyState();
    const d1 = new Date(2026, 11, 18);
    const d2 = new Date(2026, 11, 19);
    const id1 = dailyId(s, d1);
    expect(dailyId(s, d1)).toBe(id1);
    progressFor(s, originalPuzzles().find((p) => p.id === id1));
    expect(recordSolve(s, id1, d1)).toBe(true);
    const id2 = dailyId(s, d2);
    expect(id2).not.toBe(id1);
    progressFor(s, originalPuzzles().find((p) => p.id === id2));
    expect(recordSolve(s, id2, d2)).toBe(true);
    expect(s.streak.current).toBe(2);
    expect(liveStreak(s, new Date(2026, 11, 20))).toBe(2);
    expect(liveStreak(s, new Date(2026, 11, 21))).toBe(0);
  });

  it('does not count revealed puzzles or non-daily puzzles', () => {
    const s = emptyState();
    const d = new Date(2026, 11, 19);
    const id = dailyId(s, d);
    const other = originalPuzzles().find((p) => p.id !== id);
    progressFor(s, other);
    expect(recordSolve(s, other.id, d)).toBe(false);
    progressFor(s, originalPuzzles().find((p) => p.id === id)).revealed = true;
    expect(recordSolve(s, id, d)).toBe(false);
  });
});
