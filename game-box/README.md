# Game Box

A personal collection of daily games that runs as an installable web app on your phone. Everything you play is saved on the device; nothing is sent anywhere.

The home screen lists each game with today's status and your streak. Each game is its own page, so adding one means adding a folder and a tile.

| Game | What it is |
| --- | --- |
| Globe Trainer | Hot-and-cold daily country hunt, then drills to learn where every country is |
| Crosswords | A daily 5x5 mini, an archive of minis, and your own imported .puz / .ipuz puzzles |

## Play on your phone

Deployed to GitHub Pages by `.github/workflows/game-box-pages.yml` on every push to `main` that touches `game-box/`:

**https://awram.github.io/personal-coding/**

Add it to your home screen and it opens full screen and works offline after the first visit:
- **iPhone (Safari):** Share button, then "Add to Home Screen"
- **Android (Chrome):** menu, then "Add to Home screen" or "Install app"

## Crosswords

Modelled on simple solving apps like Omni Crossword: a big grid, a clue bar, and a keyboard that never covers anything.

- **Daily mini.** One 5x5 a day from the archive, the same all day. Solve it on the day without revealing answers and your streak grows. Checking is allowed.
- **Mini archive.** 31 original minis, written for Game Box, with your time on each one you've solved.
- **Your puzzles.** Import `.puz` (Across Lite) or `.ipuz` files, for example ones you download from a crossword subscription. They're stored on this device only and never uploaded. Circles and multi-letter (rebus) squares are supported.
- **Solving.** Tap a square to select it, tap again (or the clue bar) to switch direction. On-screen keyboard on touch screens; arrows, Tab, Space and Backspace on a computer. Pencil mode for guesses. Check or reveal a square, word or the whole puzzle; clear or start over. The ⋯ key lets you type several letters into one square.
- **Settings.** Skip filled squares, jump to the next clue after finishing a word, autocheck, show timer, reset history.
- **Stats.** Current and best streak, puzzles solved, solved without reveals, fastest and average mini.

The timer pauses while the app is in the background or a menu is open.

The mini grids came from `scripts/crossword/gen-minis.mjs` (a backtracking filler over common English words from `wordlist-english`); the clues are hand-written. NYT and other publishers' puzzles are not bundled because they're copyrighted and this site is public; import your own files instead.

## Globe Trainer

A browser game for learning where every country is. It takes the hot-and-cold country guessing idea and adds the things you need to actually learn: drills, hints, facts after each round, and spaced repetition that brings back the countries you get wrong.

![Hunt mode](docs/hunt.png)

<img src="docs/quiz.png" alt="Fact quiz on a phone" width="300">

### Modes

**Daily Hunt.** One mystery country a day. New players start here with nothing else on screen; finishing your first daily unlocks Finder, Name, stats and settings.

Each guess is painted on the globe, hotter the closer it is, and listed right under the input (closest first, latest marked) with:
- distance from the nearest border (not centre to centre), so neighbours show as "borders"
- a compass arrow pointing towards the target
- a proximity score

Hints (region, size, first letter) cost 2 each. **Score = guesses + 2 per hint, lower is better.** Your best score and score distribution are in stats.

**Streak:** it grows each day you find the country, however many guesses or hints it takes. Giving up or missing a day resets it to 0. (Finding it with hints still counts because the score already rewards doing it unassisted; the streak is about showing up and finishing.)

Once you find it, a four-question fact quiz: capital, population, language and currency, each multiple choice with nearby countries as the wrong answers. "Copy result" shares your score, streak and quiz result.

**Finder.** You get a country name and tap it on the globe. A miss shows the country you tapped and how far and which way the target is. Three tries, then it's revealed.

**Name.** The globe flies to a highlighted country and you name it. Typed answers by default; switch on multiple choice in settings for an easier version. "Show neighbours" labels the bordering countries as a clue.

**Stats** (chart icon, top right): Daily Hunt record and streak, fact-quiz accuracy by question type, countries mastered per mode, and your weakest countries.

After every round you get a fact card: flag, capital, population, region, area, languages, currency, and clickable neighbours to explore.

Move the globe with gestures: drag to spin, pinch (or scroll on a computer) to zoom.

On phones the country input opens a full-screen picker that sits above the keyboard, with large rows and flags.

### How the training works

Every country has a Leitner box per skill (Find it, Name it, Hunt). Getting it right first time moves it up a box and pushes the next review further out (10 minutes, 1 day, 3 days, a week, 3 weeks). Missing it drops it back to box 1. Practice picks overdue weak countries first, then ones you haven't seen. Progress is saved in your browser's local storage.

### Settings

- Region focus: whole world, Africa, Europe, Asia, Middle East, North and Central America, Caribbean, South America, Oceania
- Include territories and dependencies (Greenland, Puerto Rico, etc.)
- Borders, small-country dots and labels on the globe
- Kilometres or miles

### Globe data

Built by `npm run build:data` into `public/data/`:
- Shapes: [world-atlas](https://github.com/topojson/world-atlas) 1:50m (Natural Earth, public domain). Somaliland and Northern Cyprus are merged into Somalia and Cyprus.
- Country facts and alternate names: [world-countries](https://github.com/mledoze/countries) (ODbL).
- Population: World Bank 2018 figures via [country-json](https://github.com/samayo/country-json) (MIT), plus Kosovo and Taiwan added by hand.
- The core pool is the 193 UN members plus Vatican City, Palestine, Kosovo and Taiwan. Tuvalu isn't in the 1:50m shapes, so it's drawn as a dot.


## Run it

Requires Node 18+.

```bash
cd game-box
npm install
npm run dev      # local dev server (home at /, games at /globe/ and /crossword/)
npm test         # unit tests
npm run build    # static site in dist/; set BASE_PATH=/sub/path/ when not served from the root
```

## Code map

| Path | What it does |
| --- | --- |
| `index.html`, `src/box/home.js` | Home screen with a tile per game |
| `src/box/box.js`, `src/box/base.css` | Shared: home link, offline service worker, safe storage, look and feel |
| `public/sw.js`, `public/manifest.webmanifest` | Offline cache for every page; install as "Game Box" |
| `globe/index.html`, `src/games/globe/` | Globe Trainer (globe, modes, progress, quiz, stats) |
| `crossword/index.html`, `src/games/crossword/main.js` | Crossword library and solver UI |
| `src/games/crossword/model.js` | Numbering, words, cursor movement, checking (no DOM) |
| `src/games/crossword/formats.js` | .puz and .ipuz importers |
| `src/games/crossword/state.js` | Saved progress, daily pick, streak, stats |
| `src/games/crossword/originals.js` | The original minis |
| `scripts/build-data.mjs` | Generates the globe data in `public/data/` |

## Adding a game

1. Add `newgame/index.html` and `src/games/newgame/`.
2. Add it to `build.rollupOptions.input` in `vite.config.js` and to `PAGES` in `public/sw.js` (bump `CACHE`).
3. Add a tile in `src/box/home.js` that reads the game's saved status.
