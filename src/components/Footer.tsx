import { CircleHelp, FlaskConical, LogOut, Volume2, VolumeX } from "lucide-react"
import { copy } from "../copy/en.ts"
import { assetUrl } from "../assets.ts"
import { useSoundEffects } from "../hooks/useSoundEffects.tsx"
import { useHoldForFlags } from "../hooks/useHoldForFlags.ts"
import { useHowToPlay } from "../hooks/useHowToPlay.tsx"
import { flags } from "../flags.ts"

type FooterProps = {
  showLogo: boolean
  // Without onQuit there's no Quit link: the guest page has no game to quit.
  // With it, the logo quits too, asking first like the link.
  onQuit?: () => void
  // Where the logo goes when there's no game to quit, like the start screen
  // from the guest page.
  homeHref?: string
  // Help opens How to play. Off on the start screen, which has its own
  // How to play link.
  showHelp?: boolean
}

function LogoFaces() {
  return <>
    <img src={assetUrl("logo.svg")} alt="" className="logo logo--smile" />
    <img src={assetUrl("logo-quit.svg")} alt="" className="logo logo--frown" />
  </>
}

function Footer({ showLogo, onQuit, homeHref, showHelp = true }: FooterProps) {
  const { soundOn, setSoundOn } = useSoundEffects()
  const holdForFlags = useHoldForFlags()
  const { showHowToPlay, showPlaytest } = useHowToPlay()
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
            underway. Its icon shows whether sound is on (a speaker, crossed
            out when off); aria-pressed tells screen readers the same. */}
        {/* A grid, so the links' icons line up in one column after their
            text. */}
        <div className="footer__links">
          {/* SB-111: for testers, on every screen, the start screen too. */}
          {flags.debug &&
            <button type="button" className="footer__link footer__playtest" onClick={showPlaytest}>
              <span className="footer__label" data-widest={copy.footer.playtestLabel}>
                {copy.footer.playtestLabel}
              </span>
              <FlaskConical size="1.15em" aria-hidden="true" />
            </button>}
          {/* The rules, past the start screen: a turn waits while they're
              open. */}
          {showHelp &&
            <button type="button" className="footer__link footer__help" onClick={showHowToPlay}>
              <span className="footer__label" data-widest={copy.footer.helpLabel}>
                {copy.footer.helpLabel}
              </span>
              <CircleHelp size="1.15em" aria-hidden="true" />
            </button>}
          <button
            type="button"
            className="footer__link footer__sound"
            aria-pressed={soundOn}
            onClick={() => setSoundOn(!soundOn)}
          >
            {/* Room for its bold form, so a press doesn't move the icons
                (see .footer__label). */}
            <span className="footer__label" data-widest={copy.footer.soundLabel}>
              {copy.footer.soundLabel}
            </span>
            {/* The usual speaker icons: decoration, as aria-pressed says the
                same. Both are here: hovering or pressing shows the one a
                press will change it to (CSS swaps them). */}
            <span className="footer__icons" aria-hidden="true">
              <span className="footer__icon-now">
                {soundOn ? <Volume2 size="1.15em" /> : <VolumeX size="1.15em" />}
              </span>
              <span className="footer__icon-next">
                {soundOn ? <VolumeX size="1.15em" /> : <Volume2 size="1.15em" />}
              </span>
            </span>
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
