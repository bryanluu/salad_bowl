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

On a single phone, players type their prompts in turn. With **Hide prompts
during entry?** ticked in setup (the default), each player sees only the
prompts they've added, so they can fix a typo without seeing anyone else's.
**Done** hides them and passes the phone, once they've added their share
(prompts per player); when the bowl is full, the last player gets **Start
game**. Unticked, everyone shares one visible list, and **Start game** waits
for a full bowl. Games that collect prompts from phones don't offer the
setting: each phone only ever sees its own prompts. Either way, the first round's curtain waits for **Begin**, so
nothing starts by accident.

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
│   ├── flags.ts          # Feature flags (see Feature flags below)
│   ├── components/       # Screens & UI: Start, GameSetup, WordEntry, Lobby,
│   │                     #   Join, Gameplay, round/turn curtains, scoreboard
│   ├── colors/           # Color interpolation helpers (+ tests)
│   ├── debug/            # Debug mode: the log, reading it, start-up (+ tests)
│   ├── copy/en.ts        # All UI strings in one place
│   ├── hooks/            # useTimer, useWakeLock, useKeyPress, useWordSource,
│   │                     #   useSoundEffects (SoundProvider + hook), useRoom,
│   │                     #   useRoomCount, useRoomCodeAvailability
│   ├── rooms/            # Server calls for rooms + the join link (+ tests)
│   ├── persistence/      # localStorage saves + validation: the game (single
│   │                     #   slot), the host's lobby, phone ids (+ tests)
│   ├── styles/           # reset.css, variables.css, global.css
│   ├── teams/            # Roster math + team-order shuffling (+ tests)
│   ├── validation/       # Roster, bowl, word and room code validators (+ tests)
│   ├── words/            # Word normalization + bowl pick/switch (+ tests)
│   ├── wordSources/      # WordSource implementations (LocalWordSource)
│   └── test/             # Vitest setup (jest-dom, flags on), renderWithSound, setFlag
├── server/               # Rooms server (Hono + SQLite), its own npm package
├── .github/workflows/    # test.yml (CI), build_and_deploy.yml (GitHub Pages)
├── eslint.config.js      # ESLint flat config
├── tsconfig.json         # Project references → tsconfig.app.json / tsconfig.node.json
├── vite.config.ts        # Vite + Vitest config; base path /salad_bowl/
└── .nvmrc                # Pins the Node version
```

## Feature flags

A flag hides a feature that's merged but not ready for everyone. Flags live
in `src/flags.ts`. Today there are nine: `phones` hides the whole phones suite
(setup's phone options, rooms and the guest page), `swipeCard` makes the
prompt card follow the finger and fly off when swiped, instead of the slider
knob, and `flagsShortcut` opens the flags page when the salad bowl logo is
held for 5 seconds (a tester's shortcut, never meant to ship). `debug`
records playthroughs on the device (see Debug mode below), and isn't meant to
ship either. `editInPlace` puts the prompt field at the end of the list and
changes a tapped prompt in its own row, so the two ways can be compared with
players. `rankScores` lists the score tables by score instead of in setup's order. `abTest` turns each A/B feature (every unpublished one, `abFlags()` in `src/abTest.ts`) on or off at random for every new game, and the debug log records which, for comparing them with players. `players` names whose turn it is (SB-72), by a number that runs through the teams in setup's order (SB-115): with teams of 3 and 2, Team 2 has players 4 and 5. `sharedPhones` lets a phone add prompts for players without a device; it's parked (SB-114) until it's reworked.

- **Default:** each flag comes from a build env var, like `VITE_FLAG_PHONES=on`.
  `.env.development` turns it on, so `npm run dev` and the Tailscale preview
  show the feature; the GitHub Pages build leaves it unset, so the published
  game hides it.
- **Try it on the live game:** open the hidden flags page,
  <https://bryanluu.github.io/salad_bowl/?flags>, and switch a flag on or off
  for that browser; **Reset to default** goes back to the build's value. The
  choice is kept in `localStorage`. A link can do the same: `?flags=phones`
  turns it on, `?flags=-phones` off, and `?flags=all` turns on every flag
  there is (`?flags=all,-debug`: all but one). It's the link to give testers:
  the browser keeps `all` itself, not the flags there were then, so a flag
  added later is on too, without opening the link again. Saving on the flags
  page stores each flag by name instead. While a flag is on only that way, join
  links and QR codes carry `&flags=phones`, so guests' phones see the join
  page too.
- **Ship it:** set `VITE_FLAG_PHONES: "on"` in the Pages build
  (`.github/workflows/build_and_deploy.yml`). Once it's been out for a while,
  delete the flag and every check that reads it. `phones` and `swipeCard`
  shipped this way after the Dec 25 playtest.
- **Add one:** add it to `FlagName` and `buildDefaults` in `src/flags.ts`, with
  a comment on what it hides and its ticket, to `.env.development`, and its
  label and description to `copy.flags` in `src/copy/en.ts` for the flags page.
  A feature (anything but the tester tools in `testerTools`) also needs a
  `copy.flags.watchFor` line, or the build fails: the **Playtesting** dialog
  shows it to testers. Tests run with every flag on, like development, except
  `abTest`; turn one off in a test with `setFlag` from `src/test/flags.ts`.
- **Testing it:** every feature the build doesn't turn on is in the A/B draw
  (`abFlags()` in `src/abTest.ts`) and in Playtesting's list, so a new flag is
  tested as soon as it exists, and shipping one takes it out of both.
- **Park it:** a feature that isn't ready for testers yet goes in
  `parkedFeatures` in `src/flags.ts`. It's then left out of the A/B draw,
  Playtesting, the flags page and `?flags=all`, and saved overrides for it
  are ignored, so testers stop seeing it. Development still shows it, and a
  link that names it (`?flags=sharedPhones`) turns it on for that visit.
  Testers open Playtesting from the footer's **Testing** link, there whenever
  `debug` is on: it lists what this game tests, on or off, with what to watch
  for, and how to send the log afterwards.

Flags only hide the app's screens. The server is public and keeps its own
checks.

### Tester guide

The two-page guide given to playtesters is
`docs/testing-guide/testing-guide.pdf`, made from `guide.html` beside it.
Change the HTML, then render the PDF again and commit both:

```sh
npm run guide
```

It uses the Playwright installed globally (`npm install -g playwright`, then
`playwright install chromium`), so the project doesn't depend on it.

It uses the Playwright installed globally, so it isn't a dependency of the
app. Update the guide whenever what testers do changes, like how they open
the game or send what they noticed.

### Debug mode

With the `debug` flag on (by default in `npm run dev` and the Tailscale
preview; `?flags=debug` on the live game), each device keeps a log of what
happens on it, for playtests and bug hunts. Players see no difference: it
only records. With the flag off, nothing is recorded or stored.

- **What's in it:** the device and build; every screen; each game's settings,
  team order and whole bowl; each prompt shown, won, skipped or timed out,
  with the time left; how each action came in (swipe, knob, key or button);
  a full game save at each checkpoint; reloads and what they came back to;
  each server request's status and time (not what was sent); errors; the
  page hiding; the wake lock; going offline. See `src/debug/`.
- **Where:** `localStorage` key `salad-bowl:debug-log`: the last 10 games, up
  to 8,000 entries (50 to 100 KB a game). Safari clears a site's storage after
  7 days without a visit, unless it's on the Home Screen, so download it
  before then.
- **Getting it off the phone:** the flags page (`?flags`) has a Debug log
  section, to download it as JSON, copy it, or clear it. It says how many
  games haven't been downloaded or copied yet.
- **Playtest reports (SB-118):** each game also sends the server a short
  report, at the end of each round, at the game's end and on Quit, each
  replacing the one before. It holds the setup, the phone, the flags and A/B
  draw, each turn's team, player number, wins, skips and length, the scores,
  and how many requests failed, but never prompts or names (see
  `src/debug/gameReport.ts`). A failed send is tried again at the next round's
  end or the next load. The Playtesting dialog says whether the last one went
  through. Read them with `npm run reports` (see [Playtest
  reports](#playtest-reports)). In `npm run dev`, games send them to your
  local server too, as build `dev`.
- **Replaying a checkpoint:** the same section restores any checkpoint, from
  this device's log or from another device's download (**Load a file**),
  and opens the game there. Checkpoints from a build with another
  `SAVE_VERSION` can't be restored.
- **Reading it,** in the browser console (Safari's Web Inspector, for an
  iPhone):
  - `saladBowlDebug.timeline()` prints the game as lines like
    `#212 20:41:05 R1 T2 0:41 Team 2 Got it: TAYLOR SWIFT (6.2s)`.
  - `saladBowlDebug.summary()` tables each turn and each prompt: time on
    screen, skips, and who won it.
  - `saladBowlDebug.restore(n)` puts checkpoint `n` (its number in the
    timeline) back as the saved game and reloads there, to replay from it.
  - `timeline`, `summary` and `restore` read another device's log too: pass
    its download as the last argument, as JSON text or the parsed array, like
    `saladBowlDebug.restore(17, downloadedJson)`.
  - `saladBowlDebug.log()`, `.download()` and `.clear()`.

## Server

`server/` is a small [Hono](https://hono.dev) app that stores **rooms** in
SQLite, using Node's built-in [`node:sqlite`](https://nodejs.org/api/sqlite.html).
With **Allow prompts from other devices?** ticked in game setup (it is by default), tapping
**Create game** creates a room, and the host's phone shows the **lobby** instead
of word entry: the room's QR code, its code (a button that copies it, for Join game), and how many
prompts are in so far. The count checks the server every 5 seconds while the
page is visible. If the host's phone is a player too, the host can add their
own prompts on the lobby's **My prompts** tab, the same way a guest does. The
lobby opens on **Join code**, and the two are never on screen together, so a
guest scanning the code can't see the host's prompts.

Tapping **Start game** in the lobby closes the room and fetches every prompt
in it, in one request. If the bowl isn't full yet, the host is asked first,
and random prompts fill the rest, so every game starts with a full bowl. If
Start game can't reach the server, the host can try again, or **Fill the bowl
on this phone** (or **device**, on a tablet or computer): everyone adds prompts
on the host's device, and prompts sent from other devices aren't used. The copy
says "this phone" on phones and "this device" elsewhere, from the user agent
(`src/device.ts`).
A reload during the lobby comes back to the same room.

The join link opens the app at `?room=CODE`, which shows the **guest page**
instead of the start screen. A guest who can't scan taps **Join game** on the
start screen (beside **Host game**, which is Play while phones games are off)
and types the code the host reads out; that opens the same link. A code that
isn't found, or a closed room, offers the field again. A guest adds prompts there, and the list saves
itself right after each change, replacing what that phone saved before,
until the host starts the game. The list's buttons lock until the server
answers, so one change can't race another.
By default each device can send the prompts per player; unticking **Limit each
device to N prompts?** in setup lets people share a device, up to the space left
in the bowl.

It is a separate npm package with its own dependencies and tests. Node runs
the TypeScript directly, so there is no build step.

```sh
cd server
npm ci
npm run dev                             # restarts when files change
curl -i http://127.0.0.1:3000/health    # {"status":"ok"}
npm run typecheck                       # Node doesn't check types itself
npx vitest run
```

| Variable          | Default                                       | Description                                              |
| ----------------- | --------------------------------------------- | -------------------------------------------------------- |
| `PORT`            | `3000`                                        | Port to listen on, on `127.0.0.1` only                   |
| `ALLOWED_ORIGINS` | `http://localhost:5173,http://127.0.0.1:5173` | Comma-separated origins allowed to read responses (CORS) |
| `DATABASE_PATH`   | `salad-bowl.db`                               | SQLite file, relative to where the server runs           |

### Endpoints

| Endpoint                                 | Description                                                                                                                                             |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /health`                            | `{ "status": "ok" }`                                                                                                                                    |
| `POST /rooms`                            | Body `{ wordLimit, phoneWordLimit?, code? }`. `201` with `{ code, hostToken }`; `400` if invalid; `409` if the code is in use                           |
| `GET /rooms/:code`                       | `{ code, wordLimit, phoneWordLimit, status, wordCount }` (no host token), or `404`                                                                      |
| `PUT /rooms/:code/phones/:phoneId/words` | Body `{ words }`. Replaces this phone's prompts; `200` with `{ words }`. See below for errors                                                           |
| `GET /rooms/:code/phones/:phoneId/words` | `{ words }`: this phone's prompts. `400` for a bad phone id, `404` for an unknown room                                                                  |
| `POST /rooms/:code/close`                | Needs `Authorization: Bearer <hostToken>`. `200` with `{ status, words }`, every prompt in the room; `403` for a wrong token, `404` for an unknown room |
| `PUT /reports/:id`                       | A playtest report, replacing any earlier one with that id. `201` when new, `200` when replaced. See [Playtest reports](#playtest-reports)               |

- **Codes:** random codes are 4 letters without I or O. A custom code is 4–8
  capital letters (lowercase is converted).
- **Expiry:** a room counts as open only until it's closed or 24 hours old.
  After that it reports `closed`, and its code can be used again. Reusing a
  code deletes the old room's prompts.
- **Host token:** only the device that created a room gets its token, so only
  it can close the room.
- **Phones:** a `phoneId` is a UUID the phone makes for each room and keeps. It
  stands for one phone, not one person: several people can share a phone.
- **Limits:** `wordLimit` caps the whole room. `phoneWordLimit` (1–15) is
  optional and caps each phone; leave it out when phones are shared.
- **Prompts:** each is 3–50 characters once trimmed. Duplicates are compared
  the way the app compares them (case, spaces and punctuation ignored), against
  other phones' prompts and within the list. A phone's own earlier prompts
  don't count, since a `PUT` replaces them.

Sending prompts can fail with:

| Status | `error`            | Meaning                                                                                    |
| ------ | ------------------ | ------------------------------------------------------------------------------------------ |
| `400`  | `invalid-phone-id` | The phone id isn't a UUID                                                                  |
| `400`  | `invalid-words`    | Not a list of up to 450 strings, or some prompts are too short or long (listed in `words`) |
| `400`  | `too-many-words`   | More than the room's `phoneWordLimit`                                                      |
| `404`  | `room-not-found`   | No room has that code                                                                      |
| `409`  | `room-closed`      | The room is closed or expired                                                              |
| `409`  | `room-full`        | The room has no space for the list; `spaceLeft` says how much there is                     |
| `409`  | `duplicate-words`  | Another phone already sent these, or the list repeats them (listed in `words`)             |

`400` means the request itself is wrong; `409` means it clashes with the room
as it is now.

### Playtest reports

Testers' phones (with the `debug` flag) send a report of each game to
`PUT /reports/:id`, and send it again as the game goes on. The id is the
phone's random id and the game's start time, 8–32 letters, digits or dashes.
The body is the report as JSON, under 32 KB, with `version: 1` and a
`build`. They're kept in the `game_reports` table, and there's no endpoint to
read them back: read them on the server's computer, with the server running
or not:

```sh
cd server
npm run reports
```

That prints a table per day: each game's outcome, rounds played, team sizes,
timer, turns, wins, skips, failed requests, errors and phone.
`npm run reports -- --json` prints every report in full.

As the endpoint is public, it takes at most 300 new reports a day (`429` with
`too-many-reports` after that), and replaces each one at most 20 times (`429`
with `too-many-updates`). A wrong id or body gets `400`, and a body over 32 KB
`413`.

### Database migrations

Each migration is a pair of SQL files in `server/migrations/`:
`NNN_name.up.sql` changes the schema and `NNN_name.down.sql` undoes it.
`NNN` is the version, counting up from `001` with no gaps. SQLite's
[`user_version`](https://www.sqlite.org/pragma.html#pragma_user_version)
records how many have run. On startup the server runs any missing `up`s, each
in a transaction, so restarting it upgrades an existing `salad-bowl.db` in
place. It refuses to start if a file is misnamed, a version is missing or
repeated, or a migration lacks a half.

To change the schema, add the next pair of files, with the date and ticket in
a comment at the top; never edit a migration that has shipped.

To roll back, stop the server and run:

```sh
cd server
npm run migrate -- 1    # go back to version 1
npm run migrate         # bring it up to date again
```

A `down` can't bring back the data it drops, so going down first copies the
file to `salad-bowl.db.backup-<time>`. To undo a rollback, stop the server and
copy the backup over `salad-bowl.db`.

The server refuses to start on a database at a version its code doesn't know,
which happens after switching from a branch with newer migrations to an older
one. Roll back on the newer branch first, before switching.

### Developing with the server

`npm run dev` sends the app's `/api/...` requests through a Vite
[proxy](https://vite.dev/config/server-options#server-proxy) to the server
on port 3000 (`.env.development` sets `VITE_API_URL=/api`). The browser only
talks to Vite, so there's no CORS to set up, and the dev server works the same
when opened from another device, for example through Tailscale. Run
`npm start` in `server/` alongside `npm run dev`.

The live build calls the server directly, at the `VITE_API_URL` set in
`build_and_deploy.yml`. To let it in, allow the GitHub Pages origin and expose
the port over HTTPS with [Tailscale Funnel](https://tailscale.com/kb/1223/tailscale-funnel):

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
  the shared `GameConfig`. There is no router — the app is a single page. The
  one exception is a join link: `?room=CODE` shows `GuestScreen` instead, and
  that phone never runs a game. It keeps one random id per room in
  `localStorage` under `salad-bowl:phones`, so a reload brings back what it
  sent.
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
  `public/sounds/` (sources and license in `public/sounds/CREDITS.md`).
  Nothing plays until the first tap or keypress, which also primes every
  sound so iOS will allow later ones (like the timer buzzer). The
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
  source list, scores that don't match the teams) is discarded. Change
  `SAVE_VERSION` whenever the saved types change shape or meaning: it's the
  date of the change plus a word for what changed, like `2026-12-21-rooms`.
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
