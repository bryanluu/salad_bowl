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
