import { useEffect, useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { Check, Copy } from "lucide-react"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { joinUrl } from "../rooms/joinUrl.ts"
import { iconSize } from "./iconSize.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"

// How long the button shows "Copied!" before going back to the copy icon.
const copiedDisplayMs = 2000

// The room code, as a button that copies it: guests who can't scan the QR
// code enter it under Join game on the start screen.
function CopyCode({ code }: { code: string }) {
  const { play } = useSoundEffects()
  const [copied, setCopied] = useState(false)
  const codeRef = useRef<HTMLSpanElement>(null)

  useEffect(function resetCopiedAfterAWhile() {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), copiedDisplayMs)
    return () => clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    play("tap")
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
    } catch (error) {
      // Some browsers refuse clipboard access. Select the code instead, so
      // the host can copy it by hand.
      console.warn("Could not copy the room code:", error)
      if (codeRef.current) window.getSelection()?.selectAllChildren(codeRef.current)
    }
  }

  return (
    <button
      className="btn btn--secondary room-panel__copy"
      type="button"
      aria-label={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyCodeLabel(code)}
      title={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyCodeLabel(code)}
      onClick={handleCopy}
    >
      <span className="room-panel__code" ref={codeRef}>{code}</span>
      {copied ? <Check size={iconSize} aria-hidden="true" /> : <Copy size={iconSize} aria-hidden="true" />}
    </button>
  )
}

// The room's QR code and code, or why there's no room.
function RoomPanel({ state }: { state: RoomState }) {
  if (state.status === "off") return null
  if (state.status !== "ready") {
    return (
      <div className="room-panel" role="status">
        <p className="room-panel__message">
          {state.status === "creating" && copy.wordEntry.room.creating}
          {state.status === "failed" && (
            state.reason === "code-in-use" ? copy.wordEntry.room.codeTaken
              : state.reason === "given-up" ? copy.wordEntry.room.givenUp
                : copy.wordEntry.room.failed
          )}
        </p>
      </div>
    )
  }

  const url = joinUrl(state.room.code)
  return (
    <div className="room">
      <div className="room-panel room-panel--ready" role="status">
        <div className="room-panel__qr">
          <QRCodeSVG
            value={url}
            size={160}
            marginSize={2}
            title={copy.wordEntry.room.qrLabel(state.room.code)}
            role="img"
          />
        </div>
        <p className="room-panel__label">{copy.wordEntry.room.codeLabel}</p>
        <CopyCode code={state.room.code} />
      </div>
      <p className="room__hint">{copy.wordEntry.room.help}</p>
    </div>
  )
}

export default RoomPanel
