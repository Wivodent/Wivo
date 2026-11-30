/**
 * @mentions in the job's conversation and the step threads
 * (docs/WORK-STEPS-PLAN.md §14): what is being typed after an "@", putting a
 * team member's name in, which of the chosen people the message still names,
 * and the parts of a message to highlight. Pure.
 *
 * A mention is the person's name as the team list shows it ("@Mari-Liis
 * Tamm"); the message carries their ids (messages.mentions, sql/160), so a
 * rename never loses who was meant.
 */

export interface MentionPerson { id: string; name: string }

/** The "@…" being typed at the caret, if any: where it starts and what follows the @. */
export function mentionQuery(text: string, caret: number): { start: number; query: string } | null {
  const before = text.slice(0, caret)
  const at = before.lastIndexOf('@')
  if (at < 0) return null
  // An @ starts a mention only at the start or after a space / a line.
  if (at > 0 && !/\s/.test(before[at - 1])) return null
  const query = before.slice(at + 1)
  // A name has at most three words, and a line break ends it.
  if (/\n/.test(query) || query.split(/\s+/).length > 3 || query.length > 40) return null
  return { start: at, query }
}

/** The people whose name matches what was typed after the @: a word of the name starts with it. */
export function mentionMatches(people: readonly MentionPerson[], query: string, limit = 6): MentionPerson[] {
  const q = query.trim().toLocaleLowerCase()
  const hit = (p: MentionPerson) => !q || p.name.toLocaleLowerCase().startsWith(q)
    || p.name.toLocaleLowerCase().split(/[\s-]+/).some(w => w.startsWith(q))
  return people.filter(hit).slice(0, limit)
}

/** The text with the "@…" being typed replaced by "@Name ", and where the caret goes. */
export function insertMention(text: string, start: number, caret: number, name: string): { text: string; caret: number } {
  const put = `@${name} `
  return { text: text.slice(0, start) + put + text.slice(caret), caret: start + put.length }
}

const named = (body: string, name: string) => {
  const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return new RegExp(`(^|\\s)@${esc}(?=$|[\\s.,!?:;)])`, 'iu').test(body)
}

/** The chosen people the message still names (one deleted from the text is not mentioned). */
export function mentionedIds(body: string, chosen: readonly MentionPerson[]): string[] {
  return [...new Set(chosen.filter(p => named(body, p.name)).map(p => p.id))]
}

export type MentionPart = { text: string; mention?: string }

/**
 * A message cut into plain text and mentions ("@Mari-Liis Tamm" of a person
 * in `people`, longest names first), for highlighting. `people`: the ones the
 * message names (its mentions); without them, nothing is highlighted.
 */
export function mentionParts(body: string, people: readonly MentionPerson[]): MentionPart[] {
  if (people.length === 0) return [{ text: body }]
  const names = [...people].sort((a, b) => b.name.length - a.name.length)
  const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const re = new RegExp(`@(${names.map(p => esc(p.name)).join('|')})(?=$|[\\s.,!?:;)])`, 'giu')
  const out: MentionPart[] = []
  let last = 0
  for (const m of body.matchAll(re)) {
    const i = m.index ?? 0
    if (i > 0 && !/\s/.test(body[i - 1])) continue
    if (i > last) out.push({ text: body.slice(last, i) })
    const p = names.find(x => x.name.toLocaleLowerCase() === m[1].toLocaleLowerCase())
    out.push({ text: m[0], mention: p?.id })
    last = i + m[0].length
  }
  if (last < body.length) out.push({ text: body.slice(last) })
  return out
}
