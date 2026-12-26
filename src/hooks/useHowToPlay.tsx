import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import HowToPlayDialog from "../components/HowToPlayDialog.tsx"
import { useSoundEffects } from "./useSoundEffects.tsx"

type HowToPlayApi = {
  // Opens the rules (HowToPlayDialog), over whatever screen is showing.
  showHowToPlay: () => void
  // True while they're open: the turn timer waits meanwhile, as for a
  // question (useConfirm).
  showingHowToPlay: boolean
}

const HowToPlayContext = createContext<HowToPlayApi | null>(null)

export function HowToPlayProvider({ children }: { children: ReactNode }) {
  const { play } = useSoundEffects()
  const [showing, setShowing] = useState(false)

  const showHowToPlay = useCallback(function showWithSound() {
    play("press")
    setShowing(true)
  }, [play])

  function close() {
    play("press")
    setShowing(false)
  }

  const value = useMemo(() => ({ showHowToPlay, showingHowToPlay: showing }), [showHowToPlay, showing])

  return (
    <HowToPlayContext.Provider value={value}>
      {children}
      {showing && <HowToPlayDialog onClose={close} />}
    </HowToPlayContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useHowToPlay(): HowToPlayApi {
  const api = useContext(HowToPlayContext)
  if (!api) throw new Error("useHowToPlay must be used inside <HowToPlayProvider>")
  return api
}
