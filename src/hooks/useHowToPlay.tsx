import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import HowToPlayDialog from "../components/HowToPlayDialog.tsx"
import PlaytestDialog from "../components/PlaytestDialog.tsx"
import { useSoundEffects } from "./useSoundEffects.tsx"

type HowToPlayApi = {
  // Opens the rules (HowToPlayDialog), over whatever screen is showing.
  showHowToPlay: () => void
  // Opens Playtesting (PlaytestDialog, SB-111), for testers.
  showPlaytest: () => void
  // True while either is open: the turn timer waits meanwhile, as for a
  // question (useConfirm).
  showingHelp: boolean
}

const HowToPlayContext = createContext<HowToPlayApi | null>(null)

export function HowToPlayProvider({ children }: { children: ReactNode }) {
  const { play } = useSoundEffects()
  const [showing, setShowing] = useState<"rules" | "playtest" | null>(null)

  const showHowToPlay = useCallback(function showWithSound() {
    play("press")
    setShowing("rules")
  }, [play])

  const showPlaytest = useCallback(function showWithSound() {
    play("press")
    setShowing("playtest")
  }, [play])

  function close() {
    play("press")
    setShowing(null)
  }

  const value = useMemo(
    () => ({ showHowToPlay, showPlaytest, showingHelp: showing !== null }),
    [showHowToPlay, showPlaytest, showing],
  )

  return (
    <HowToPlayContext.Provider value={value}>
      {children}
      {showing === "rules" && <HowToPlayDialog onClose={close} />}
      {showing === "playtest" && <PlaytestDialog onClose={close} />}
    </HowToPlayContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHowToPlay(): HowToPlayApi {
  const api = useContext(HowToPlayContext)
  if (!api) throw new Error("useHowToPlay must be used inside <HowToPlayProvider>")
  return api
}
