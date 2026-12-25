import "@testing-library/jest-dom/vitest"
import { beforeEach } from "vitest"
import { setAllFlags } from "./flags.ts"

// jsdom has no Web Audio, so SoundProvider loads and plays nothing in
// component tests. useSoundEffects.test.tsx stubs it to test playback.

// Tests see every feature flag on, like `npm run dev`. A test that checks a
// hidden feature turns its flag off with setFlag (src/test/flags.ts).

beforeEach(() => {
  setAllFlags(true)
})
