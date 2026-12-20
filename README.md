![Test](https://github.com/bryanluu/salad_bowl/actions/workflows/test.yml/badge.svg)
![Build & Deploy to GitHub Pages](https://github.com/bryanluu/salad_bowl/actions/workflows/build_and_deploy.yml/badge.svg)

# Salad Bowl

A progressive web app for a party game. Players gather around a single device,
toss prompts into a shared bowl, and then work through three rounds — Taboo,
Charades, and Password — taking timed turns to describe, act out, or drop a
one-word clue while their teammates guess. Scoreboards run between rounds and
crown a winner (or a tie) at the end.

Built for phones that get passed hand to hand: it holds a Screen Wake Lock
while a turn is in play so the display can't dim mid-game, and there are no
accounts. The game runs entirely on the device; a small server for submitting
words from other phones is in progress (see [Server](#server)). A game in progress is kept in `localStorage` (a
single slot), saved at each turn boundary, so if the tab closes or the phone
dies mid-turn you can resume from the start of the current player's turn — the
interrupted turn itself replays from the beginning rather than restoring any
words won during it. When a save exists, the start screen offers **Resume
game** alongside **New game**; starting a new game replaces the save once its
first turn boundary is reached, and the save is cleared when a game finishes.
Your sound effects on/off preference is a separate setting, also kept in
`localStorage`. Full installable/offline PWA support
(manifest and service worker) is still to come.

**Play the live game:** <https://bryanluu.github.io/salad_bowl/>

## Getting started

The Node version is pinned in `.nvmrc`:

```sh
nvm use   # install the pinned version if you don't have it
npm ci
npm run dev
```

Then open the local URL Vite prints when the dev server starts.

### Scripts

| Command            | Description                                                                    |
| ------------------ | ------------------------------------------------------------------------------ |
| `npm run dev`      | Start the Vite dev server with HMR                                             |
| `npm run build`    | Type-check with `tsc -b` and build the production bundle into `dist/`          |
| `npm run lint`     | Run ESLint over the project                                                    |
| `npm run preview`  | Serve the production build locally                                             |
| `npm test`         | Run the Vitest test suite (watch mode; `npx vitest run` for a single pass)     |
| `npm run test:ui`  | Run Vitest with its browser-based UI                                           |

## Project structure

```text
salad_bowl/
├── index.html            # App shell: fonts, favicon, #root mount point
├── public/               # Static assets (logo, favicon, sounds/)
├── src/
│   ├── main.tsx          # Entry point — mounts App, imports global styles
│   ├── App.tsx           # Screen state machine + shared game config
│   ├── types.ts          # Shared types: GameConfig, Team, WordSource, Scores
│   ├── assets.ts         # base-path-aware URL helper for public/ assets
│   ├── sounds.ts         # Sound-effect map: cue name → file in public/sounds/
│   ├── components/       # Screens & UI: Start, GameSetup, WordEntry, Gameplay,
│   │                     #   round/turn curtains, scoreboard
│   ├── colors/           # Color interpolation helpers (+ tests)
│   ├── copy/en.ts        # All UI strings in one place
│   ├── hooks/            # useTimer, useWakeLock, useKeyPress, useWordSource,
│   │                     #   useSoundEffects (SoundProvider + hook)
│   ├── persistence/      # Single-slot localStorage game save/load + validation
│   │                     #   (+ tests)
│   ├── styles/           # reset.css, variables.css, global.css
│   ├── teams/            # Roster math + team-order shuffling (+ tests)
│   ├── validation/       # Roster, bowl, and word validators (+ tests)
│   ├── words/            # Word normalization + bowl pick/switch (+ tests)
│   ├── wordSources/      # WordSource implementations (LocalWordSource)
│   └── test/             # Vitest setup (jest-dom), renderWithSound helper
├── server/               # Word-submission server (Hono), its own npm package
├── .github/workflows/    # test.yml (CI), build_and_deploy.yml (GitHub Pages)
├── eslint.config.js      # ESLint flat config
├── tsconfig.json         # Project references → tsconfig.app.json / tsconfig.node.json
├── vite.config.ts        # Vite + Vitest config; base path /salad_bowl/
└── .nvmrc                # Pins the Node version
```

## Server

`server/` is a small [Hono](https://hono.dev) app that will let guests submit
words from their own phones. So far it only has a health check, and the game
doesn't use it yet. It is a separate npm package with its own dependencies and
tests. Node runs the TypeScript directly, so there is no build step.

```sh
cd server
npm ci
npm run dev                             # restarts when files change
curl -i http://127.0.0.1:3000/health    # {"status":"ok"}
npm run typecheck                       # Node doesn't check types itself
npx vitest run
```

| Variable          | Default                                       | Description                                             |
| ----------------- | --------------------------------------------- | ------------------------------------------------------- |
| `PORT`            | `3000`                                        | Port to listen on, on `127.0.0.1` only                  |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated origins allowed to read responses (CORS) |

To let the live game reach it, allow the GitHub Pages origin and expose the
port over HTTPS with [Tailscale Funnel](https://tailscale.com/kb/1223/tailscale-funnel):

```sh
ALLOWED_ORIGINS=https://bryanluu.github.io npm start
sudo tailscale funnel --bg 3000             # in another terminal
sudo tailscale funnel --https=443 off       # take it offline again
```

Funnel makes the port public, and CORS only restricts browsers, so any limits
must be enforced by the server.

## Architecture notes

- **Screens, not routes.** `src/App.tsx` drives a small state machine over
  `ScreenId` (`start` → `game-setup` → `word-entry` → `gameplay`) and holds
  the shared `GameConfig`. There is no router — the app is a single page.
- **`WordSource` is the seam.** The game only talks to the `WordSource`
  interface in `src/types.ts` (`addWord`, `removeWord`, `getWords`, `count`).
  The current implementation, `LocalWordSource` in `src/wordSources/`, is an
  in-memory bowl with duplicate and length checks. Alternate sources — for
  example prompts entered from other devices — can plug in without touching
  gameplay code.
- **UI copy lives in one file.** Every string in the app is in
  `src/copy/en.ts`, so adding a language is a matter of adding a sibling
  file.
- **Sound is a context, and its on/off setting is a user preference, not game
  state.** `SoundProvider` (`src/hooks/useSoundEffects.tsx`) wraps the app and
  exposes `useSoundEffects()` → `{ soundOn, setSoundOn, play, stop }`; which
  file plays for which cue is mapped in `src/sounds.ts`, with the files in
  `public/sounds/`. Nothing plays until the first tap or keypress, which also
  primes every sound so iOS will allow later ones (like the timer buzzer). The
  on/off preference lives in `localStorage` under its own key, independent of
  the single-slot game save (saved at turn boundaries so a game can be
  resumed) — the two are separate things: one is a setting, one is a game. A
  failed `play()` logs a console warning naming the cause rather than
  throwing.
- **Save & resume is checkpoint-based.** `src/persistence/gameStorage.ts`
  (`saveGame` / `loadGame` / `clearGame`) owns the single `salad-bowl:game`
  slot. `GameplayScreen` writes a checkpoint when a curtain comes up for a new
  turn or round (never mid-turn, so a quit replays the interrupted turn), and
  clears it after the final round. Quitting keeps the save. `App` re-reads it
  whenever it returns to the start screen and passes the snapshot to
  `GameplayScreen` as `initialState` on Resume. `loadGame` never throws: a
  corrupt, wrong-version, or internally inconsistent save (words not in the
  source list, scores that don't match the teams) is discarded. Bump
  `SAVE_VERSION` whenever the saved types change shape or meaning.
- **Pure game logic, tested next to itself.** Bowl mechanics (`src/words/`),
  roster math and team shuffling (`src/teams/`), and validation
  (`src/validation/`) are framework-free modules, each paired with a
  co-located `*.test.ts` file.

## Testing & CI

Tests run with Vitest + React Testing Library in a jsdom environment (setup
in `src/test/setup.ts`):

```sh
npm test           # watch mode
npx vitest run     # single pass
```

- **Test** (`.github/workflows/test.yml`) — lints and runs the test suite on
  every pull request and push to `main`; it's a required status check. A
  separate `Server` job type-checks and tests `server/`.
- **Build & Deploy** (`.github/workflows/build_and_deploy.yml`) — builds and
  deploys to GitHub Pages on pushes to `main`. The Vite base path is
  `/salad_bowl/` to match the Pages subpath, which is why asset URLs are
  built through `src/assets.ts` rather than hardcoded.
