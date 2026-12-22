import { buildDefaults, flags, type FlagName } from "../flags.ts"

// Tests run with every flag on in the build, like `npm run dev` (see
// setup.ts). Turn one off for a test with setFlag("phones", false), or set
// how it got there with setFlag("phones", true, { byOverride: true }).
// setup.ts resets them before each test.
export function setFlag(name: FlagName, on: boolean, { byOverride = false } = {}) {
  flags[name] = on
  buildDefaults[name] = on && !byOverride
}

export function setAllFlags(on: boolean) {
  for (const name of Object.keys(flags) as FlagName[]) setFlag(name, on)
}
