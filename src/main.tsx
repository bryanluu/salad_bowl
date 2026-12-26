import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import "./styles/reset.css"
import "./styles/variables.css"
import "./styles/global.css"
import App from "./App.tsx"
import { SoundProvider } from "./hooks/useSoundEffects.tsx"
import { ConfirmProvider } from "./hooks/useConfirm.tsx"
import { HowToPlayProvider } from "./hooks/useHowToPlay.tsx"
import { installDebug } from "./debug/install.ts"
import { restoreAbVariants } from "./abTest.ts"
import { trackPointer } from "./device.ts"

// Does nothing without the debug flag (src/debug/).
installDebug()
// A reload mid-game keeps that game's A/B variants (src/abTest.ts).
restoreAbVariants()
// Lets a tap's press linger longer than a cursor's hover (variables.css).
trackPointer(document.documentElement)

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <SoundProvider>
      <ConfirmProvider>
        <HowToPlayProvider>
          <App />
        </HowToPlayProvider>
      </ConfirmProvider>
    </SoundProvider>
  </StrictMode>,
)
