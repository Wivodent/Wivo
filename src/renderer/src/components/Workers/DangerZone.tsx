/**
 * Removing a person and deleting their account (Gary couldn't find either,
 * 2026-12-15): at the bottom of the person's page, a Danger zone with two
 * real buttons, each with what it does beside it; the same two in the ⋯ menu
 * of each row of the team list. Each asks first, in a dialog that names the
 * person and says what happens; Cancel has the focus, so Enter alone never
 * removes or deletes anyone. Deleting asks for the person's name, typed
 * exactly, before its button works.
 *
 * Only the presentation lives here. What happens (WorkersPage's
 * removeFromClinic and deleteWorkerAccount: the database's rules and its
 * audit entries) is unchanged.
 *
 * Each dialog is a stateless view (tested by clicking through its tree,
 * DangerZone.test.tsx) and a thin wrapper that holds the focus, Escape and
 * the typed name.
 */
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { AlertTriangle, MoreHorizontal, Trash2, UserMinus, Loader2 } from 'lucide-react'
import { t } from '@/lib/i18n'
import { Floating, Layer } from '../ui/Layer'

/** Why a person cannot be removed or deleted here, or null when they can. */
export type DangerBlock = 'self' | 'owner' | null

export function dangerBlock(viewerId: string | null | undefined, person: { id: string; role?: string | null }): DangerBlock {
  if (viewerId && person.id === viewerId) return 'self'
  if (person.role === 'owner') return 'owner'
  return null
}

export const dangerBlockReason = (b: Exclude<DangerBlock, null>): string =>
  b === 'self' ? t('team.blockedSelf') : t('team.blockedOwner')

/** The typed name is the person's name, exactly (letter case too); spaces around it do not count. */
export const deleteNameMatches = (typed: string, name: string): boolean => name.trim() !== '' && typed.trim() === name.trim()

// ─── The card on the person's page ─────────────────────────────────────────────

export function DangerZone({ blocked, removing, deleting, error, onRemove, onDelete }: {
  blocked: DangerBlock
  removing: boolean
  deleting: boolean
  error?: string | null
  onRemove: () => void
  onDelete: () => void
}) {
  const off = blocked !== null
  return (
    <section aria-labelledby="danger-zone-title" data-danger-zone
      className="rounded-card border-2 border-red-300 bg-bg-card p-5 space-y-4">
      <h3 id="danger-zone-title" className="flex items-center gap-2 text-sm font-bold text-red-700">
        <AlertTriangle size={15} aria-hidden="true" /> {t('team.dangerZone')}
      </h3>
      {blocked && (
        <p className="text-xs text-ink-muted" data-danger-blocked={blocked}>{dangerBlockReason(blocked)}</p>
      )}
      {error && (
        <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{error}</p>
      )}
      {/* One grid for both rows: the two buttons are as wide as the longer label, side by side with what they do. */}
      <div className="grid grid-cols-[max-content_minmax(12rem,1fr)] items-center gap-x-4">
      <DangerRow help={t('team.dangerRemoveHelp')} first>
        <button type="button" disabled={off || removing} onClick={onRemove} data-danger-remove
          className="inline-flex min-h-[36px] w-full whitespace-nowrap items-center justify-center gap-1.5 rounded-lg border-2 border-red-500 bg-transparent px-3 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent">
          {removing ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <UserMinus size={14} aria-hidden="true" />}
          {removing ? t('workers.removing') : t('workers.removeFromTeam')}
        </button>
      </DangerRow>
      <DangerRow help={t('team.dangerDeleteHelp')}>
        <button type="button" disabled={off || deleting} onClick={onDelete} data-danger-delete
          className="inline-flex min-h-[36px] w-full whitespace-nowrap items-center justify-center gap-1.5 rounded-lg border-2 border-red-600 bg-red-600 px-3 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-red-600">
          {deleting ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Trash2 size={14} aria-hidden="true" />}
          {deleting ? t('workers.deleting') : t('workers.deleteAccountPermanently')}
        </button>
      </DangerRow>
      </div>
    </section>
  )
}

function DangerRow({ help, first = false, children }: { help: string; first?: boolean; children: ReactNode }) {
  const cell = first ? 'pb-3' : 'border-t border-red-200/70 pt-3'
  return (
    <>
      <div className={cell}>{children}</div>
      <p className={`${cell} text-xs text-ink-soft`}>{help}</p>
    </>
  )
}

// ─── The two dialogs ──────────────────────────────────────────────────────────

function DialogFrame({ labelledBy, onCancel, children }: { labelledBy: string; onCancel: () => void; children: ReactNode }) {
  return (
    <Layer>
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/40 p-4" onClick={onCancel}>
        <div role="alertdialog" aria-modal="true" aria-labelledby={labelledBy}
          className="w-full max-w-md space-y-4 rounded-2xl bg-bg-card p-6 shadow-panel" onClick={e => e.stopPropagation()}>
          {children}
        </div>
      </div>
    </Layer>
  )
}

const CANCEL = 'btn-ghost text-sm'
const RED = 'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-red-600'

export function RemoveMemberDialogView({ name, busy, cancelRef, onCancel, onConfirm }: {
  name: string
  busy: boolean
  cancelRef?: RefObject<HTMLButtonElement>
  onCancel: () => void
  onConfirm: () => void
}) {
  return (
    <DialogFrame labelledBy="remove-member-title" onCancel={onCancel}>
      <div data-remove-dialog className="space-y-3">
        <h2 id="remove-member-title" className="flex items-start gap-2 text-lg font-bold text-ink">
          <UserMinus size={18} className="mt-1 flex-shrink-0 text-red-600" aria-hidden="true" />
          {t('team.removeTitle', { name })}
        </h2>
        <ul className="list-disc space-y-1 pl-5 text-sm text-ink">
          <li>{t('team.removeAccessEnds')}</li>
          <li>{t('team.removeJobsKeepName')}</li>
          <li>{t('team.removeCanAddBack')}</li>
        </ul>
      </div>
      <div className="flex justify-end gap-2">
        <button ref={cancelRef} type="button" onClick={onCancel} className={CANCEL} data-default-focus data-dialog-cancel>
          {t('workers.cancel')}
        </button>
        <button type="button" onClick={onConfirm} disabled={busy} className={RED} data-dialog-confirm>
          {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          {busy ? t('workers.removing') : t('team.removeConfirm', { name })}
        </button>
      </div>
    </DialogFrame>
  )
}

export function DeleteAccountDialogView({ name, typed, busy, cancelRef, onType, onCancel, onConfirm }: {
  name: string
  typed: string
  busy: boolean
  cancelRef?: RefObject<HTMLButtonElement>
  onType: (v: string) => void
  onCancel: () => void
  onConfirm: () => void
}) {
  const ok = deleteNameMatches(typed, name)
  return (
    <DialogFrame labelledBy="delete-account-title" onCancel={onCancel}>
      <div data-delete-dialog className="space-y-3">
        <h2 id="delete-account-title" className="flex items-start gap-2 text-lg font-bold text-ink">
          <Trash2 size={18} className="mt-1 flex-shrink-0 text-red-600" aria-hidden="true" />
          {t('team.deleteTitle', { name })}
        </h2>
        <p className="text-sm font-semibold text-red-700">{t('team.deleteCannotUndo')}</p>
        <p className="text-sm text-ink-soft">{t('team.deleteRefused')}</p>
        <label className="block space-y-1.5">
          <span className="block text-sm text-ink">{t('team.deleteTypeName', { name })}</span>
          <input value={typed} onChange={e => onType(e.target.value)} autoComplete="off" spellCheck={false}
            className="input text-sm" data-delete-name aria-invalid={typed !== '' && !ok} />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button ref={cancelRef} type="button" onClick={onCancel} className={CANCEL} data-default-focus data-dialog-cancel>
          {t('workers.cancel')}
        </button>
        <button type="button" onClick={() => { if (ok) onConfirm() }} disabled={!ok || busy} className={RED} data-dialog-confirm>
          {busy && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
          {busy ? t('workers.deleting') : t('team.deleteConfirm')}
        </button>
      </div>
    </DialogFrame>
  )
}

/** Cancel takes the focus as the dialog opens; Escape cancels. */
function useCancelFirst(onCancel: () => void, busy: boolean): RefObject<HTMLButtonElement> {
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => { cancel.current?.focus() }, [])
  useEffect(() => {
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape' && !busy) { e.preventDefault(); onCancel() } }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [onCancel, busy])
  return cancel
}

export function RemoveMemberDialog(props: { name: string; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const cancelRef = useCancelFirst(props.onCancel, props.busy)
  return <RemoveMemberDialogView {...props} cancelRef={cancelRef} />
}

export function DeleteAccountDialog(props: { name: string; busy: boolean; onCancel: () => void; onConfirm: () => void }) {
  const cancelRef = useCancelFirst(props.onCancel, props.busy)
  const [typed, setTyped] = useState('')
  return <DeleteAccountDialogView {...props} typed={typed} onType={setTyped} cancelRef={cancelRef} />
}

// ─── The ⋯ menu on a row of the team list ─────────────────────────────────────

export function MemberRowMenu({ name, blocked, canDelete, onOpen, onRemove, onDelete }: {
  name: string
  blocked: DangerBlock
  /** Delete account is offered to an owner only. */
  canDelete: boolean
  onOpen: () => void
  onRemove: () => void
  onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const pick = (go: () => void) => () => { setOpen(false); go() }
  const item = 'flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm disabled:cursor-not-allowed disabled:opacity-50'
  return (
    <>
      <button ref={button} type="button" onClick={() => setOpen(o => !o)} aria-haspopup="menu" aria-expanded={open}
        aria-label={t('team.rowMenu', { name })} title={t('team.rowMenu', { name })} data-member-menu
        className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-ink-muted hover:bg-bg-sidebar hover:text-ink">
        <MoreHorizontal size={16} aria-hidden="true" />
      </button>
      <Floating anchor={button} open={open} onClose={() => setOpen(false)} placement="bottom-end" offset={4} role="menu"
        label={t('team.rowMenu', { name })} data="member-menu-list" className="w-60 rounded-xl border border-ink-faint/20 bg-bg-card p-1.5 shadow-panel">
        <button type="button" role="menuitem" onClick={pick(onOpen)} className={`${item} text-ink hover:bg-bg-sidebar`}>
          {t('team.open')}
        </button>
        <button type="button" role="menuitem" disabled={blocked !== null} onClick={pick(onRemove)}
          className={`${item} text-red-600 hover:bg-red-50`} data-menu-remove>
          <UserMinus size={14} aria-hidden="true" /> {t('workers.removeFromTeam')}
        </button>
        {canDelete && (
          <button type="button" role="menuitem" disabled={blocked !== null} onClick={pick(onDelete)}
            className={`${item} text-red-700 font-semibold hover:bg-red-50`} data-menu-delete>
            <Trash2 size={14} aria-hidden="true" /> {t('workers.deleteAccountPermanently')}
          </button>
        )}
        {blocked && <p className="px-3 pb-1 pt-1.5 text-[11px] leading-snug text-ink-muted">{dangerBlockReason(blocked)}</p>}
      </Floating>
    </>
  )
}
