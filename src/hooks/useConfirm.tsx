import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react"
import ConfirmDialog from "../components/ConfirmDialog.tsx"
import { useSoundEffects } from "./useSoundEffects.tsx"
import type { SoundName } from "../sounds.ts"

type ConfirmApi = {
  // Asks message with OK/Cancel (ConfirmDialog), then calls answer(yes).
  // Each step has its sound: the light press as it opens, then yesSound for
  // OK (the action's own: the tap, or quit for Quit), or cancel.
  ask: (message: string, yesSound: SoundName, answer: (yes: boolean) => void) => void
  // True while a question is open: the turn timer waits meanwhile.
  asking: boolean
}

type Question = {
  message: string
  yesSound: SoundName
  answer: (yes: boolean) => void
}

const ConfirmContext = createContext<ConfirmApi | null>(null)

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const { play } = useSoundEffects()
  const [question, setQuestion] = useState<Question | null>(null)

  const ask = useCallback(function askWithSounds(message: string, yesSound: SoundName, answer: (yes: boolean) => void) {
    play("press")
    // One at a time: a second question while one is open is dropped.
    setQuestion((open) => open ?? { message, yesSound, answer })
  }, [play])

  function handleAnswer(yes: boolean) {
    if (!question) return
    play(yes ? question.yesSound : "cancel")
    setQuestion(null)
    question.answer(yes)
  }

  const value = useMemo(() => ({ ask, asking: question !== null }), [ask, question])

  return (
    <ConfirmContext.Provider value={value}>
      {children}
      {question && <ConfirmDialog message={question.message} onAnswer={handleAnswer} />}
    </ConfirmContext.Provider>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useConfirm(): ConfirmApi {
  const api = useContext(ConfirmContext)
  if (!api) throw new Error("useConfirm must be used inside <ConfirmProvider>")
  return api
}
