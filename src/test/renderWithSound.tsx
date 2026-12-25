import type { ReactElement } from "react"
import { render } from "@testing-library/react"
import { SoundProvider } from "../hooks/useSoundEffects.tsx"
import { ConfirmProvider } from "../hooks/useConfirm.tsx"
import { HowToPlayProvider } from "../hooks/useHowToPlay.tsx"

// Component tests render inside a SoundProvider (useSoundEffects throws
// without one). The provider's play() calls stay inert in tests — no
// gesture fires, so the autoplay gate holds — but the context must exist.
// They're inside a ConfirmProvider too, for the questions screens ask, and
// a HowToPlayProvider, for the rules the footer and start screen open.
export function renderWithSound(ui: ReactElement) {
  return render(
    <SoundProvider>
      <ConfirmProvider>
        <HowToPlayProvider>
          {ui}
        </HowToPlayProvider>
      </ConfirmProvider>
    </SoundProvider>,
  )
}
