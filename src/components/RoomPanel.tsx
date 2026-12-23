import { useEffect, useRef, useState } from "react"
import { QRCodeSVG } from "qrcode.react"
import { Check, Copy } from "lucide-react"
import { copy } from "../copy/en.ts"
import type { RoomState } from "../hooks/useRoom.ts"
import { joinUrl } from "../rooms/joinUrl.ts"
import { iconSize } from "./iconSize.ts"

// How long the button shows "Copied!" before going back to the copy icon.
const copiedDisplayMs = 2000

// The join link as text, for players who can't scan the QR code.
function CopyLink({ url }: { url: string }) {
  const [copied, setCopied] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(function resetCopiedAfterAWhile() {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), copiedDisplayMs)
    return () => clearTimeout(timer)
  }, [copied])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
    } catch (error) {
      // Some browsers refuse clipboard access. Select the link instead, so
      // the host can copy it by hand.
      console.warn("Could not copy the join link:", error)
      inputRef.current?.select()
    }
  }

  return (
    <div className="copy-link">
      <label className="sr-only" htmlFor="join-link">{copy.wordEntry.room.joinLinkLabel}</label>
      <input
        className="input copy-link__input"
        id="join-link"
        type="text"
        value={url}
        ref={inputRef}
        readOnly
        onFocus={(event) => event.currentTarget.select()}
      />
      <button
        className="btn btn--secondary btn--icon"
        type="button"
        aria-label={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyLinkLabel}
        title={copied ? copy.wordEntry.room.copiedLabel : copy.wordEntry.room.copyLinkLabel}
        onClick={handleCopy}
      >
        {copied ? <Check size={iconSize} aria-hidden="true" /> : <Copy size={iconSize} aria-hidden="true" />}
      </button>
    </div>
  )
}

// The room's code, QR code and join link, or why there's no room.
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
        <p className="room-panel__label">{copy.wordEntry.room.codeLabel}</p>
        <p className="room-panel__code">{state.room.code}</p>
        <div className="room-panel__qr">
          <QRCodeSVG
            value={url}
            size={160}
            marginSize={2}
            title={copy.wordEntry.room.qrLabel(state.room.code)}
            role="img"
          />
        </div>
        <CopyLink url={url} />
      </div>
      <p className="room__hint">{copy.wordEntry.room.help}</p>
    </div>
  )
}

export default RoomPanel
