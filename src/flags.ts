// Feature flags: hide a feature that's merged but not ready for everyone.
//
// Each flag's default comes from the build: a Vite env var set to "on".
// `.env.development` turns flags on, so `npm run dev` and the Tailscale
// preview show everything; the GitHub Pages build leaves them unset, so the
// published game hides them.
//
// One browser can override a default, to test a hidden feature on the live
// site: open the game with `?flags=phones` to turn it on, or `?flags=-phones`
// to turn it off again. The override is kept in localStorage.
//
// Flags only hide UI. The server is public and keeps its own checks.
// A flag is temporary: once its feature ships, delete the flag and the checks
// that read it (see "Feature flags" in the README).

export type FlagName = "phones"

export type Flags = Record<FlagName, boolean>

// What each flag hides, and its ticket:
//   phones  the whole phones suite (SB-67): setup's phone options, rooms,
//           the join page, and the host's lobby and fetch (SB-47)
export const buildDefaults: Flags = {
  phones: import.meta.env.VITE_FLAG_PHONES === "on",
}

const flagNames = Object.keys(buildDefaults) as FlagName[]

const STORAGE_KEY = "salad-bowl:flags"

function isFlagName(name: string): name is FlagName {
  return (flagNames as string[]).includes(name)
}

// This browser's overrides, like { "phones": true }. Anything malformed is
// ignored, and storage that can't be read means no overrides.
function readOverrides(storage: Storage): Partial<Flags> {
  try {
    const parsed: unknown = JSON.parse(storage.getItem(STORAGE_KEY) ?? "{}")
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) return {}
    return Object.fromEntries(
      Object.entries(parsed).filter(([name, on]) => isFlagName(name) && typeof on === "boolean"),
    )
  } catch {
    return {}
  }
}

// Overrides in a link: `?flags=phones,-other` turns phones on and other off.
// Unknown names are ignored.
function overridesFromUrl(search: string): Partial<Flags> {
  const param = new URLSearchParams(search).get("flags")
  if (param === null) return {}
  const overrides: Partial<Flags> = {}
  for (const part of param.split(",")) {
    const name = part.trim().replace(/^-/, "")
    if (isFlagName(name)) overrides[name] = !part.trim().startsWith("-")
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
  const overrides = { ...readOverrides(storage), ...fromUrl }
  if (Object.keys(fromUrl).length > 0) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(overrides))
    } catch {
      // Best-effort: the link still works for this visit.
    }
  }
  return { ...defaults, ...overrides }
}

// The flags for this visit, read once when the app loads. Tests change them
// with setFlag in src/test/flags.ts.
export const flags: Flags = readFlags()

// Turned on here only by an override, so a link this browser shares (like a
// join link) has to carry it for the other phone to see the feature too.
export function onlyByOverride(name: FlagName): boolean {
  return flags[name] && !buildDefaults[name]
}
