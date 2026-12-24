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
