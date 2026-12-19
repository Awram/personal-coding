import './base.css';
import './home.css';
import { BASE, setupApp, store, todayKey } from './box.js';

// Each game reports a one-line status for its tile from its own saved data.
const GAMES = [
  {
    id: 'globe',
    name: 'Globe Trainer',
    icon: '🌍',
    blurb: 'Hunt the daily mystery country, then drill your geography.',
    status() {
      const s = store.get('globe-trainer:v1');
      const today = todayKey();
      const daily = s?.daily?.[today];
      const streak = s?.streak?.current ?? 0;
      const live = s?.streak?.lastDate && (s.streak.lastDate === today || isYesterday(s.streak.lastDate));
      if (daily?.done) return { text: daily.won ? `Today done · score ${daily.score ?? daily.list.length}` : 'Today: gave up', done: true, streak: live ? streak : 0 };
      if (daily?.list?.length) return { text: `In progress · ${daily.list.length} guesses`, streak: live ? streak : 0 };
      return { text: "Today's country is waiting", streak: live ? streak : 0 };
    },
  },
  {
    id: 'crossword',
    name: 'Crosswords',
    icon: '🔤',
    blurb: 'A daily mini, an archive to work through, and your own imported puzzles.',
    status() {
      const s = store.get('crossword:v1');
      const today = todayKey();
      const daily = s?.daily?.[today];
      const p = daily && s?.progress?.[daily];
      const streak = s?.streak?.current ?? 0;
      const live = s?.streak?.lastDate && (s.streak.lastDate === today || isYesterday(s.streak.lastDate));
      if (p?.solvedAt) return { text: `Today's mini solved in ${fmtTime(p.time)}`, done: true, streak: live ? streak : 0 };
      if (p?.time) return { text: "Today's mini in progress", streak: live ? streak : 0 };
      return { text: "Today's mini is ready", streak: live ? streak : 0 };
    },
  },
];

function isYesterday(key) {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return key === todayKey(d);
}

function fmtTime(sec) {
  const m = Math.floor(sec / 60);
  return `${m}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

setupApp();
document.getElementById('today').textContent = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' });
const tiles = document.getElementById('tiles');
for (const g of GAMES) {
  let st = { text: '' };
  try {
    st = g.status();
  } catch {
    /* unreadable saved data: show the tile without status */
  }
  const a = document.createElement('a');
  a.className = `tile${st.done ? ' done' : ''}`;
  a.href = `${BASE}${g.id}/`;
  a.innerHTML = `
    <span class="tile-icon" aria-hidden="true">${g.icon}</span>
    <span class="tile-body">
      <span class="tile-name">${g.name}</span>
      <span class="tile-blurb">${g.blurb}</span>
      <span class="tile-status">${st.done ? '✓ ' : ''}${st.text}${st.streak ? ` · 🔥 ${st.streak}` : ''}</span>
    </span>
    <span class="tile-chev" aria-hidden="true">›</span>`;
  tiles.append(a);
}
