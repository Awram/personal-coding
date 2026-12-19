import './styles.css';
import { setupApp, todayKey } from '../../box/box.js';
import { parseFile } from './formats.js';
import { isBlock, isCorrect, isFilled, isSolved, nextAfterTyping, nextWord, prepare, step, wordFor } from './model.js';
import {
  dailyId,
  findPuzzle,
  fmtTime,
  importId,
  liveStreak,
  load,
  loadImports,
  originalPuzzles,
  progressFor,
  recordSolve,
  resetHistory,
  save,
  saveImports,
  stats,
} from './state.js';

setupApp();

const $ = (id) => document.getElementById(id);
let state = load();

// ---------- small helpers ----------

let toastTimer;
function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2400);
}

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('click', (e) => {
    if (e.target === d || e.target.closest('[data-close]')) d.close();
  });
}

// ---------- library ----------

function statusOf(p) {
  const pr = state.progress[p.id];
  if (pr?.solvedAt) return { kind: 'solved', text: pr.revealed ? 'Revealed' : fmtTime(pr.time) };
  if (pr && (pr.time > 0 || pr.entries?.some(Boolean))) return { kind: 'started', text: 'In progress' };
  return { kind: 'new', text: '' };
}

function renderLibrary() {
  const lib = $('library');
  lib.replaceChildren();
  const minis = originalPuzzles();
  const todayId = dailyId(state);
  save(state);
  const today = minis.find((p) => p.id === todayId);

  // Today's mini
  const st = statusOf(today);
  const card = el('section', 'card today');
  card.append(el('h3', '', "Today's mini"));
  const row = el('div', 'row between');
  const info = el('div');
  info.append(el('div', 'today-title', today.title));
  info.append(
    el('div', 'muted small', st.kind === 'solved' ? `Solved in ${fmtTime(state.progress[today.id].time)}` : st.kind === 'started' ? 'In progress' : 'A fresh 5×5 grid, about a minute or two'),
  );
  row.append(info);
  const play = el('button', 'btn primary', st.kind === 'solved' ? 'View' : st.kind === 'started' ? 'Continue' : 'Play');
  play.onclick = () => openPuzzle(today.id);
  row.append(play);
  card.append(row);
  const streak = liveStreak(state);
  card.append(el('div', 'streak-line small', streak ? `🔥 ${streak}-day streak` : 'Solve today’s mini to start a streak'));
  lib.append(card);

  // Archive
  const arch = el('section', 'card');
  const head = el('div', 'row between');
  head.append(el('h2', '', 'Mini archive'));
  const solved = minis.filter((p) => state.progress[p.id]?.solvedAt).length;
  head.append(el('span', 'muted small', `${solved} of ${minis.length} solved`));
  arch.append(head);
  const grid = el('div', 'mini-grid');
  for (const p of minis) {
    const s = statusOf(p);
    const b = el('button', `mini-tile ${s.kind}${p.id === todayId ? ' is-today' : ''}`);
    b.append(el('span', 'mini-num', p.title.replace('Mini ', '')));
    b.append(el('span', 'mini-status', s.kind === 'solved' ? `✓ ${s.text}` : s.text || (p.id === todayId ? 'Today' : '\u00a0')));
    b.onclick = () => openPuzzle(p.id);
    grid.append(b);
  }
  arch.append(grid);
  lib.append(arch);

  // Imported puzzles
  const imp = el('section', 'card');
  const ih = el('div', 'row between');
  ih.append(el('h2', '', 'Your puzzles'));
  const label = el('label', 'btn small primary', 'Import');
  const input = el('input');
  input.type = 'file';
  input.accept = '.puz,.ipuz,.json,application/octet-stream,application/json';
  input.multiple = true;
  input.hidden = true;
  input.onchange = () => importFiles(input.files);
  label.append(input);
  ih.append(label);
  imp.append(ih);
  const list = loadImports();
  if (!list.length) {
    imp.append(
      el('p', 'muted small', 'Have crossword files from a subscription or puzzle site? Import .puz (Across Lite) or .ipuz files here. They stay on this device.'),
    );
  } else {
    const ul = el('ul', 'imports');
    for (const p of list) {
      const s = statusOf(p);
      const li = el('li', `import-row ${s.kind}`);
      const open = el('button', 'import-open');
      open.append(el('span', 'import-title', p.title));
      open.append(el('span', 'muted small', [p.author, `${p.width}×${p.height}`, s.kind === 'solved' ? `✓ ${s.text}` : s.text].filter(Boolean).join(' · ')));
      open.onclick = () => openPuzzle(p.id);
      const del = el('button', 'icon-btn', '✕');
      del.setAttribute('aria-label', `Delete ${p.title}`);
      del.onclick = () => {
        if (!confirm(`Delete “${p.title}” from this device?`)) return;
        saveImports(loadImports().filter((q) => q.id !== p.id));
        delete state.progress[p.id];
        save(state);
        renderLibrary();
      };
      li.append(open, del);
      ul.append(li);
    }
    imp.append(ul);
  }
  lib.append(imp);
}

async function importFiles(files) {
  const list = loadImports();
  let added = 0;
  const failed = [];
  for (const f of files) {
    try {
      const p = parseFile(f.name, await f.arrayBuffer());
      prepare(p); // throws on a malformed grid
      p.id = importId(p);
      p.source = 'import';
      if (!list.some((q) => q.id === p.id)) {
        list.unshift(p);
        added++;
      }
    } catch {
      failed.push(f.name);
    }
  }
  saveImports(list);
  renderLibrary();
  if (failed.length) toast(`Couldn't read ${failed.join(', ')}`);
  else if (added) toast(added === 1 ? 'Puzzle imported' : `${added} puzzles imported`);
  else toast('Already in your puzzles');
}

// ---------- solver ----------

let P = null; // prepared puzzle
let pr = null; // its saved progress
let cur = { i: 0, dir: 'across' };
let pencil = false;
let cellEls = [];
let timer = null;
let wasFilled = false;

const view = (name) => {
  $('library-view').hidden = name !== 'library';
  $('solver-view').hidden = name !== 'solver';
  document.body.classList.toggle('solving', name === 'solver');
};

function openPuzzle(id, push = true) {
  const p = findPuzzle(id);
  if (!p) return;
  P = p;
  pr = progressFor(state, P);
  cur = pr.pos && !isBlock(P, pr.pos.i) ? { ...pr.pos } : { i: P.words[0].cells[0], dir: 'across' };
  cur.dir = wordFor(P, cur.i, cur.dir).dir;
  wasFilled = isFilled(P, pr.entries);
  $('p-title').textContent = P.title;
  $('p-meta').textContent = [P.author && `By ${P.author}`, P.copyright].filter(Boolean).join(' · ');
  buildGrid();
  buildClueLists();
  view('solver');
  if (push) history.pushState({ puzzle: id }, '', `#${id}`);
  sizeGrid();
  render();
  startTimer();
}

function closePuzzle() {
  stopTimer();
  persist();
  P = null;
  view('library');
  renderLibrary();
}

function persist() {
  if (pr) pr.pos = cur;
  save(state);
}

function buildGrid() {
  const g = $('grid');
  g.replaceChildren();
  g.style.gridTemplateColumns = `repeat(${P.width}, 1fr)`;
  g.style.setProperty('--cols', P.width);
  g.style.setProperty('--rows', P.height);
  cellEls = P.cells.map((c, i) => {
    const d = el('div', c.solution == null ? 'cell block' : 'cell');
    if (c.solution != null) {
      if (P.numbers[i]) d.append(el('span', 'num', P.numbers[i]));
      if (c.circle) d.classList.add('circle');
      d.append(el('span', 'letter'));
      d.dataset.i = i;
    }
    g.append(d);
    return d;
  });
}

function sizeGrid() {
  const wrap = $('board-wrap');
  const g = $('grid');
  const w = wrap.clientWidth - 16;
  const h = wrap.clientHeight - 16;
  // 1px gaps between cells plus a 2px border on each side
  const cell = Math.floor(Math.min((w - 3 - P.width) / P.width, (h - 3 - P.height) / P.height, 76));
  g.style.width = `${cell * P.width + P.width + 3}px`;
  g.style.height = `${cell * P.height + P.height + 3}px`;
  g.style.setProperty('--cell', `${cell}px`);
}
new ResizeObserver(() => P && sizeGrid()).observe($('board-wrap'));

function curWord() {
  return P.words[P.wordAt[cur.dir][cur.i]];
}

function wordDone(w) {
  return w.cells.every((ci) => pr.entries[ci]);
}

function buildClueLists() {
  for (const host of [$('clue-lists'), $('clues-dialog-list')]) {
    host.replaceChildren();
    for (const dir of ['across', 'down']) {
      const sec = el('section', 'clue-section');
      sec.append(el('h3', '', dir === 'across' ? 'Across' : 'Down'));
      const ol = el('ol');
      P.words.forEach((w, wi) => {
        if (w.dir !== dir) return;
        const li = el('li');
        li.dataset.wi = wi;
        li.append(el('span', 'clue-num', w.num), el('span', 'clue-text', w.clue));
        li.onclick = () => {
          const empty = w.cells.find((ci) => !pr.entries[ci]);
          cur = { i: empty ?? w.cells[0], dir: w.dir };
          if (host.id === 'clues-dialog-list') $('clues-dialog').close();
          render();
        };
        ol.append(li);
      });
      sec.append(ol);
      host.append(sec);
    }
  }
}

function render() {
  if (!P) return;
  const w = curWord();
  const inWord = new Set(w.cells);
  const solved = !!pr.solvedAt;
  cellEls.forEach((d, i) => {
    if (isBlock(P, i)) return;
    const entry = pr.entries[i] || '';
    const letter = d.lastChild;
    letter.textContent = entry;
    letter.classList.toggle('rebus', entry.length > 1);
    const m = pr.marks[i];
    d.classList.toggle('sel', i === cur.i && !solved);
    d.classList.toggle('word', inWord.has(i) && i !== cur.i && !solved);
    d.classList.toggle('pencil', !!pr.pencil[i] && !!entry);
    d.classList.toggle('wrong', m === 'wrong');
    d.classList.toggle('right', m === 'right');
    d.classList.toggle('revealed', m === 'revealed');
  });
  $('grid').classList.toggle('solved', solved);

  $('cluebar-num').textContent = `${w.num}${w.dir === 'across' ? 'A' : 'D'}`;
  $('cluebar-clue').textContent = w.clue;

  const crossWi = P.wordAt[cur.dir === 'across' ? 'down' : 'across'][cur.i];
  const activeWi = P.wordAt[cur.dir][cur.i];
  for (const host of [$('clue-lists'), $('clues-dialog-list')]) {
    for (const li of host.querySelectorAll('li')) {
      const wi = Number(li.dataset.wi);
      li.classList.toggle('active', wi === activeWi);
      li.classList.toggle('cross', wi === crossWi);
      li.classList.toggle('done', wordDone(P.words[wi]));
    }
  }
  const active = $('clue-lists').querySelector('li.active');
  const cross = $('clue-lists').querySelector('li.cross');
  if (getComputedStyle($('clue-lists')).display !== 'none') {
    active?.scrollIntoView({ block: 'nearest' });
    cross?.scrollIntoView({ block: 'nearest' });
  }

  $('pencil-btn').setAttribute('aria-pressed', String(pencil));
  renderTimer();
}

function renderTimer() {
  const t = $('p-timer');
  t.hidden = !state.settings.showTimer && !pr?.solvedAt;
  t.textContent = pr ? (pr.solvedAt ? `✓ ${fmtTime(pr.time)}` : fmtTime(pr.time)) : '';
}

function startTimer() {
  stopTimer();
  if (pr.solvedAt) return;
  let ticks = 0;
  timer = setInterval(() => {
    if (document.visibilityState !== 'visible' || !pr || pr.solvedAt) return;
    if (document.querySelector('dialog[open]')) return; // paused while a menu is up
    pr.time += 1;
    renderTimer();
    if (++ticks % 5 === 0) save(state);
  }, 1000);
}

function stopTimer() {
  clearInterval(timer);
  timer = null;
}

document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && persist());
window.addEventListener('pagehide', persist);

// ---------- input ----------

const locked = (i) => pr.marks[i] === 'right' || pr.marks[i] === 'revealed';

function select(i, dir = cur.dir) {
  cur = { i, dir: wordFor(P, i, dir).dir };
  render();
}

function toggleDir() {
  const other = cur.dir === 'across' ? 'down' : 'across';
  if (P.wordAt[other][cur.i] >= 0) cur.dir = other;
  render();
}

function enter(text) {
  if (pr.solvedAt) return;
  const w = curWord();
  const wi = P.wordAt[cur.dir][cur.i];
  const wasFull = wordDone(w);
  const i = cur.i;
  if (!locked(i)) {
    pr.entries[i] = text;
    pr.pencil[i] = pencil;
    pr.marks[i] = state.settings.autocheck && !isCorrect(P, i, text) ? 'wrong' : '';
  }
  const next = nextAfterTyping(P, pr.entries, wi, i, { ...state.settings, wasFull });
  cur = { i: next.i, dir: P.words[next.wi].dir };
  afterChange();
}

function backspace() {
  if (pr.solvedAt) return;
  const i = cur.i;
  if (pr.entries[i] && !locked(i)) {
    pr.entries[i] = '';
    pr.marks[i] = '';
  } else {
    const w = curWord();
    const pos = w.cells.indexOf(i);
    let j;
    if (pos > 0) j = w.cells[pos - 1];
    else {
      const prev = P.words[(P.wordAt[cur.dir][i] - 1 + P.words.length) % P.words.length];
      cur.dir = prev.dir;
      j = prev.cells[prev.cells.length - 1];
    }
    cur.i = j;
    if (!locked(j)) {
      pr.entries[j] = '';
      pr.marks[j] = '';
    }
  }
  afterChange();
}

function afterChange() {
  render();
  const filled = isFilled(P, pr.entries);
  if (filled && isSolved(P, pr.entries)) finish();
  else if (filled && !wasFilled) toast('Not quite. Something in the grid is off.');
  wasFilled = filled;
  persist();
}

function jumpWord(stepBy) {
  const n = nextWord(P, pr.entries, P.wordAt[cur.dir][cur.i], stepBy, false);
  if (n) cur = { i: n.i, dir: P.words[n.wi].dir };
  render();
}

function arrow(dr, dc) {
  const along = dc !== 0 ? 'across' : 'down';
  if (cur.dir !== along && P.wordAt[along][cur.i] >= 0) {
    cur.dir = along; // first press turns, like most solving apps
    render();
    return;
  }
  select(step(P, cur.i, dr, dc), along);
}

$('grid').addEventListener('click', (e) => {
  const d = e.target.closest('.cell:not(.block)');
  if (!d) return;
  const i = Number(d.dataset.i);
  if (i === cur.i) toggleDir();
  else select(i);
});

document.addEventListener('keydown', (e) => {
  if (!P || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (/^[a-zA-Z0-9]$/.test(k)) enter(k.toUpperCase());
  else if (k === 'Backspace' || k === 'Delete') backspace();
  else if (k === 'ArrowLeft') arrow(0, -1);
  else if (k === 'ArrowRight') arrow(0, 1);
  else if (k === 'ArrowUp') arrow(-1, 0);
  else if (k === 'ArrowDown') arrow(1, 0);
  else if (k === 'Tab' || k === 'Enter') jumpWord(e.shiftKey ? -1 : 1);
  else if (k === ' ') toggleDir();
  else if (k === 'Escape') return closePuzzle();
  else return;
  e.preventDefault();
});

// On-screen keyboard (touch screens), so the phone's own keyboard never covers the grid.
const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
(function buildKeyboard() {
  const kb = $('keyboard');
  ROWS.forEach((r, ri) => {
    const row = el('div', 'kb-row');
    if (ri === 2) {
      const more = el('button', 'key wide', '⋯');
      more.dataset.key = 'more';
      row.append(more);
    }
    for (const ch of r) {
      const b = el('button', 'key', ch);
      b.dataset.key = ch;
      row.append(b);
    }
    if (ri === 2) {
      const del = el('button', 'key wide', '⌫');
      del.dataset.key = 'back';
      row.append(del);
    }
    kb.append(row);
  });
  kb.addEventListener('pointerdown', (e) => {
    const b = e.target.closest('.key');
    if (!b || !P) return;
    e.preventDefault();
    b.classList.add('down');
    setTimeout(() => b.classList.remove('down'), 120);
    const k = b.dataset.key;
    if (k === 'back') backspace();
    else if (k === 'more') $('actions').showModal();
    else enter(k);
  });
})();

$('cluebar-text').onclick = toggleDir;
$('prev-clue').onclick = () => jumpWord(-1);
$('next-clue').onclick = () => jumpWord(1);
$('back-btn').onclick = () => history.back();
$('pencil-btn').onclick = () => {
  pencil = !pencil;
  toast(pencil ? 'Pencil on: letters show as guesses' : 'Pencil off');
  render();
};
$('clues-btn').onclick = () => {
  $('clues-dialog').showModal();
  $('clues-dialog-list').querySelector('li.active')?.scrollIntoView({ block: 'center' });
};
$('menu-btn').onclick = () => $('actions').showModal();

window.addEventListener('popstate', (e) => {
  const id = e.state?.puzzle;
  if (id) openPuzzle(id, false);
  else if (P) closePuzzle();
});

// ---------- check / reveal / clear ----------

function scopeCells(scope) {
  if (scope === 'cell') return [cur.i];
  if (scope === 'word') return curWord().cells;
  return P.cells.map((_, i) => i).filter((i) => !isBlock(P, i));
}

function doAction(act) {
  if (!P) return;
  const [kind, scope] = act.split(':');
  if (kind === 'rebus') {
    if (pr.solvedAt) return;
    const t = prompt('Letters for this square (for puzzles with several letters in one square):', pr.entries[cur.i] || '');
    if (t && /^[a-z0-9]+$/i.test(t.trim())) enter(t.trim().toUpperCase());
    return;
  }
  if (kind === 'restart') {
    if (!confirm('Start this puzzle over? Your letters and time will be cleared.')) return;
    delete state.progress[P.id];
    const id = P.id;
    save(state);
    openPuzzle(id, false);
    return;
  }
  if (pr.solvedAt) return;
  const cells = scopeCells(scope);
  if (kind === 'check') {
    let wrong = 0;
    for (const i of cells) {
      if (!pr.entries[i] || pr.marks[i] === 'revealed') continue;
      const ok = isCorrect(P, i, pr.entries[i]);
      pr.marks[i] = ok ? 'right' : 'wrong';
      if (ok) pr.pencil[i] = false;
      else wrong++;
    }
    pr.checked = true;
    toast(wrong ? `${wrong} wrong ${wrong === 1 ? 'letter' : 'letters'}` : 'All good so far');
  } else if (kind === 'reveal') {
    for (const i of cells) {
      if (isCorrect(P, i, pr.entries[i]) && pr.marks[i] !== 'wrong') continue;
      pr.entries[i] = P.cells[i].solution;
      pr.marks[i] = 'revealed';
      pr.pencil[i] = false;
      pr.revealed = true;
    }
  } else if (kind === 'clear') {
    for (const i of cells) {
      if (locked(i)) continue;
      pr.entries[i] = '';
      pr.marks[i] = '';
      pr.pencil[i] = false;
    }
  }
  afterChange();
}

for (const b of document.querySelectorAll('[data-act]')) {
  b.addEventListener('click', () => {
    $('actions').close();
    doAction(b.dataset.act);
  });
}

// ---------- finishing ----------

function nextUnsolved() {
  const all = [...originalPuzzles(), ...loadImports()];
  const idx = all.findIndex((p) => p.id === P.id);
  for (let k = 1; k <= all.length; k++) {
    const p = all[(idx + k) % all.length];
    if (!state.progress[p.id]?.solvedAt) return p.id;
  }
  return null;
}

function finish() {
  pr.solvedAt = Date.now();
  stopTimer();
  const counted = recordSolve(state, P.id);
  persist();
  render();
  const isDaily = state.daily[todayKey()] === P.id;
  $('done-title').textContent = pr.revealed ? 'Finished' : 'Solved!';
  const bits = [`${P.title} in ${fmtTime(pr.time)}.`];
  if (pr.revealed) bits.push('Some answers were revealed, so this one doesn’t count toward your streak.');
  else if (counted) bits.push(`🔥 ${state.streak.current}-day streak.`);
  else if (isDaily) bits.push('Streak already counted today.');
  $('done-text').textContent = bits.join(' ');
  const next = nextUnsolved();
  $('done-next').hidden = !next;
  $('done-next').onclick = () => {
    $('done').close();
    openPuzzle(next, false);
    history.replaceState({ puzzle: next }, '', `#${next}`);
  };
  setTimeout(() => $('done').showModal(), 250);
}

$('done-library').onclick = () => {
  $('done').close();
  history.back();
};

// ---------- settings & stats ----------

$('settings-btn').onclick = () => {
  const f = $('settings').querySelector('form');
  for (const k of Object.keys(state.settings)) if (f.elements[k]) f.elements[k].checked = !!state.settings[k];
  $('settings').showModal();
};
$('settings').querySelector('form').addEventListener('change', (e) => {
  const t = e.target;
  if (t.name in state.settings) state.settings[t.name] = t.checked;
  save(state);
});
$('reset-history').onclick = () => {
  if (!confirm('Reset your crossword history on this device? Progress, times and streak will be cleared.')) return;
  state = resetHistory(state);
  $('settings').close();
  renderLibrary();
  toast('History cleared');
};

$('stats-btn').onclick = () => {
  const s = stats(state);
  const c = $('stats-content');
  c.replaceChildren();
  const g = el('div', 'stats');
  const tile = (num, lbl) => {
    const t = el('div');
    t.append(el('div', 'num', num), el('div', 'lbl', lbl));
    g.append(t);
  };
  tile(s.streak, 'Current streak');
  tile(s.bestStreak, 'Best streak');
  tile(s.solved, 'Puzzles solved');
  tile(s.clean, 'Without reveals');
  tile(s.best != null ? fmtTime(s.best) : '–', 'Fastest mini');
  tile(s.average != null ? fmtTime(s.average) : '–', 'Average mini');
  c.append(g);
  $('stats').showModal();
};

// ---------- start ----------

renderLibrary();
view('library');
const start = location.hash.slice(1);
history.replaceState({}, '', location.pathname);
if (start && findPuzzle(start)) openPuzzle(start);
