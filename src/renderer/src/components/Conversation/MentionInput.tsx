/**
 * A message box with @mentions (docs/WORK-STEPS-PLAN.md §14): typing "@"
 * lists the team; arrows move, Enter or Tab chooses, Escape closes. The
 * people chosen are kept with their ids (`onMentions`); a name deleted from
 * the text is no longer mentioned (lib/mentions mentionedIds). An "@" button
 * starts a mention for a mouse or a finger.
 */
import { useId, useRef, useState } from 'react'
import { mentionMatches, mentionQuery, insertMention, mentionedIds, type MentionPerson } from '@/lib/mentions'
import { t } from '@/lib/i18n'

export function MentionInput({
  value, onChange, people, mentions, onMentions, placeholder, ariaLabel, rows = 2, onSubmit, className = '',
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
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  const listId = useId()
  const [at, setAt] = useState<{ start: number; query: string } | null>(null)
  const [active, setActive] = useState(0)
  const matches = at ? mentionMatches(people, at.query) : []
  const open = !!at && matches.length > 0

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
      <div className="flex items-start gap-1.5">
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
      {open && (
        <ul id={listId} role="listbox" aria-label={t('chat.mentionSomeone')}
          className="absolute z-40 left-0 bottom-full mb-1 card p-1 shadow-panel min-w-[220px] max-w-[320px]">
          {matches.map((p, i) => (
            <li key={p.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={e => { e.preventDefault(); choose(p) }}
              className={`px-3 min-h-[34px] flex items-center rounded-lg text-sm cursor-pointer ${i === active ? 'bg-accent/10 text-ink font-semibold' : 'text-ink hover:bg-bg-sidebar'}`}>
              @{p.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
