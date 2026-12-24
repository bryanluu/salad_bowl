import { useEffect, useState } from "react"

// For a button that takes focus as its screen appears (autoFocus), so Enter
// presses it: hides its focus ring until a key is pressed. Shown from the
// start, the ring looked like the button was already chosen. Spread the
// result onto the button; see [data-quiet-focus] in global.css.
export function useQuietFocus(): { "data-quiet-focus"?: true } {
  const [quiet, setQuiet] = useState(true)

  useEffect(function showRingOnceKeysAreUsed() {
    if (!quiet) return
    const showRing = () => setQuiet(false)
    window.addEventListener("keydown", showRing)
    return () => window.removeEventListener("keydown", showRing)
  }, [quiet])

  return quiet ? { "data-quiet-focus": true } : {}
}
