/**
 * The stage bar: the job's stages in order, and under each one who does it.
 * One component for the job view, the new-job form and the phone, so a job
 * looks and works the same everywhere.
 *
 * Under a stage: a "+ person" icon when nobody is on it, otherwise circles
 * with initials (two at most, then "+N"; the full name on hover). A click
 * opens a small popup: the people with tick boxes, saved as they are ticked,
 * "skip" for the stage, and for each person "assign to other stages too".
 * The popup has no Save button.
 *
 * It only draws and reports; what saving means is the caller's (the database
 * for a job, the form's state for a job not yet made).
 */
import { useEffect, useRef, useState } from 'react'
import { Check, Play, User, UserPlus } from 'lucide-react'
import { initials, stageFaces, visiblePeople, withPerson, type StagePerson } from '@/lib/stageAssign'
import { t } from '@/lib/i18n'
import { WivoIcon, type IconKey } from '@/components/icons/WivoIcon'
import { Floating, Layer } from '../ui/Layer'

export type StageBarState = 'done' | 'current' | 'upcoming' | 'skipped'

export interface StageBarItem {
  key: string
  /**
   * The step's row (job_stage.id). A flow job (sql/159) holds a step once per
   * item ("Printimine" three times): the bar tells them apart by this, never
   * by `key`, and its callbacks name it. Absent (the wizard's plan): `key`.
   */
  id?: string
  label: string
  hex: string
  state: StageBarState
  /** Someone has pressed "I started" on this stage. */
  started: boolean
  startedBy: string | null
  people: string[]
  /** May this stage be skipped (or taken back) from here? */
  canSkip: boolean
  /** The step's icon (Settings → Job stages, else by its name). */
  icon?: IconKey | null
  /** A milling or printing step: the machine that does it (the job's items say which). */
  machine?: string | null
}

export interface StageBarProps {
  items: StageBarItem[]
  everyone: StagePerson[]
  /** May this person change who is on the stages? */
  editable: boolean
  /** 'lg': thumb-sized circles, a bottom sheet instead of a popup, scrolls sideways. */
  size?: 'md' | 'lg'
  busy?: boolean
  /** `ref`: the item's `id`, else its `key` (stageRef). */
  onPeople: (ref: string, people: string[]) => void
  onSkip: (ref: string, skipped: boolean) => void
}

/** What names one item of the bar: its row when it has one (a step can repeat), else its step. */
export const stageRef = (s: Pick<StageBarItem, 'id' | 'key'>): string => s.id ?? s.key

export function StageBar({ items, everyone, editable, size = 'md', busy = false, onPeople, onSkip }: StageBarProps) {
  const [open, setOpen] = useState<string | null>(null)
  // The faces the popup opened from: it is drawn at the body's level, placed by them (ui/Layer).
  const [anchor, setAnchor] = useState<HTMLElement | null>(null)
  const lg = size === 'lg'
  const nameOf = (id: string) => everyone.find(p => p.id === id)?.name ?? t('workflow.someone')
  const named = (id: string) => everyone.find(p => p.id === id)?.named !== false
  const circle = lg ? 'h-11 w-11 text-sm' : 'h-7 w-7 text-[10px]'

  return (
    <div className={lg ? 'overflow-x-auto pb-1' : ''}>
      <ol className="flex items-start" style={lg ? { minWidth: `${items.length * 88}px` } : undefined}>
        {items.map((s, i) => {
          const reached = s.state === 'done' || s.state === 'current'
          const grey = s.state === 'skipped'
          const faces = stageFaces(s.people, everyone)
          const { shown, more } = visiblePeople(faces)
          const isOpen = open === stageRef(s)
          return (
            <li key={stageRef(s)} data-stage-ref={stageRef(s)} className={`relative flex min-w-0 flex-1 flex-col items-center ${grey ? 'opacity-50' : ''}`}>
              <div className="flex w-full items-center">
                <span className={`h-[2px] flex-1 ${i === 0 ? 'opacity-0' : ''}`}
                  style={{ backgroundColor: reached ? s.hex : '#E2E8EC' }} />
                <span
                  className={`flex flex-shrink-0 items-center justify-center rounded-full ${lg ? 'h-7 w-7' : 'h-5 w-5'}`}
                  style={{
                    backgroundColor: s.state === 'done' ? s.hex : '#FFFFFF',
                    border: `2px ${grey ? 'dashed' : 'solid'} ${reached ? s.hex : '#D3DBE1'}`,
                    boxShadow: s.state === 'current' ? `0 0 0 3px ${s.hex}33` : undefined,
                  }}
                  title={s.started ? t('workflow.startedMark') : undefined}
                >
                  {s.state === 'done' && <Check size={lg ? 14 : 11} className="text-white" strokeWidth={3} />}
                  {s.state === 'current' && s.started && <Play size={lg ? 11 : 8} style={{ color: s.hex }} fill={s.hex} aria-hidden="true" />}
                  {s.icon && s.state !== 'done' && !(s.state === 'current' && s.started) && (
                    <WivoIcon name={s.icon} size={lg ? 16 : 12} style={{ color: reached ? s.hex : '#94A3B8' }} />
                  )}
                </span>
                <span className={`h-[2px] flex-1 ${i === items.length - 1 ? 'opacity-0' : ''}`}
                  style={{ backgroundColor: reached && s.state === 'done' ? s.hex : '#E2E8EC' }} />
              </div>

              <span className={`mt-1.5 w-full truncate px-0.5 text-center leading-tight ${lg ? 'text-xs' : 'text-[10px]'} ${
                reached ? 'font-semibold text-ink' : 'text-ink-faint'} ${grey ? 'line-through' : ''}`} title={s.label}>
                {s.label}
              </span>
              {s.machine && (
                <span className={`w-full truncate px-0.5 text-center leading-tight text-ink-muted ${lg ? 'text-xs' : 'text-[10px]'}`} title={s.machine}>
                  {s.machine}
                </span>
              )}

              <div className="mt-1.5 flex min-h-[28px] items-center justify-center">
                {faces.length === 0 ? (
                  editable ? (
                    <button type="button" onClick={e => { setAnchor(e.currentTarget); setOpen(isOpen ? null : stageRef(s)) }}
                      aria-label={t('workflow.addPerson')} title={t('workflow.addPerson')}
                      className={`${circle} flex items-center justify-center rounded-full border border-dashed border-ink-faint/60 text-ink-muted hover:border-accent hover:text-accent`}>
                      <UserPlus size={lg ? 18 : 13} aria-hidden="true" />
                    </button>
                  ) : <span className="text-[11px] text-ink-faint">—</span>
                ) : (
                  <button type="button" disabled={!editable} onClick={e => { setAnchor(e.currentTarget); setOpen(isOpen ? null : stageRef(s)) }}
                    aria-label={faces.map(nameOf).join(', ')}
                    className="flex items-center -space-x-1.5 disabled:cursor-default">
                    {shown.map(id => (
                      <span key={id} title={nameOf(id)}
                        className={`${circle} flex items-center justify-center rounded-full bg-bg-sidebar font-semibold text-ink ring-2 ring-bg-card`}
                        style={s.started && s.startedBy === id ? { boxShadow: `0 0 0 2px ${s.hex}` } : undefined}>
                        {named(id) ? initials(nameOf(id)) : <User size={lg ? 18 : 13} aria-hidden="true" />}
                      </span>
                    ))}
                    {more > 0 && (
                      <span title={faces.slice(2).map(nameOf).join(', ')}
                        className={`${circle} flex items-center justify-center rounded-full bg-bg-sidebar font-semibold text-ink-muted ring-2 ring-bg-card`}>
                        +{more}
                      </span>
                    )}
                  </button>
                )}
              </div>

              {isOpen && editable && (
                <StagePopup
                  stage={s}
                  items={items}
                  everyone={everyone}
                  sheet={lg}
                  anchor={anchor}
                  busy={busy}
                  onClose={() => setOpen(null)}
                  onPeople={onPeople}
                  onSkip={onSkip}
                />
              )}
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function StagePopup({ stage, items, everyone, sheet, anchor, busy, onClose, onPeople, onSkip }: {
  stage: StageBarItem
  items: StageBarItem[]
  everyone: StagePerson[]
  sheet: boolean
  anchor: HTMLElement | null
  busy: boolean
  onClose: () => void
  onPeople: StageBarProps['onPeople']
  onSkip: StageBarProps['onSkip']
}) {
  const ref = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState<string | null>(null)
  // The phone's bottom sheet closes itself; the desktop's popup closes through Floating.
  useEffect(() => {
    if (!sheet) return
    const down = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    // A tick on the button that opened it must not close it at once: listen on the next turn.
    const id = window.setTimeout(() => {
      document.addEventListener('mousedown', down)
      document.addEventListener('touchstart', down)
    }, 0)
    document.addEventListener('keydown', key)
    return () => {
      window.clearTimeout(id)
      document.removeEventListener('mousedown', down)
      document.removeEventListener('touchstart', down)
      document.removeEventListener('keydown', key)
    }
  }, [onClose, sheet])

  // Stages a person can still be put on: not done, not skipped.
  const others = items.filter(x => stageRef(x) !== stageRef(stage) && x.state !== 'done' && x.state !== 'skipped')
  const box = sheet ? 'h-6 w-6' : 'h-4 w-4'

  const content = (
    <>
      <p className="px-1 pb-1 text-xs font-semibold text-ink-muted">{stage.label}</p>
      <ul className="space-y-0.5">
        {everyone.map(p => {
          const on = stage.people.includes(p.id)
          return (
            <li key={p.id}>
              <div className={`flex items-center gap-2 rounded-lg px-1 ${sheet ? 'min-h-[44px]' : 'min-h-[30px]'}`}>
                <label className="flex min-w-0 flex-1 items-center gap-2 text-sm text-ink">
                  <input type="checkbox" className={box} checked={on} disabled={busy}
                    onChange={e => onPeople(stageRef(stage), withPerson(stageFaces(stage.people, everyone), p.id, e.target.checked))} />
                  <span className="truncate">{p.name}</span>
                </label>
                {on && others.length > 0 && (
                  <button type="button" className="shrink-0 text-[11px] text-accent hover:underline"
                    onClick={() => setMore(more === p.id ? null : p.id)}>
                    {t('workflow.assignToOther')}
                  </button>
                )}
              </div>
              {more === p.id && on && (
                <div className="mb-1 ml-6 space-y-0.5 rounded-lg bg-bg-sidebar p-2">
                  {others.map(o => (
                    <label key={stageRef(o)} className={`flex items-center gap-2 text-sm text-ink ${sheet ? 'min-h-[40px]' : 'min-h-[26px]'}`}>
                      <input type="checkbox" className={box} disabled={busy} checked={o.people.includes(p.id)}
                        onChange={e => onPeople(stageRef(o), withPerson(stageFaces(o.people, everyone), p.id, e.target.checked))} />
                      {o.label}
                    </label>
                  ))}
                </div>
              )}
            </li>
          )
        })}
      </ul>
      {stage.canSkip && (
        <button type="button" disabled={busy} onClick={() => onSkip(stageRef(stage), stage.state !== 'skipped')}
          className={`mt-2 w-full rounded-lg border border-ink-faint/30 text-sm text-ink hover:bg-bg-sidebar ${sheet ? 'py-3' : 'py-1.5'}`}>
          {stage.state === 'skipped' ? t('workflow.unskip') : t('workflow.skip')}
        </button>
      )}
    </>
  )
  if (sheet) {
    return (
      <Layer>
        <div ref={ref} role="dialog" aria-label={stage.label}
          className="fixed inset-x-0 bottom-0 z-modal max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-ink-faint/20 bg-bg-card p-4 shadow-2xl">
          {content}
        </div>
      </Layer>
    )
  }
  return (
    <Floating anchor={anchor} open onClose={onClose} placement="bottom" offset={4} role="dialog" label={stage.label} data="stage-popup"
      className="max-h-80 w-64 overflow-y-auto rounded-xl border border-ink-faint/20 bg-bg-card p-2 shadow-xl">
      {content}
    </Floating>
  )
}
