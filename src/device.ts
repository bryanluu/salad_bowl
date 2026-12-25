// What to call the device the game is running on, in the copy: "this phone"
// on phones, "this device" on tablets and computers. Other people's devices
// are always "devices", since we can't know what they are.
//
// Read from the user agent, the one hint every browser gives: phones say
// iPhone (or iPod), or Android with "Mobile"; Android tablets leave
// "Mobile" out. iPads report themselves as Macs, so they're devices too.
export function isPhone(userAgent: string): boolean {
  return /iPhone|iPod/.test(userAgent) || (/Android/.test(userAgent) && /Mobile/.test(userAgent))
}

export const thisDevice = typeof navigator !== "undefined" && isPhone(navigator.userAgent)
  ? "this phone"
  : "this device"

// What pressing a button is called: "tap" on touch screens (phones and
// tablets), "click" with a mouse or trackpad. Goes by the main pointer, so a
// laptop with a touch screen still says "click".
export const press: "tap" | "click" =
  typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches ? "tap" : "click"

// Marks the page with the kind of pointer used last (data-pointer="touch",
// "mouse" or "pen" on <html>), for CSS that can't tell on its own: an iPad
// with a trackpad has both. A tap's pressed look then holds after the finger
// lifts (variables.css), while a cursor's hover clears as soon as it leaves.
export function trackPointer(root: HTMLElement): void {
  const update = (event: PointerEvent) => {
    if (root.dataset.pointer !== event.pointerType) root.dataset.pointer = event.pointerType
  }
  // Capture, so a handler that stops the event can't hide it. A cursor
  // moves before it presses; a finger only presses.
  root.addEventListener("pointerdown", update, { capture: true, passive: true })
  root.addEventListener("pointermove", update, { capture: true, passive: true })
}
