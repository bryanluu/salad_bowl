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

// The QR code's size, and its loading placeholder's.
const qrSize = 160

// The room's QR code and code, or why there's no room.
function RoomPanel({ state }: { state: RoomState }) {
  if (state.status === "off") return null
  // While the room is set up: the ready panel's layout, with a spinner for
  // the QR code and a blank code, so nothing moves when they arrive.
  if (state.status === "creating") {
    return (
      <div className="room">
        <div className="room-panel room-panel--ready" role="status">
          <div className="room-panel__qr room-panel__qr--loading" style={{ width: qrSize, height: qrSize }}>
            <span className="spinner" aria-hidden="true" />
            <p className="room-panel__loading">{copy.wordEntry.room.creating}</p>
          </div>
          <p className="room-panel__label">{copy.wordEntry.room.codeLabel}</p>
          <div className="btn btn--secondary room-panel__copy room-panel__copy--loading" aria-hidden="true">
            {/* Hidden letters, so the blank button is as tall as with a code. */}
            <span className="room-panel__code room-panel__code--blank">XXXX</span>
            <Copy size={iconSize} />
          </div>
        </div>
        <p className="room__hint">{copy.wordEntry.room.help}</p>
      </div>
    )
  }
  if (state.status !== "ready") {
    return (
      <div className="room-panel" role="status">
        <p className="room-panel__message">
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
            size={qrSize}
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
