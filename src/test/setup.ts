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

// jsdom has <dialog> but not its methods: open and close it by attribute.
if (!HTMLDialogElement.prototype.showModal) {
  HTMLDialogElement.prototype.showModal = function showModal(this: HTMLDialogElement) {
    this.setAttribute("open", "")
  }
  HTMLDialogElement.prototype.close = function close(this: HTMLDialogElement) {
    this.removeAttribute("open")
  }
}
