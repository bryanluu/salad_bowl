import { useEffect, useRef } from "react"
import { flags, flagsPageUrl } from "../flags.ts"

// How long the logo must be held to open the flags page.
export const HOLD_FOR_FLAGS_MS = 5000

// A tester's shortcut (the flagsShortcut flag): holding the salad bowl logo
// for 5 seconds opens the flags page, instead of typing `?flags` on a phone.
// Returns props to spread on the logo; with the flag off, there are none.
export function useHoldForFlags(open: () => void = () => window.location.assign(flagsPageUrl())) {
  const timer = useRef<number | null>(null)
  // Set once the hold has opened the page, so the click that ends the press
  // doesn't also do the logo's usual job (quitting, or going home).
  const opened = useRef(false)

  useEffect(function stopTimerOnUnmount() {
    return () => { if (timer.current !== null) window.clearTimeout(timer.current) }
  }, [])

  if (!flags.flagsShortcut) return {}

  function cancel() {
    if (timer.current !== null) window.clearTimeout(timer.current)
    timer.current = null
  }

  return {
    onPointerDown(event: React.PointerEvent) {
      if (!event.isPrimary) return
      cancel()
      opened.current = false
      timer.current = window.setTimeout(() => {
        timer.current = null
        opened.current = true
        open()
      }, HOLD_FOR_FLAGS_MS)
    },
    onPointerUp: cancel,
    onPointerLeave: cancel,
    onPointerCancel: cancel,
    onClickCapture(event: React.MouseEvent) {
      if (!opened.current) return
      opened.current = false
      event.preventDefault()
      event.stopPropagation()
    },
    // A long press on an image opens the phone's save-image menu instead.
    onContextMenu(event: React.MouseEvent) {
      event.preventDefault()
    },
  }
}
