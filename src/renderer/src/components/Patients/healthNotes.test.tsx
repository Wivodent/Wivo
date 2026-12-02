/**
 * Health notes for doctors only (sql/179, docs/PLAN-PATIENT-CARD.md): the card
 * shows them only with patients.health, edits them only with patients.write
 * too, and says "Last checked by X on date" with "Mark checked". The app never
 * reads them from `patients` (the database no longer keeps them there), except
 * on a database without sql/179, where the old rule (patients.read) applies.
 */
import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { t } from '@/lib/i18n'
import type { PermissionKey } from '@shared/permissions'
import { EMPTY_HEALTH, HEALTH_FIELDS, PATIENT_COLUMNS, type HealthNotes, type Patient, type PatientInput } from '../../types/patient'

vi.mock('../../lib/supabase', () => ({ supabase: {}, getActiveClinicId: () => 'c1' }))

const { RavikaartPanel } = await import('./RavikaartPanel')
const { healthAccess, healthChanged, healthNotesOf } = await import('../../lib/patientHealth')

const patient = { id: 'p1', nimi: 'Anna Aavik', markmed: 'Prefers mornings' } as Patient
const form = { markmed: 'Prefers mornings' } as PatientInput
const notes: HealthNotes = { ...EMPTY_HEALTH, ravikaart: 'CHART-NOTE', allergiad: 'Latex', varvi_eelistus: 'A2' }
const view = (over: Partial<Parameters<typeof RavikaartPanel>[0]['health']> = {}) => ({
  see: true, edit: true, check: true, recordsCheck: true, notes, checkedAt: '2026-11-30T09:00:00Z', checkedByName: 'Dr Kask', ...over,
})
const panel = (health: ReturnType<typeof view>, editing = false, onMarkChecked: (() => void) | undefined = () => {}) => renderToStaticMarkup(
  <RavikaartPanel patient={patient} editing={editing} form={form} onField={() => {}} health={health}
    healthForm={notes} onHealthField={() => {}} onMarkChecked={onMarkChecked} />)
const can = (...granted: PermissionKey[]) => (p: PermissionKey) => granted.includes(p)

describe('who sees and changes the notes', () => {
  it('patients.health to see; with patients.write to edit and mark checked; before sql/179 patients.read as before, no check', () => {
    expect(healthAccess(can('patients.read', 'patients.write'), false)).toEqual({ see: false, edit: false, check: false })
    expect(healthAccess(can('patients.read', 'patients.health'), false)).toEqual({ see: true, edit: false, check: false })
    expect(healthAccess(can('patients.read', 'patients.write', 'patients.health'), false)).toEqual({ see: true, edit: true, check: true })
    expect(healthAccess(can('patients.read', 'patients.write'), true)).toEqual({ see: true, edit: true, check: false })
    expect(healthAccess(can(), true)).toEqual({ see: false, edit: false, check: false })
  })

  it('blank is nothing; a change is any field that differs', () => {
    expect(healthNotesOf({ allergiad: '   ', ravikaart: 'x' })).toEqual({ ...EMPTY_HEALTH, ravikaart: 'x' })
    expect(healthChanged(notes, { ...notes })).toBe(false)
    expect(healthChanged(notes, { ...notes, lougad: 'Class II' })).toBe(true)
    expect(healthChanged(EMPTY_HEALTH, { ...EMPTY_HEALTH, lougad: '' })).toBe(false)
  })
})

describe('the panel', () => {
  it('without patients.health: no note, no field of them, the general notes, and why', () => {
    const html = panel(view({ see: false, edit: false, check: false, notes: null, checkedAt: null, checkedByName: null }))
    for (const s of ['CHART-NOTE', 'Latex', t('patients.allergies'), t('patients.clinicalNotes'), t('patients.healthMarkChecked'), 'data-health-checked']) {
      expect(html, s).not.toContain(s)
    }
    expect(html).toContain(t('patients.healthOnlyWithPermission'))
    expect(html).toContain('Prefers mornings')
  })

  it('with it: the notes, "Last checked by Dr Kask on 30.11.2026" and Mark checked', () => {
    const html = panel(view())
    expect(html).toContain('CHART-NOTE')
    expect(html).toContain('Latex')
    expect(html).toContain(t('patients.healthLastChecked', { name: 'Dr Kask', date: '30.11.2026' }))
    expect(html).toContain(t('patients.healthMarkChecked'))
    expect(html).toContain('Prefers mornings')
  })

  it('never checked; checked by someone no longer listed; no Mark checked while editing or without the right', () => {
    expect(panel(view({ checkedAt: null, checkedByName: null }))).toContain(t('patients.healthNotChecked'))
    expect(panel(view({ checkedByName: null }))).toContain(t('patients.healthLastCheckedNoName', { date: '30.11.2026' }))
    expect(panel(view(), true)).not.toContain(t('patients.healthMarkChecked'))
    expect(panel(view({ check: false, edit: false }))).not.toContain(t('patients.healthMarkChecked'))
    // Before sql/179 nothing records a check: no line at all.
    expect(panel(view({ recordsCheck: false, check: false, checkedAt: null }))).not.toContain('data-health-checked')
  })

  it('editing without patients.write: the notes stay read only, the general notes can be typed', () => {
    const html = panel(view({ edit: false, check: false }), true)
    expect(html).not.toContain('>CHART-NOTE</textarea>')
    expect(html).toContain('CHART-NOTE')
    expect(html).toContain('>Prefers mornings</textarea>')
    expect(panel(view(), true)).toContain('>CHART-NOTE</textarea>')
  })
})

describe('the card', () => {
  const src = readFileSync(join(__dirname, 'PatientProfile.tsx'), 'utf8')
  it('reads the notes from patient_health with the access rule and saves them apart, only when changed and allowed', () => {
    expect(src).toContain('const access = healthAccess(perms.can, legacy)')
    expect(src).toContain('const healthRow = access.see ? healthQ.data?.health ?? null : null')
    expect(src).toContain('const healthDirty = editing && editHealth && healthChanged(healthForm, healthNotes)')
    // Never a form seeded before the notes loaded saved over them.
    expect(src).toContain('const editHealth = access.edit && healthSeeded')
    expect(src).toContain('setHealthSeeded(healthQ.isSuccess)')
    expect(src).toContain('if (healthDirty) await saveHealth.mutateAsync({ patientId: patient.id, legacy, notes: healthForm, extras: healthExtras })')
    expect(src).toContain('onMarkChecked={access.check ?')
    const fields = src.slice(src.indexOf('const FORM_FIELDS'), src.indexOf('] as const'))
    for (const f of HEALTH_FIELDS) expect(fields, f).not.toContain(`'${f}'`)
  })
})

describe('nothing reads the notes from patients', () => {
  const ROOTS = [join(__dirname, '..', '..'), join(__dirname, '..', '..', '..', '..', '..', 'supabase', 'functions')]
  const files = (dir: string): string[] => readdirSync(dir).flatMap(n => {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) return n === 'node_modules' ? [] : files(p)
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : []
  })

  it('PATIENT_COLUMNS names no note', () => {
    for (const f of HEALTH_FIELDS) expect(PATIENT_COLUMNS.split(/,\s*/)).not.toContain(f)
  })

  it('no read of patients with *, with no columns, or with a note (only the pre-179 fallback in lib/patientHealth)', () => {
    const found: string[] = []
    let reads = 0
    for (const root of ROOTS) for (const file of files(root)) {
      const text = readFileSync(file, 'utf8')
      for (const m of text.matchAll(/\.from\(\s*['"]patients['"]\s*\)/g)) {
        let chunk = text.slice(m.index!, m.index! + 500)
        const next = chunk.indexOf('.from(', 5)
        if (next > 0) chunk = chunk.slice(0, next)
        for (const s of chunk.matchAll(/\.select\(([^)]*)\)/g)) {
          reads++
          const arg = s[1].trim()
          const bad = arg === '' || arg.includes('*') || arg.includes('HEALTH_') || HEALTH_FIELDS.some(f => arg.includes(f))
          if (bad) found.push(relative(join(__dirname, '..', '..', '..', '..', '..'), file).replace(/\\/g, '/'))
        }
      }
    }
    expect(reads).toBeGreaterThan(3)
    expect(found).toEqual(['src/renderer/src/lib/patientHealth.ts'])
  })
})
