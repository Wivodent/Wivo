import { useState, useEffect, useRef } from 'react'
import { Plus, Trash2, ChevronDown, ChevronUp, Euro, Zap, Pencil, X as XIcon } from 'lucide-react'
import { fmtDate, toDate } from '../../lib/dates'
import type { Revision } from '../../types/job'
import { revisionReasonDisplay } from '../../types/job'
import { RevisionEditFullscreen } from './RevisionEditFullscreen'
import { debugLog } from '../Workers/DebugConsole'
import { useSettings } from '../../stores/useSettings'
import { usePipeline } from '../../context/PipelineContext'
import { t } from '@/lib/i18n'

interface RevisionBlockProps {
  value: Revision[]
  onChange: (revisions: Revision[]) => void
  disabled?: boolean
  autoExpandId?: string   // expand + scroll to this revision on mount
  autoEditId?: string | null  // auto-open this revision in edit mode
  onAutoEditDone?: () => void
  jobAssignedTo?: string | null
  jobDesignedBy?: string | null
  jobMasina?: string | null
  /** The job: its steps are what a remake starts again from. */
  jobId?: string | null
  /** May see prices: who pays for a remake and its client price. */
  money?: boolean
  /** The job being remade, for the editor's header (2.5.0). */
  job?: React.ComponentProps<typeof RevisionEditFullscreen>['job']
}

export function RevisionBlock({ value, onChange, disabled, autoExpandId, autoEditId, onAutoEditDone, jobAssignedTo, jobDesignedBy, jobMasina, jobId = null, money = false, job = null }: RevisionBlockProps) {
  const { stageMap } = usePipeline()
  const { settings } = useSettings()
  const [adding, setAdding] = useState(false)
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set())
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const [editingId, setEditingId] = useState<string | null>(null)
  const targetRef = useRef<HTMLDivElement | null>(null)

  // Auto-edit a specific revision (triggered from "Muuda muudatust" button)
  // __new__ = open the "add new revision" form directly
  useEffect(() => {
    if (!autoEditId) return
    if (autoEditId === '__new__') {
      setAdding(true)
    } else {
      const rev = value.find(r => r.id === autoEditId)
      if (rev) startEdit(rev)
    }
    onAutoEditDone?.()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoEditId])

  // Auto-expand and scroll to a specific revision (e.g. opened from calendar)
  useEffect(() => {
    if (!autoExpandId) return
    setExpandedIds(prev => new Set([...prev, autoExpandId]))
    const timer = setTimeout(() => {
      targetRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    }, 120)
    return () => clearTimeout(timer)
  }, [autoExpandId])

  function startEdit(rev: Revision) {
    setEditingId(rev.id)
    // Make sure it's expanded
    setExpandedIds(prev => new Set([...prev, rev.id]))
  }

  function cancelEdit() {
    setEditingId(null)
  }

  function deleteRevision(id: string) {
    onChange(value.filter(r => r.id !== id))
  }

  function toggleExpand(id: string) {
    // Don't collapse while editing
    if (editingId === id) return
    setExpandedIds(prev => {
      const next = new Set(prev)
      next.has(id) ? next.delete(id) : next.add(id)
      return next
    })
  }

  // Show newest first
  const sorted = [...value].sort((a, b) => b.ts.localeCompare(a.ts))

  return (
    <div className="rounded-xl overflow-hidden border border-slate-700/40">
      {/* ── Dark header ── */}
      <div className="flex items-center justify-between px-4 py-3 bg-slate-800">
        <span className="text-sm font-semibold text-slate-100 flex items-center gap-2">
          {t('jobDetail.revisions')}
          {value.length > 0 && (
            <span className="bg-slate-600 text-slate-200 rounded-full px-2 py-0.5 text-xs font-bold">
              {value.length}
            </span>
          )}
        </span>
        {!disabled && (
          <button
            type="button"
            onClick={() => setAdding(a => !a)}
            className="flex items-center gap-1 text-xs text-slate-300 hover:text-white font-semibold transition-colors"
          >
            <Plus size={13} />
            {t('jobDetail.addRevision')}
          </button>
        )}
      </div>

      {/* ── Add: the revision editor (three steps) ── */}
      {adding && (
        <RevisionEditFullscreen
          revision={{ id: crypto.randomUUID(), ts: new Date().toISOString(), note: '', status: 'disain' }}
          job={job}
          number={value.length + 1}
          jobAssignedTo={jobAssignedTo}
          jobDesignedBy={jobDesignedBy}
          jobMasina={jobMasina}
          jobId={jobId}
          money={money}
          isNew
          onSave={rev => {
            if (!rev.note.trim()) return
            onChange([...value, rev])
            setAdding(false)
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {/* ── Empty state ── */}
      {value.length === 0 && !adding && (
        <div className="px-4 py-4 text-xs text-slate-500 italic bg-slate-800/40">
          {t('jobDetail.noRevisionsAdded')}
        </div>
      )}

      {/* ── Revision list ── */}
      {sorted.map((rev, idx) => {
        const expanded = expandedIds.has(rev.id)
        const isEditing = editingId === rev.id
        const toothCount = rev.hambad ? rev.hambad.split(',').filter(tooth => tooth.trim()).length : 0

        return (
          <div
            key={rev.id}
            ref={rev.id === autoExpandId ? targetRef : null}
            className={`${idx > 0 ? 'border-t border-slate-700/50' : ''}`}
          >
            {/* ── Collapsed summary row ── */}
            <div
              className="flex items-start gap-2 px-4 py-3 bg-slate-800 hover:bg-slate-900 cursor-pointer transition-colors"
              onClick={() => toggleExpand(rev.id)}
            >
              <div className="flex-1 min-w-0">
                {/* Top: timestamp + badges */}
                <div className="flex items-center gap-1.5 mb-1 flex-wrap">
                  <span className="text-[10px] text-slate-300 font-mono tabular-nums">
                    #{sorted.length - idx} · {fmtDate(rev.ts, 'dd.MM.yy HH:mm')}
                  </span>
                  {rev.taspidev === false && (
                    <span className="text-[10px] bg-red-500/30 text-red-200 px-1.5 py-0.5 rounded font-bold">
                      {t('jobDetail.notPaid2')}
                    </span>
                  )}
                  {rev.kiirtoo && (
                    <span className="text-[10px] bg-orange-500/30 text-orange-200 px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                      <Zap size={8} /> {settings.kiirtooKordaja}×
                    </span>
                  )}
                  {rev.price != null && (
                    <span className="text-[10px] bg-accent/20 text-accent px-1.5 py-0.5 rounded font-bold">
                      {rev.price.toFixed(2)} €
                    </span>
                  )}
                  {rev.varv && (
                    <span className="text-[10px] bg-slate-500 text-white px-1.5 py-0.5 rounded font-medium">
                      {rev.varv}
                    </span>
                  )}
                  {toothCount > 0 && (
                    <span className="text-[10px] bg-slate-500 text-white px-1.5 py-0.5 rounded font-medium">
                      {toothCount}
                    </span>
                  )}
                  {rev.print_id && (
                    <span className="text-[10px] bg-slate-500 text-white px-1.5 py-0.5 rounded font-mono">
                      #{rev.print_id}
                    </span>
                  )}
                  {rev.materjal && (
                    <span className="text-[10px] bg-slate-500 text-white px-1.5 py-0.5 rounded font-medium">
                      {rev.materjal}
                    </span>
                  )}
                  {revisionReasonDisplay(rev) && (
                    <span className="text-[10px] bg-pink-500/30 text-pink-200 px-1.5 py-0.5 rounded font-medium">
                      {revisionReasonDisplay(rev)}
                    </span>
                  )}
                  {(rev.redo_steps?.length ?? 0) > 0 && (
                    <span className="text-[10px] bg-slate-600 text-slate-100 px-1.5 py-0.5 rounded font-medium"
                      title={t('jobDetail.revisionRedoSteps')}>
                      {rev.redo_steps!.map(k => stageMap[k]?.label ?? k).join(' → ')}
                    </span>
                  )}
                  {rev.purunenud_hambad && (
                    <span className="text-[10px] bg-red-500/30 text-red-200 px-1.5 py-0.5 rounded font-medium">
                      {t('jobDetail.broken')} {rev.purunenud_hambad}
                    </span>
                  )}
                  {toDate(rev.deadline) && (
                    <span className="text-[10px] text-slate-300 font-mono">
                      → {fmtDate(rev.deadline, 'dd.MM.yy')}
                    </span>
                  )}
                </div>
                {/* Note */}
                <p className={`text-sm text-slate-100 leading-snug ${expanded ? '' : 'line-clamp-1'}`}>
                  {rev.note}
                </p>
              </div>

              <div className="flex items-center gap-0.5 flex-shrink-0 mt-0.5">
                {expanded
                  ? <ChevronUp size={13} className="text-slate-400" />
                  : <ChevronDown size={13} className="text-slate-400" />
                }
                {!disabled && !isEditing && (
                  <>
                    <button
                      type="button"
                      title={t('jobDetail.edit2')}
                      onClick={e => { e.stopPropagation(); startEdit(rev) }}
                      className="p-1 text-slate-600 hover:text-accent transition-colors ml-0.5"
                    >
                      <Pencil size={12} />
                    </button>
                    {deleteConfirmId === rev.id ? (
                      <div
                        className="flex items-center gap-1 ml-0.5"
                        onClick={e => e.stopPropagation()}
                      >
                        <span className="text-[10px] text-red-400 font-medium whitespace-nowrap">{t('jobDetail.delete3')}</span>
                        <button
                          type="button"
                          onClick={() => { deleteRevision(rev.id); setDeleteConfirmId(null) }}
                          className="text-[10px] bg-red-500 text-white px-1.5 py-0.5 rounded font-semibold hover:bg-red-600 transition-colors"
                        >
                          {t('jobDetail.yes')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteConfirmId(null)}
                          className="text-[10px] text-slate-400 hover:text-white px-1.5 py-0.5 rounded transition-colors"
                        >
                          {t('jobDetail.no')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={e => { e.stopPropagation(); setDeleteConfirmId(rev.id) }}
                        className="p-1 text-slate-600 hover:text-red-400 transition-colors ml-0.5"
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </>
                )}
                {isEditing && (
                  <button
                    type="button"
                    onClick={e => { e.stopPropagation(); cancelEdit() }}
                    className="p-1 text-slate-400 hover:text-white transition-colors ml-0.5"
                    title={t('jobDetail.cancelEditing')}
                  >
                    <XIcon size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* ── Edit: the same editor, filled ── */}
            {isEditing && (
              <RevisionEditFullscreen
                revision={rev}
                job={job}
                number={value.findIndex(r => r.id === rev.id) + 1}
                jobAssignedTo={jobAssignedTo}
                jobDesignedBy={jobDesignedBy}
                jobMasina={jobMasina}
                jobId={jobId}
                money={money}
                onSave={updated => {
                  try {
                    debugLog('info', 'Revision save', { id: rev.id, mudel: updated.mudel, keys: Object.keys(updated) })
                    onChange(value.map(r => r.id === rev.id ? updated : r))
                    setEditingId(null)
                  } catch (err) {
                    debugLog('error', 'Revision save CRASHED', (err as Error)?.message ?? err)
                  }
                }}
                onCancel={cancelEdit}
              />
            )}

            {/* ── Expanded: read-only view ── */}
            {expanded && !isEditing && (
                <div className="px-4 pb-4 pt-3 space-y-3 bg-slate-900 border-t border-slate-700/40">
                  {rev.note.length > 60 && (
                    <p className="text-sm text-slate-200 leading-relaxed">{rev.note}</p>
                  )}
                  {rev.price != null && (
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <Euro size={11} />
                      <span>{t('jobDetail.price')}</span>
                      <span className="font-bold text-accent">{rev.price.toFixed(2)} €</span>
                    </div>
                  )}
                  {rev.print_id && (
                    <div className="text-xs text-slate-400">
                      {t('common.printId')}: <span className="font-mono font-semibold text-slate-200">{rev.print_id}</span>
                    </div>
                  )}
                  {rev.varv && (
                    <div className="text-xs text-slate-400">
                      {t('jobDetail.newShade')} <span className="font-semibold text-slate-200">{rev.varv}</span>
                    </div>
                  )}
                  {toDate(rev.deadline) && (
                    <div className="text-xs text-slate-400">
                      {t('jobDetail.newDueDate')}{' '}
                      <span className="font-semibold text-slate-200">
                        {fmtDate(rev.deadline, 'dd.MM.yy HH:mm')}
                      </span>
                    </div>
                  )}
                  {!disabled && (
                    <button
                      type="button"
                      onClick={() => startEdit(rev)}
                      className="flex items-center gap-1.5 text-xs text-slate-500 hover:text-accent transition-colors mt-1"
                    >
                      <Pencil size={11} /> {t('jobDetail.edit2')}
                    </button>
                  )}
                </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
