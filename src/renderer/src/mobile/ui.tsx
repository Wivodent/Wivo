/**
 * Small pieces the phone app's screens share: the Wivo mark, the top bar, a
 * round icon button and the "Undo" bar. Their look is in styles/index.css
 * ("Phone app").
 */
import type { ReactNode } from 'react'
import { ChevronLeft, Menu } from 'lucide-react'
import { Layer } from '../components/ui/Layer'
import { t } from '@/lib/i18n'

/** The tooth with its w: the logo's outline, as the start screen draws it. */
export function WivoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="150 130 468 500" fill="none" aria-hidden="true"
      stroke="#0ab6c9" strokeWidth={46} strokeLinecap="round" strokeLinejoin="round">
      <path d="M385 195C345 195 315 165 275 165C225 165 186 205 186 272C186 335 228 365 234 425C242 495 245 590 290 590C312 590 324 575 337 550" />
      <path d="M385 195C425 195 455 165 495 165C545 165 584 205 584 272C584 335 542 365 536 425C528 495 525 590 480 590C458 590 446 575 433 550" />
      <path d="M296 450L337 550C352 520 366 442 385 442C404 442 418 520 433 550L474 450" />
    </svg>
  )
}

/** The top of a main screen: the menu button and the logo both open the menu; the screen's own buttons on the right. */
export function PhoneTopBar({ onMenu, right }: { onMenu: () => void; right?: ReactNode }) {
  return (
    <header className="flex items-center gap-2 px-4 pb-1"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
      <button type="button" onClick={onMenu} aria-label={t('phone.menu.open')} title={t('phone.menu.open')} aria-haspopup="dialog" data-phone-menu-button
        className="phone-menu-button flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <Menu size={22} aria-hidden="true" />
      </button>
      <button type="button" onClick={onMenu} aria-label={t('phone.menu.open')} aria-haspopup="dialog" data-phone-logo
        className="flex min-h-[48px] min-w-0 items-center gap-2 rounded-2xl px-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
        <WivoMark size={32} />
        <span className="text-[26px] font-bold leading-none tracking-tight text-page-ink">Wivo</span>
      </button>
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </header>
  )
}

/** The top of a screen one step in: back, and what belongs to the screen on the right. */
export function PhoneBackBar({ onBack, right }: { onBack: () => void; right?: ReactNode }) {
  return (
    <header className="flex items-center gap-2 px-4 pb-1"
      style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}>
      <RoundButton label={t('mobile.back')} onClick={onBack}><ChevronLeft size={24} aria-hidden="true" /></RoundButton>
      {right && <div className="ml-auto flex items-center gap-2">{right}</div>}
    </header>
  )
}

export function RoundButton({ label, onClick, children, data }: {
  label: string; onClick: () => void; children: ReactNode; data?: string
}) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} data-phone-button={data}
      className="phone-round flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-ink focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
      {children}
    </button>
  )
}

/** "Printing started · Undo", above the foot of the screen, for as long as it can be undone. */
export function UndoBar({ label, onUndo, error, raised = false }: {
  label: string | null; onUndo: () => void; error?: string | null
  /** Above the job's big button. */
  raised?: boolean
}) {
  if (!label && !error) return null
  return (
    <Layer>
      <div className="pointer-events-none fixed inset-x-0 z-toast flex justify-center px-4"
        style={{ bottom: `calc(env(safe-area-inset-bottom) + ${raised ? '5.75rem' : '1rem'})` }}>
        {error ? (
          <p role="alert" className="pointer-events-auto w-full max-w-md rounded-2xl bg-red-700 px-4 py-3 text-sm font-semibold text-white shadow-panel">{error}</p>
        ) : (
          <div role="status" data-phone-undo
            className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-[#1e2452] py-1.5 pl-4 pr-1.5 text-white shadow-panel">
            <span className="min-w-0 flex-1 text-sm font-semibold">{label}</span>
            <button type="button" onClick={onUndo}
              className="min-h-[44px] rounded-xl px-4 text-sm font-bold text-[#7fe3ea] focus:outline-none focus-visible:ring-2 focus-visible:ring-white">
              {t('phone.action.undo')}
            </button>
          </div>
        )}
      </div>
    </Layer>
  )
}
