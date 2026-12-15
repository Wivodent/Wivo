/**
 * A message box with @mentions (docs/WORK-STEPS-PLAN.md §14): typing "@"
 * lists the team; arrows move, Enter or Tab chooses, Escape closes. The
 * people chosen are kept with their ids (`onMentions`); a name deleted from
 * the text is no longer mentioned (lib/mentions mentionedIds). An "@" button
 * starts a mention for a mouse or a finger.
 *
 * Only people who can open the job are offered (`people`). Someone in the team
 * who cannot (`blocked`), typed or named, is said apart: "X can't see this
 * job", with "Give access" for whoever may grant it (sql/161). They are told
 * of the mention only once they have access.
 */
import { useId, useRef, useState } from 'react'
import { mentionMatches, mentionQuery, insertMention, mentionedIds, type MentionPerson } from '@/lib/mentions'
import { t } from '@/lib/i18n'
import { describeError } from '../Patients/errors'
import { Floating } from '../ui/Layer'

export function MentionInput({
  value, onChange, people, mentions, onMentions, placeholder, ariaLabel, rows = 2, onSubmit, className = '',
  blocked = [], canGrant = false, onGrant,
}: {
  value: string
  onChange: (v: string) => void
  /** The team: who can be mentioned. */
  people: readonly MentionPerson[]
  /** The people mentioned so far. */
  mentions: readonly MentionPerson[]
  onMentions: (m: MentionPerson[]) => void
  placeholder?: string
  ariaLabel: string
  rows?: number
  /** Ctrl+Enter / ⌘+Enter. */
  onSubmit?: () => void
  className?: string
  /** In the team, but cannot open the job: never offered, said apart when typed. */
  blocked?: readonly MentionPerson[]
  /** May this person give access to the job? */
  canGrant?: boolean
  onGrant?: (p: MentionPerson) => Promise<void>
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const field = useRef<HTMLDivElement>(null)
  const listId = useId()
  const [at, setAt] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const matches = at ? mentionMatches(people, at.query) : []
  const open = !!at && matches.length > 0
  // Who cannot see the job, named in the text or being typed now (two letters at least).
  const cannot = blocked.filter(p => mentionedIds(value, [p]).length > 0
    || (!!at && at.query.trim().length >= 2 && mentionMatches([p], at.query).length > 0))
  const [granting, setGranting] = useState<string | null>(null)
  const [grantError, setGrantError] = useState<string | null>(null)
  const give = async (p: MentionPerson) => {
    if (!onGrant) return
    setGranting(p.id)
    setGrantError(null)
    try { await onGrant(p) } catch (e) { setGrantError(describeError(e)) } finally { setGranting(null) }
  }

  const update = (text: string, caret: number) => {
    onChange(text)
    setAt(mentionQuery(text, caret))
    setActive(0)
    // A name taken out of the text is no longer a mention.
    const still = mentionedIds(text, mentions)
    if (still.length !== mentions.length) onMentions(mentions.filter(m => still.includes(m.id)))
  }

  const choose = (p: MentionPerson) => {
    const el = ref.current
    if (!el || !at) return
    const r = insertMention(value, at.start, el.selectionStart ?? value.length, p.name)
    onChange(r.text)
    onMentions([...mentions.filter(m => m.id !== p.id), p])
    setAt(null)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(r.caret, r.caret) })
  }

  const startMention = () => {
    const el = ref.current
    if (!el) return
    const caret = el.selectionStart ?? value.length
    const pad = caret > 0 && !/\s/.test(value[caret - 1]) ? ' @' : '@'
    const text = value.slice(0, caret) + pad + value.slice(caret)
    const pos = caret + pad.length
    onChange(text)
    setAt({ start: pos - 1, query: '' })
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(pos, pos) })
  }

  return (
    <div className={`relative ${className}`}>
      <div ref={field} className="flex items-start gap-1.5">
        <textarea ref={ref} value={value} rows={rows} placeholder={placeholder} aria-label={ariaLabel}
          role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={listId}
          aria-activedescendant={open ? `${listId}-${active}` : undefined}
          className="input w-full resize-y"
          onChange={e => update(e.target.value, e.target.selectionStart ?? e.target.value.length)}
          onClick={e => setAt(mentionQuery(value, e.currentTarget.selectionStart ?? value.length))}
          onKeyDown={e => {
            if (open) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => (a + 1) % matches.length); return }
              if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => (a - 1 + matches.length) % matches.length); return }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(matches[active]); return }
              if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setAt(null); return }
            }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && onSubmit) { e.preventDefault(); onSubmit() }
          }} />
        <button type="button" onClick={startMention} aria-label={t('chat.mentionSomeone')} title={t('chat.mentionSomeone')}
          className="min-h-[40px] min-w-[40px] rounded-lg border border-ink-faint/40 bg-bg-card text-base font-bold text-ink-soft hover:text-ink hover:border-accent focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
          @
        </button>
      </div>
      {cannot.length > 0 && (
        <ul className="mt-1.5 flex flex-col gap-1" aria-live="polite">
          {cannot.map(p => (
            <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/60 bg-amber-400/10 px-2.5 py-1.5 text-sm text-ink">
              <span>{t('chat.cannotSee', { name: p.name })}</span>
              {canGrant && onGrant ? (
                <button type="button" disabled={granting === p.id} onClick={() => void give(p)}
                  className="ml-auto min-h-[32px] rounded-lg border border-ink-faint/40 bg-bg-card px-2.5 text-xs font-semibold text-ink hover:border-accent disabled:opacity-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent">
                  {t('chat.giveAccess')}
                </button>
              ) : (
                <span className="ml-auto text-xs text-ink-muted">{t('chat.askForAccess')}</span>
              )}
            </li>
          ))}
          {grantError && <li role="alert" className="text-xs text-rose-600">{grantError}</li>}
        </ul>
      )}
      <Floating anchor={field} open={open} onClose={() => setAt(null)} placement="top-start" offset={4} data="mention-list"
        className="card p-1 shadow-panel min-w-[220px] max-w-[320px]">
        <ul id={listId} role="listbox" aria-label={t('chat.mentionSomeone')}>
          {matches.map((p, i) => (
            <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); choose(p) }}
              className={`px-3 min-h-[34px] flex items-center rounded-lg text-sm cursor-pointer ${i === active ? 'bg-accent/10 text-ink font-semibold' : 'text-ink hover:bg-bg-sidebar'}`}>
              @{p.name}
            </li>
          ))}
        </ul>
      </Floating>
    </div>
  )
}
