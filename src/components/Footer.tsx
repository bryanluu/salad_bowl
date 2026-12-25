import { LogOut, Volume2, VolumeX } from "lucide-react"
import { copy } from "../copy/en.ts"
import { assetUrl } from "../assets.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useHoldForFlags } from "../hooks/useHoldForFlags.ts"

type FooterProps = {
  showLogo: boolean
  // Without onQuit there's no Quit link: the guest page has no game to quit.
  // With it, the logo quits too, asking first like the link.
  onQuit?: () => void
  // Where the logo goes when there's no game to quit, like the start screen
  // from the guest page.
  homeHref?: string
}

function LogoFaces() {
  return <>
    <img src={assetUrl("logo.svg")} alt="" className="logo logo--smile" />
    <img src={assetUrl("logo-quit.svg")} alt="" className="logo logo--frown" />
  </>
}

function Footer({ showLogo, onQuit, homeHref }: FooterProps) {
  const { soundOn, setSoundOn } = useSoundEffects()
  const holdForFlags = useHoldForFlags()
  const currentYear = new Date().getFullYear()

  return (
    <footer>
      <div className="footer__group">
        {/* The logo goes back to the start screen. During a game it quits,
            so it frowns like the Quit link below while either is hovered,
            focused or pressed (the :has() rules in global.css); at rest it
            smiles, so the group doesn't read as sad. */}
        {showLogo && (onQuit
          ? <button type="button" className="footer__logo footer__logo--quits" aria-label={copy.footer.quitLogoLabel} onClick={onQuit} {...holdForFlags}>
            <LogoFaces />
          </button>
          : homeHref
            ? <a className="footer__logo" href={homeHref} aria-label={copy.footer.homeLabel} {...holdForFlags}>
              <LogoFaces />
            </a>
            : <span className="footer__logo" aria-hidden="true" {...holdForFlags}><LogoFaces /></span>)}
        {/* The sound preference is the one persisted setting (see
            useSoundEffects), so this link shows on every screen, start
            included — unlike Quit, which only exists once a game is
            underway. The visible label states the current state and is
            the button's accessible name, so there's deliberately no
            aria-pressed on top of it (it would announce the state twice). */}
        {/* A grid, so the links' icons line up in one column after their
            text. */}
        <div className="footer__links">
          <button
            type="button"
            className="footer__link footer__sound"
            onClick={() => setSoundOn(!soundOn)}
          >
            {/* Room for the widest it gets, bold "SFX: Off", so pressing or
                switching it doesn't move the icons (see .footer__label). */}
            <span className="footer__label" data-widest={copy.footer.soundLabel(false)}>
              {copy.footer.soundLabel(soundOn)}
            </span>
            {/* The usual speaker icons, showing the current state like the
                label: decoration, so the label stays the name. */}
            {soundOn
              ? <Volume2 size="1.15em" aria-hidden="true" />
              : <VolumeX size="1.15em" aria-hidden="true" />}
          </button>
          {showLogo && onQuit &&
            <button type="button" className="footer__link footer__quit" onClick={onQuit}>
              <span className="footer__label" data-widest={copy.footer.quitLabel}>
                {copy.footer.quitLabel}
              </span>
              <LogOut size="1.15em" aria-hidden="true" />
            </button>}
        </div>
      </div>
      <span>© {currentYear} Bryan Luu</span>
    </footer>
  )
}

export default Footer
