/**
 * The revision editor in three steps (2.5.0, Kevin's "RevisionStart", 12 Dec):
 * step 1's row of the job's steps, its summary, the header's work line, the
 * gate on step 1 and Save. And the editor itself: the dark panel is gone,
 * every field still writes what it wrote.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { editorMissing, itemsLine, mayGo, rowSummary, startRow, teethCount } from './revisionEditor'

const OPTIONS = ['disain', 'printimine', 'puhastamine', 'poleerimine', 'varvimine', 'glazing']
const pay = (over: Partial<Parameters<typeof startRow>[3]> = {}) => ({
  payOnRedo: new Set(['poleerimine', 'varvimine', 'glazing']), stepPays: () => true, paid: true, ...over,
})

describe('step 1: start again from', () => {
  it('nothing chosen: every step open, the done step last, no pay said', () => {
    const row = startRow(OPTIONS, 'valmis', null, pay())
    expect(row.map(b => b.state)).toEqual(['open', 'open', 'open', 'open', 'open', 'open', 'done'])
    expect(row.every(b => b.pay === null)).toBe(true)
    expect(rowSummary(row)).toBeNull()
  })

  it('the design: Printimine chosen; Disain kept, the rest done again, pay by "pay again on redo", the done step pays nobody', () => {
    const row = startRow(OPTIONS, 'valmis', 'printimine', pay())
    expect(row.map(b => [b.key, b.state, b.pay])).toEqual([
      ['disain', 'kept', null],
      ['printimine', 'start', 'none'],
      ['puhastamine', 'again', 'none'],
      ['poleerimine', 'again', 'again'],
      ['varvimine', 'again', 'again'],
      ['glazing', 'again', 'again'],
      ['valmis', 'done', 'nobody'],
    ])
    expect(rowSummary(row)).toEqual({ start: 'printimine', after: 4, kept: ['disain'] })
  })

  it('as sql/211: a step that does not pay by step, or a remake marked "Not paid", pays nothing again', () => {
    const noStepPay = startRow(OPTIONS, 'valmis', 'poleerimine', pay({ stepPays: k => k !== 'varvimine' }))
    expect(noStepPay.find(b => b.key === 'varvimine')?.pay).toBe('none')
    expect(noStepPay.find(b => b.key === 'poleerimine')?.pay).toBe('again')
    const notPaid = startRow(OPTIONS, 'valmis', 'disain', pay({ paid: false }))
    expect(notPaid.filter(b => b.state === 'start' || b.state === 'again').every(b => b.pay === 'none')).toBe(true)
  })

  it('the last step chosen: it alone is done again', () => {
    expect(rowSummary(startRow(OPTIONS, 'valmis', 'glazing', pay()))).toEqual({ start: 'glazing', after: 0, kept: OPTIONS.slice(0, 5) })
  })
})

describe('the header and the summary', () => {
  it('the work in one line: a kind made twice its count, a bridge its ends', () => {
    expect(itemsLine([
      { too: 'Kroon', hambad: '12', bridge: false }, { too: 'Kroon', hambad: '25', bridge: false },
      { too: 'Sild', hambad: '47,46', bridge: true },
    ])).toBe('Kroon ×2 (12, 25) + Sild (47–46)')
    expect(itemsLine([])).toBe('')
  })

  it('teeth, each once; with no items, the remake\'s own teeth', () => {
    expect(teethCount([{ hambad: '12,25' }, { hambad: '25,47' }])).toBe(3)
    expect(teethCount([], '11, 21')).toBe(2)
  })
})

describe('what blocks Continue on step 1 and Save', () => {
  it('the missing fields in the order they stand on step 1, the client price with them', () => {
    expect(editorMissing(['note', 'reason', 'fromStep'], true)).toEqual(['fromStep', 'reason', 'note', 'clientPrice'])
    expect(editorMissing([], false)).toEqual([])
  })

  it('back always; forward only when nothing is missing ("Same teeth & work" skips step 2 the same way)', () => {
    expect(mayGo(3, 1, ['note'])).toBe(true)
    expect(mayGo(1, 2, ['note'])).toBe(false)
    expect(mayGo(1, 3, ['note'])).toBe(false)
    expect(mayGo(1, 3, [])).toBe(true)
  })
})

describe('the editor', () => {
  const src = readFileSync(join(__dirname, '../components/JobDetail/RevisionEditFullscreen.tsx'), 'utf8')

  it('the dark side panel is gone: theme tokens, one full-width editor in three steps', () => {
    expect(src).not.toMatch(/bg-slate-[789]00|text-slate-[1-4]00|dark\b(?!\])/)
    expect(src).toContain('theme-page wizard-page fixed inset-0')
    expect(src).toContain("'revisionEditor.stepRemake'")
    expect(src).toContain("'revisionEditor.stepWork'")
    expect(src).toContain("'revisionEditor.stepReview'")
    // Step 1's footer: back to the job, skip step 2, continue.
    expect(src).toContain("t('revisionEditor.backToJob')")
    expect(src).toContain("onClick={() => go(3)} data-same-work")
    expect(src).toContain("onClick={() => go(2)} data-continue")
  })

  it('every field writes what it wrote: the old save, unchanged', () => {
    for (const line of [
      'taspidev: form.taspidev ? undefined : false,',
      "{ bill_to: 'client' as const, client_price: clientPrice }",
      'assigned_to: form.assigned_to ?? undefined,',
      'designed_by: form.designed_by ?? undefined,',
      'print_id: form.print_id || undefined,',
      'disain_id: form.disain_id || undefined,',
      'mudel_id: form.mudel ? (form.mudel_id || undefined) : undefined,',
      'price: autoPrice > 0 ? autoPrice : undefined,',
      'withStart(out, form.from_step, stepOptions)',
    ]) expect(src, line).toContain(line)
  })

  it('Add revision and Edit revision open the same editor, with the job and its number, on step 1', () => {
    const panel = readFileSync(join(__dirname, '../components/JobDetail/JobDetailPanel.tsx'), 'utf8')
    const block = readFileSync(join(__dirname, '../components/JobDetail/RevisionBlock.tsx'), 'utf8')
    expect(panel).toMatch(/<RevisionEditFullscreen\s+revision=\{revision\}\s+job=\{job\}\s+number=/)
    expect(block.match(/job=\{job\}\s+number=/g)).toHaveLength(2)
    expect(src).toContain('useState<EditorStep>(1)')
  })
})
