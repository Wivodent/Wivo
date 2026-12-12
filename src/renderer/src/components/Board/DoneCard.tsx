/**
 * The Done column's cards in the person's chosen view (doneCardView.ts): Full
 * is the board's own cards (JobCard, MergedValmisCard), Compact one line,
 * Custom the ticked fields in their fixed order. The chooser sits in the
 * column's header, with a live preview of one card while ticking.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { format } from 'date-fns'
import { LayoutList, Search, X } from 'lucide-react'
import type { Job } from '../../types/job'
import { jobWorkItems } from '../../types/job'
import { toDate } from '../../lib/dates'
import { groupedChips } from '../../lib/jobFlow'
import { personName } from '../../lib/personName'
import { useAuth } from '../../context/AuthContext'
import { useCustomers } from '../../hooks/useCustomers'
import { useClinicProfiles } from '../../hooks/useClinicProfiles'
import { usePermissions } from '../../hooks/usePermissions'
import { useWorkTypes } from '../../stores/useSettings'
import { t, dateLocale } from '@/lib/i18n'
import type { MessageKey } from '@shared/i18n'
import {
  DONE_FIELDS, DONE_VIEWS, compactLine, customLines, doneMatches, toggleField, useDoneCardChoice,
  type DoneCardChoice, type DoneField, type DoneValues, type DoneView,
} from './doneCardView'

const VIEW_LABEL: Record<DoneView, MessageKey> = { full: 'doneCards.full', compact: 'doneCards.compact', custom: 'doneCards.custom' }
const FIELD_LABEL: Record<DoneField, MessageKey> = {
  patient: 'doneCards.fieldPatient', client: 'doneCards.fieldClient', work: 'doneCards.fieldWork', teeth: 'doneCards.fieldTeeth',
  jobCode: 'doneCards.fieldJobCode', finished: 'doneCards.fieldFinished', doer: 'doneCards.fieldDoer', material: 'doneCards.fieldMaterial',
  shade: 'doneCards.fieldShade', price: 'doneCards.fieldPrice',
}

/** This person's choice for the Done column (Full until they choose). */
export function useDoneChoice(): [DoneCardChoice, (c: DoneCardChoice) => void] {
  const { user } = useAuth()
  return useDoneCardChoice(user?.id)
}

/** One job's values for a done card: names looked up once for the whole column. */
function useDoneValues(): { valuesOf: (job: Job) => DoneValues; money: boolean } {
  const { data: customers = [] } = useCustomers()
  const { data: profiles = [] } = useClinicProfiles()
  const money = usePermissions().can('payments.read')
  return useMemo(() => {
    const client = new Map(customers.map(c => [c.id, c.name]))
    const people = new Map(profiles.map(p => [p.id, personName(p)]))
    const day = (v: string | null | undefined) => { const d = toDate(v); return d ? format(d, t('doneCards.dateFormat'), { locale: dateLocale }) : '' }
    const valuesOf = (job: Job): DoneValues => {
      const items = jobWorkItems(job).filter(i => i.too?.trim())
      const work = groupedChips(items, t('board.bridge')).map(c => `${c.label}${c.n > 1 ? ` ×${c.n}` : ''}`).join(', ') || (job.too ?? '')
      return {
        patient: job.patsient ?? '',
        client: job.customer_id ? client.get(job.customer_id) ?? '' : '',
        work,
        teeth: (job.hambad ?? '').split(',').map(s => s.trim()).filter(Boolean).join(', '),
        jobCode: job.job_code ?? '',
        finished: day(job.valmis_kuupaev),
        doer: job.assigned_to ? people.get(job.assigned_to) ?? '' : '',
        material: job.materjal ?? '',
        shade: job.varv ?? '',
        price: money && job.hind != null ? `${job.hind} €` : '',
      }
    }
    return { valuesOf, money }
  }, [customers, profiles, money])
}

/** A compact or custom card. A click opens the job, as the full card does. */
export function DoneCard({ job, values, choice, onClick }: { job: Job; values: DoneValues; choice: DoneCardChoice; onClick?: () => void }) {
  const wt = useWorkTypes()
  const strip = <span aria-hidden="true" className="absolute left-0 top-0 bottom-0 w-[4px]" style={{ backgroundColor: wt.hex(job.too) }} />
  const cls = 'card relative cursor-pointer select-none overflow-hidden hover:shadow-card-hover transition-shadow duration-150'
  if (choice.view === 'compact') {
    const line = compactLine(values)
    return (
      <div className={`${cls} px-3 py-1.5 pl-[14px]`} onClick={onClick} data-done-card="compact">
        {strip}
        <p className="truncate text-sm text-ink" title={line.main}>{line.main}</p>
        {line.small && <p className="truncate font-mono text-[10px] text-ink-muted">{line.small}</p>}
      </div>
    )
  }
  const lines = customLines(values, choice.fields)
  return (
    <div className={`${cls} px-3 py-2 pl-[14px]`} onClick={onClick} data-done-card="custom">
      {strip}
      {lines.length === 0
        ? <p className="text-xs text-ink-muted">{values.patient || '—'}</p>
        : lines.map(({ field, text }, i) => (
          <p key={field} title={`${t(FIELD_LABEL[field])}: ${text}`} data-done-field={field}
            className={`truncate ${i === 0 ? 'text-sm font-semibold text-ink' : 'text-xs text-ink-soft'}`}>{text}</p>
        ))}
    </div>
  )
}

/**
 * The column's cards in Compact or Custom (Full stays the board's own cards).
 * Compact is one card per row; Custom two, as the full cards are.
 */
export function DoneCardList({ jobs, choice, onJobClick, draggable, onDragStart, onDragEnd }: {
  jobs: readonly Job[]
  choice: DoneCardChoice
  onJobClick: (job: Job) => void
  draggable: (job: Job) => boolean
  onDragStart: (e: React.DragEvent, job: Job) => void
  onDragEnd: () => void
}) {
  const { valuesOf } = useDoneValues()
  return (
    <div className={choice.view === 'compact' ? 'flex flex-col gap-1.5' : 'grid grid-cols-2 gap-2 content-start'} data-done-list={choice.view}>
      {jobs.map(job => (
        <div key={job.id} draggable={draggable(job)} onDragStart={e => onDragStart(e, job)} onDragEnd={onDragEnd}>
          <DoneCard job={job} values={valuesOf(job)} choice={choice} onClick={() => onJobClick(job)} />
        </div>
      ))}
    </div>
  )
}

/** The chooser in the Done column's header: Full, Compact, Custom (with the fields and a live preview). */
export function DoneViewChooser({ sample }: { sample: Job | null }) {
  const [choice, setChoice] = useDoneChoice()
  const [open, setOpen] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const { valuesOf, money } = useDoneValues()
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false) }
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false) }
    document.addEventListener('mousedown', away)
    document.addEventListener('keydown', esc)
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc) }
  }, [open])
  // Price is offered only to someone who may see prices.
  const offered = DONE_FIELDS.filter(f => f !== 'price' || money)
  let preview: ReactNode = <p className="text-xs text-ink-muted">{t('doneCards.noPreview')}</p>
  if (sample) {
    preview = choice.view === 'full'
      ? <p className="text-xs text-ink-muted">{t('doneCards.fullPreview')}</p>
      : <DoneCard job={sample} values={valuesOf(sample)} choice={choice} />
  }
  return (
    <div className="relative" ref={box}>
      <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} aria-haspopup="dialog"
        title={t('doneCards.view')} aria-label={t('doneCards.view')} data-done-view-button
        className={`p-0.5 rounded transition-colors ${choice.view !== 'full' ? 'text-accent' : 'text-ink-faint hover:text-ink'} hover:bg-bg-sidebar`}>
        <LayoutList size={14} aria-hidden="true" />
      </button>
      {open && (
        <div role="dialog" aria-label={t('doneCards.view')} data-done-view-menu
          className="absolute right-0 top-full z-30 mt-1 w-72 space-y-2 rounded-xl border border-ink-faint/20 bg-bg-card p-3 shadow-panel">
          <p className="text-xs font-semibold text-ink">{t('doneCards.view')}</p>
          <div className="flex gap-1" role="radiogroup" aria-label={t('doneCards.view')}>
            {DONE_VIEWS.map(v => (
              <button key={v} type="button" role="radio" aria-checked={choice.view === v} onClick={() => setChoice({ ...choice, view: v })} data-done-view={v}
                className={`flex-1 rounded-lg border px-2 py-1 text-xs font-semibold ${choice.view === v ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`}>
                {t(VIEW_LABEL[v])}
              </button>
            ))}
          </div>
          {choice.view === 'compact' && <p className="text-[11px] text-ink-muted">{t('doneCards.compactHelp')}</p>}
          {choice.view === 'custom' && (
            <fieldset className="grid grid-cols-2 gap-x-2 gap-y-1" data-done-fields>
              <legend className="mb-1 text-[11px] text-ink-muted">{t('doneCards.customHelp')}</legend>
              {offered.map(f => (
                <label key={f} className="flex items-center gap-1.5 text-xs text-ink-soft">
                  <input type="checkbox" checked={choice.fields.includes(f)} data-done-field-choice={f}
                    onChange={e => setChoice({ ...choice, fields: toggleField(choice.fields, f, e.target.checked) })} />
                  {t(FIELD_LABEL[f])}
                </label>
              ))}
            </fieldset>
          )}
          <div className="border-t border-ink-faint/15 pt-2" data-done-preview>
            <p className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{t('doneCards.preview')}</p>
            {preview}
          </div>
        </div>
      )}
    </div>
  )
}

/** The done jobs the column's search leaves (all of them when it is empty); client names looked up once. */
export function useDoneSearch<T extends { job: Job }>(entries: readonly T[], query: string): T[] {
  const { data: customers = [] } = useCustomers()
  return useMemo(() => {
    if (!query.trim()) return [...entries]
    const client = new Map(customers.map(c => [c.id, c.name]))
    return entries.filter(e => doneMatches(e.job, query, e.job.customer_id ? client.get(e.job.customer_id) ?? '' : ''))
  }, [entries, query, customers])
}

/** The search field in the Done column's header: patient, client, job number or work type. */
export function DoneSearchField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="relative" data-done-search>
      <Search size={12} aria-hidden="true" className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-ink-faint" />
      <input type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={t('doneCards.searchPlaceholder')}
        aria-label={t('doneCards.search')} className="input w-full py-1 pl-6 pr-6 text-xs" />
      {value && (
        <button type="button" onClick={() => onChange('')} aria-label={t('doneCards.searchClear')} title={t('doneCards.searchClear')}
          className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-faint hover:text-ink">
          <X size={12} aria-hidden="true" />
        </button>
      )}
    </div>
  )
}
