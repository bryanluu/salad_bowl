// Feature flags: hide a feature that's merged but not ready for everyone.
//
// Each flag's default comes from the build: a Vite env var set to "on".
// `.env.development` turns flags on, so `npm run dev` and the Tailscale
// preview show everything; the GitHub Pages build leaves them unset, so the
// published game hides them.
//
// One browser can override a default, to test a hidden feature on the live
// site: the flags page (`?flags`) has a switch for each, and a link can carry
// one (`?flags=phones` on, `?flags=-phones` off), or turn every flag on
// (`?flags=all`). Overrides are kept in localStorage.
//
// Flags only hide UI. The server is public and keeps its own checks.
// A flag is temporary: once its feature ships, delete the flag and the checks
// that read it (see "Feature flags" in the README).

export type FlagName = "phones" | "swipeCard" | "flagsShortcut" | "debug" | "editInPlace" | "rankScores" | "abTest" | "players" | "sharedPhones"

export type Flags = Record<FlagName, boolean>

// What each flag hides, and its ticket:
//   phones     the whole phones suite (SB-67): setup's phone options, rooms,
//              the guest page, and the host's lobby and fetch (SB-47)
//   swipeCard  the prompt card follows the finger and flies off when swiped,
//              instead of the slider knob (SB-74)
//   flagsShortcut  holding the logo for 5 seconds opens the flags page
//              (SB-81). Not a feature to ship: a tester's shortcut, turned
//              on per browser.
//   debug      records what happens on this device, for playtests and bug
//              hunts, without changing the game (SB-86). See src/debug/.
//              Also not a feature to ship.
//   editInPlace  the prompt field is the list's last row, and a tapped
//              prompt is changed in its own row (SB-96), instead of going
//              back into the field above the list. Kept behind a flag to
//              compare the two with players.
//   rankScores the score tables list teams by score, highest first (SB-103),
//              instead of in setup's order. For A/B testing.
//   abTest     each new game turns every A/B flag (abFlags() in src/abTest.ts:
//              every unpublished feature) on or off at random, and the debug
//              log records which (SB-104, SB-111).
//              For testing variants with players; not a feature to ship,
//              and off in development too.
//   players    players are numbered through the teams in setup's order
//              (SB-115), and the curtains and the turn name whose turn it is:
//              Player 4 on Team 2 (SB-72). Teams take turns, and so do the
//              players within each team.
//   sharedPhones a phone can add prompts for players without one, and setup
//              asks how many devices there are (SB-108). Needs phones too.
//              Parked (SB-114): see parkedFeatures.
export const buildDefaults: Flags = {
  phones: import.meta.env.VITE_FLAG_PHONES === "on",
  swipeCard: import.meta.env.VITE_FLAG_SWIPE_CARD === "on",
  flagsShortcut: import.meta.env.VITE_FLAG_FLAGS_SHORTCUT === "on",
  debug: import.meta.env.VITE_FLAG_DEBUG === "on",
  editInPlace: import.meta.env.VITE_FLAG_EDIT_IN_PLACE === "on",
  rankScores: import.meta.env.VITE_FLAG_RANK_SCORES === "on",
  abTest: import.meta.env.VITE_FLAG_AB_TEST === "on",
  players: import.meta.env.VITE_FLAG_PLAYERS === "on",
  sharedPhones: import.meta.env.VITE_FLAG_SHARED_PHONES === "on",
}

export const flagNames = Object.keys(buildDefaults) as FlagName[]

// Flags for testers, not features of the game: never in the A/B draw, nor
// in the Playtesting dialog's list of what a game tests (SB-111).
export const testerTools = ["flagsShortcut", "debug", "abTest"] as const satisfies readonly FlagName[]

export type TesterTool = typeof testerTools[number]

export type FeatureName = Exclude<FlagName, TesterTool>

export function isFeature(name: FlagName): name is FeatureName {
  return !(testerTools as readonly FlagName[]).includes(name)
}

// Features taken out of playtests until they're reworked (SB-114): not in
// the A/B draw or the Playtesting dialog, not on the flags page, and not
// turned on by `?flags=all` or a saved override, so testers who saved one
// before don't keep seeing it. Only a build that turns one on (development,
// the Tailscale preview) or a link that names it shows it, for that visit.
export const parkedFeatures = ["sharedPhones"] as const satisfies readonly FeatureName[]

export function isParked(name: FlagName): boolean {
  return (parkedFeatures as readonly FlagName[]).includes(name)
}

// The features being tested: every one the build doesn't turn on, and isn't
// parked. Publishing one (its VITE_FLAG_* in the Pages build) takes it out.
export function unpublishedFeatures(): FeatureName[] {
  return flagNames.filter((name): name is FeatureName => isFeature(name) && !isParked(name) && !buildDefaults[name])
}

const STORAGE_KEY = "salad-bowl:flags"

// In a link, and kept as it is: every flag but the parked ones.
const ALL_FLAGS = "all"

function isFlagName(name: string): name is FlagName {
  return (flagNames as string[]).includes(name)
}

// The flags page's unsaved changes: the whole set of overrides it would
// save. Per tab (sessionStorage), so a reload of the page keeps them.
const DRAFT_KEY = "salad-bowl:flags-draft"

// Overrides as a link sets them and this browser keeps them: flag by flag,
// plus `all` when the link turned every flag on. `all` is kept as it is,
// not as the flags it meant then, so a flag added later is on too.
type Saved = Partial<Flags> & { [ALL_FLAGS]?: true }

// Every flag a saved `all` turns on, then the flags named one by one.
function expand(saved: Saved): Partial<Flags> {
  const { [ALL_FLAGS]: all, ...named } = saved
  const every = all ? Object.fromEntries(flagNames.filter((name) => !isParked(name)).map((name) => [name, true])) : {}
  return { ...every, ...named }
}

// This browser's overrides, like { "phones": true }. Anything malformed is
// ignored, and storage that can't be read means no overrides.
export function readOverrides(storage: Storage = window.localStorage): Partial<Flags> {
  return expand(readSaved(STORAGE_KEY, storage) ?? {})
}

// Overrides saved under key, or null when there are none.
function readSaved(key: string, storage: Storage): Saved | null {
  try {
    const saved = storage.getItem(key)
    if (saved === null) return null
    const parsed: unknown = JSON.parse(saved)
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return null
    return Object.fromEntries(
      Object.entries(parsed).filter(([name, on]) =>
        (name === ALL_FLAGS && on === true)
        || (isFlagName(name) && !isParked(name) && typeof on === "boolean")),
    )
  } catch {
    return null
  }
}

// Overrides in a link: `?flags=phones,-other` turns phones on and other off.
// `all` turns on every flag there is but the parked ones, now and as flags
// are added, so a tester never has to open the link again; it replaces what
// was saved before. Later parts still apply, so `all,-debug` is every flag
// but debug. Unknown names are ignored.
function overridesFromUrl(search: string): Saved {
  const param = new URLSearchParams(search).get("flags")
  if (param === null) return {}
  let overrides: Saved = {}
  for (const part of param.split(",")) {
    const name = part.trim().replace(/^-/, "")
    if (name === ALL_FLAGS && !part.trim().startsWith("-")) {
      overrides = { [ALL_FLAGS]: true }
    } else if (isFlagName(name)) {
      overrides[name] = !part.trim().startsWith("-")
    }
  }
  return overrides
}

// Works out every flag: the build's default, then this browser's saved
// overrides, then any in the link, which are saved for next time.
export function readFlags(
  search = window.location.search,
  storage: Storage = window.localStorage,
  defaults: Flags = buildDefaults,
): Flags {
  const fromUrl = overridesFromUrl(search)
  // A link with `all` starts afresh; any other adds to what was saved.
  const saved = ALL_FLAGS in fromUrl ? {} : readSaved(STORAGE_KEY, storage) ?? {}
  const overrides: Saved = { ...saved, ...fromUrl }
  if (Object.keys(fromUrl).length > 0) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(overrides))
    } catch {
      // Best-effort: the link still works for this visit.
    }
  }
  return { ...defaults, ...expand(overrides) }
}

// Replaces this browser's overrides; a flag left out goes back to the
// build's default. The flags page saves each flag by name, so after it a
// saved `all` no longer turns on flags added later. Returns false when
// storage can't be written.
export function saveOverrides(overrides: Partial<Flags>, storage: Storage = window.localStorage): boolean {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(overrides))
    return true
  } catch {
    return false
  }
}

// The flags page's unsaved changes, if any (see DRAFT_KEY).
export function readDraft(storage: Storage = window.sessionStorage): Partial<Flags> | null {
  const draft = readSaved(DRAFT_KEY, storage)
  return draft && expand(draft)
}

// Best-effort: without storage, the changes just don't survive a reload.
export function saveDraft(draft: Partial<Flags> | null, storage: Storage = window.sessionStorage) {
  try {
    if (draft === null) storage.removeItem(DRAFT_KEY)
    else storage.setItem(DRAFT_KEY, JSON.stringify(draft))
  } catch {
    // Nothing to do.
  }
}

// The flags page: the app opened with `?flags` and no value.
export function isFlagsPage(search = window.location.search): boolean {
  return new URLSearchParams(search).get("flags") === ""
}

// The flags page's address, from wherever the app is.
export function flagsPageUrl(pathname = window.location.pathname): string {
  return `${pathname}?flags`
}

// The flags for this visit, read once when the app loads. Tests change them
// with setFlag in src/test/flags.ts.
export const flags: Flags = readFlags()

// Turned on here only by an override, so a link this browser shares (like a
// join link) has to carry it for the other phone to see the feature too.
export function onlyByOverride(name: FlagName): boolean {
  return flags[name] && !buildDefaults[name]
}
