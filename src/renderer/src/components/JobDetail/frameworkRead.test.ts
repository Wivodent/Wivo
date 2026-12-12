/**
 * A shared framework (a bar) on the read side (docs/PLAN-FRAMEWORK.md step 6):
 * the job page and its print say the bar once with its span and what it is
 * under, each item "On the bar 15–11"; the Mouth map's rows the same; the
 * board chip is one for the bar; the patient's mouth draws the bar as a line
 * and never gives it a tooth; "Replace the existing …?" is never about a bar;
 * the static map (PDF) draws its line.
 */
import { describe, it, expect } from 'vitest'
import { caseOfJob, teethOf, type CaseItem } from '@shared/case'
import { DEFAULT_WORK_TYPES, type WorkType } from '@shared/pricing/workTypes'
import type { Job } from '@/types/job'
import { t } from '@/lib/i18n'
import { EDIT_JOBS } from '@/dev/previewEditJobs'
import { barChips, chosenOptions } from '@/lib/optionDoers'
import { mouthMapSvg } from '@/lib/mouthMapSvg'
import { mouthToday } from '../Patients/mouthToday'
import { buildCaseHistory } from '../NewJobWizard/case/caseHistory'
import { barRead, barReadText } from './frameworkRead'

const TYPES = [...DEFAULT_WORK_TYPES, { nimi: 'Titanium bar', hex: '#555', raam: true, raamValik: 'metal-bar', hind: 144, hinnaTyyp: 'hammas' }] as WorkType[]
const JOB = { ...EDIT_JOBS.framework, status: 'valmis', delivery_status: 'yle_antud', patient_id: 'pat-1', kuupaev: '2026-11-01' } as Job
const items = caseOfJob(JOB, TYPES).items

describe('the job page, its print and the Mouth map: the bar once, with its span', () => {
  it('the bar: its span and units, what it is under; each item on it: "On the bar 15–11"; an item on no bar: nothing', () => {
    const bar = items.find(i => i.id === 'it-fw3')!
    const r = barRead(items, bar)
    expect(r).toMatchObject({ kind: 'bar', span: '15–11', units: 5 })
    expect(barReadText(r!)).toContain(t('framework.span', { teeth: '15–11', n: 5 }))
    expect(barReadText(r!)).toContain(t('framework.under', { items: (r as { under: string }).under }))
    expect((r as { under: string }).under).toMatch(/15–13.*12, 11/)
    expect(barReadText(barRead(items, items[0])!)).toBe(t('framework.onBar', { teeth: '15–11' }))
    expect(barRead(caseOfJob(EDIT_JOBS.bridge, TYPES).items, caseOfJob(EDIT_JOBS.bridge, TYPES).items[0])).toBeNull()
  })
  it('a bar left on no item says so', () => {
    const lone = items.map(i => (i.framework ? { ...i, framework: { on: [] } } : i))
    expect(barReadText(barRead(lone, lone[2])!)).toContain(t('framework.onNoItem'))
  })
})

describe('the board chip and the job page\'s options: one chip for the bar', () => {
  it('"Titanium bar 15–11", its doer the bar\'s designer (else the technician); no option chip per item', () => {
    expect(barChips(JOB.work_items!)).toEqual([{ itemId: 'it-fw3', name: 'Titanium bar 15–11', doer: null }])
    expect(chosenOptions(JOB.work_items!, new Map())).toEqual([])
    const designed = JOB.work_items!.map(i => (i.framework ? { ...i, designed_by: 'p2' } : i))
    expect(barChips(designed)[0].doer).toBe('p2')
  })
})

describe('the patient\'s mouth (Patients/mouthToday)', () => {
  it('the bar never owns a tooth: the bridge and the crowns keep theirs; the bar is a line under them in its first item\'s colour', () => {
    const m = mouthToday([JOB], TYPES, new Map(), 'valmis')
    const owner = (t: number) => m.kase.items.find(i => !i.framework && teethOf(i).includes(t))
    expect(owner(14)?.id).toBe(`${JOB.id}:it-fw1`)
    expect(owner(12)?.id).toBe(`${JOB.id}:it-fw2`)
    const bar = m.kase.items.find(i => i.framework)!
    expect(bar).toMatchObject({ id: `${JOB.id}:it-fw3`, hambad: '15,14,13,12,11', framework: { on: [`${JOB.id}:it-fw1`, `${JOB.id}:it-fw2`] } })
    expect(m.colors.get(bar.id)).toBe(m.colors.get(`${JOB.id}:it-fw1`))
    // Still in each tooth's history, never the one a tooth shows today.
    expect(m.history.get(12)!.find(e => e.item.id === 'it-fw3')?.current).toBe(false)
  })
  it('later work over the crowns: the bar is drawn only under the teeth its items still show; over all of them, not at all', () => {
    const later = { ...JOB, id: 'later', kuupaev: '2026-12-01', work_items: [{ id: 'n1', too: 'Kroon', hambad: '12,11', restoration: 'crown' }] } as Job
    expect(mouthToday([JOB, later], TYPES, new Map(), 'valmis').kase.items.find(i => i.framework)?.hambad).toBe('15,14,13')
    const all = { ...later, id: 'all', work_items: [{ id: 'n2', too: 'Kroon', hambad: '15,14,13,12,11', restoration: 'crown' }] } as Job
    expect(mouthToday([JOB, all], TYPES, new Map(), 'valmis').kase.items.some(i => i.framework)).toBe(false)
  })
})

describe('the case editor\'s patient history (caseHistory)', () => {
  it('"Replace the existing …?" is about the crown on 12, never the bar under it', () => {
    const h = buildCaseHistory({ patientId: 'pat-1', jobs: [JOB], types: TYPES, marks: new Map(), doneStageKey: 'valmis' })
    expect(h.facts.replaceable.get(12)).toMatchObject({ itemId: 'it-fw2', restoration: 'crown' })
    expect([...h.facts.replaceable.values()].some(r => r.itemId === 'it-fw3')).toBe(false)
    // The faded layer carries the bar as a line (chartModel puts it under the teeth, never as their owner).
    expect(h.layer.kase.items.some((i: CaseItem) => !!i.framework)).toBe(true)
  })
})

describe('the static map (lib/mouthMapSvg, the PDF)', () => {
  it('the bar\'s line under its teeth, in its colour; a case without a bar draws none', () => {
    const kase = caseOfJob(JOB, TYPES)
    const colors = new Map(kase.items.map((i, n) => [i.id, ['#111111', '#222222', '#334455'][n]]))
    const svg = mouthMapSvg(kase, colors)
    expect(svg.match(/data-bar-line="it-fw3"/g)).toHaveLength(1)
    expect(svg).toContain('stroke="#334455" stroke-width="12"')
    const plain = caseOfJob(EDIT_JOBS.bridge, TYPES)
    expect(mouthMapSvg(plain, new Map())).not.toContain('<polyline')
  })
})
