import { describe, it, expect } from 'vitest'
import { toCsv } from '@shared/export/csv'
import {
  AUDIT_ACTIONS, NO_FILTERS, actionLabel, auditCsvColumns, batchSummary, chartSummary, cursorAfter, describeEntry, entryPatient, entryWhat,
  entryWho, filterArgs, filtersText, groupRows, type AuditEntry,
} from './auditSearch'
import { t } from '@/lib/i18n'
import { translate } from '@shared/i18n'

const entry = (p: Partial<AuditEntry> = {}): AuditEntry => ({
  id: 1, at: '2026-03-05T10:00:00Z', user_name: 'Mari', action: 'stage_move', object: 'job:x', job_code: 'TAL-26-0042',
  detail: { from: 'disain', to: 'print' }, ...p,
})

describe('the filters as the database takes them', () => {
  it('nothing set: nothing filtered', () => {
    expect(filterArgs(NO_FILTERS)).toEqual({ p_user: null, p_action: null, p_job_code: null, p_from: null, p_to: null })
  })

  it('dates are this computer\'s days, both ends included: from the start of the first to the start of the day after the last', () => {
    const a = filterArgs({ ...NO_FILTERS, from: '2026-03-01', to: '2026-03-31' })
    expect(new Date(a.p_from!).getTime()).toBe(new Date(2026, 2, 1).getTime())
    expect(new Date(a.p_to!).getTime()).toBe(new Date(2026, 3, 1).getTime())
  })

  it('a job code is trimmed; person and action pass as they are; a broken date is ignored', () => {
    expect(filterArgs({ ...NO_FILTERS, jobCode: '  tal 26 0042 ', userId: 'u1', action: 'view', from: 'yesterday' }))
      .toEqual({ p_user: 'u1', p_action: 'view', p_job_code: 'tal 26 0042', p_from: null, p_to: null })
  })
})

describe('paging', () => {
  it('the next page starts after this page\'s last row', () => {
    expect(cursorAfter([entry({ id: 9, at: 'b' }), entry({ id: 3, at: 'a' })])).toEqual({ at: 'a', id: 3 })
    expect(cursorAfter([])).toBeNull()
  })
})

describe('what is shown, and exported', () => {
  it('every kind of entry the log holds has a name', () => {
    for (const a of AUDIT_ACTIONS) expect(actionLabel(a)).not.toBe(a)
    expect(AUDIT_ACTIONS).toContain('delete')
    expect(AUDIT_ACTIONS).toContain('stock_override')
  })

  it('the job code where there is one, otherwise the object', () => {
    expect(entryWhat(entry())).toBe('TAL-26-0042')
    expect(entryWhat(entry({ job_code: null, object: 'partnership:1' }))).toBe('partnership:1')
    expect(describeEntry(entry())).toBe('disain → print')
  })

  it('the CSV has exactly the screen\'s columns — nothing the log does not show (no ids, no raw detail)', () => {
    expect(auditCsvColumns()).toHaveLength(5)
    const csv = toCsv([entry({ detail: { from: 'disain', to: 'print', secret: 'x' } })], auditCsvColumns())
    expect(csv).toContain('TAL-26-0042')
    expect(csv).toContain('Mari')
    expect(csv).not.toContain('secret')
    expect(csv).not.toContain('job:x')
  })
})

describe('a recorded CSV export, as the log shows it (sql/106)', () => {
  it('which export, how many rows and the filters', () => {
    const e = entry({ action: 'export', object: 'csv:jobs', job_code: null,
      detail: { kind: 'jobs', rows: 120, filters: { stage: 'print', search: true, workTypes: ['Kroon', 'Sild'] } } })
    expect(entryWhat(e)).toMatch(/^CSV: /)
    expect(entryWhat(e)).not.toContain('csv:')
    const d = describeEntry(e)
    expect(d).toContain('120')
    expect(d).toContain('print')
    expect(d).toContain('Kroon, Sild')
  })

  it('the patient export\'s entry still reads as before (files)', () => {
    expect(describeEntry(entry({ action: 'export', object: 'patient:x', job_code: null, detail: { files: 3 } }))).toMatch(/3/)
  })

  it('no filters: nothing after the rows', () => {
    expect(filtersText({})).toBe('')
    expect(filtersText(null)).toBe('')
  })
})

describe('an edit (sql/114), as the log shows it', () => {
  const MARI = '11111111-1111-4111-8111-111111111111'
  const JAAN = '22222222-2222-4222-8222-222222222222'
  const names = new Map([[MARI, 'Mari Tamm']])
  const edit = (detail: Record<string, unknown>, p: Partial<AuditEntry> = {}) =>
    entry({ action: 'edit', detail: { job_code: 'TAL-26-0042', ...detail }, ...p })

  it('a job: each field old → new, free text only "changed", work items by name, in one line', () => {
    const d = describeEntry(edit({
      changes: { hambad: { old: '11,21', new: '11,21,22' }, materjal: { old: 'Zirkoon', new: 'E.max' }, kirjeldus: 'changed' },
      work_items: [{ item: 'Kroon 22', change: 'added' }, { item: 'Sild 14,15,16', changes: { materjal: { old: 'PMMA', new: 'Zirkoon' } } }],
    }))
    expect(d).toBe([
      `${t('auditField.teeth')} 11,21 → 11,21,22`,
      `${t('auditField.material')} Zirkoon → E.max`,
      t('audit.fieldChanged', { field: t('auditField.description') }),
      t('audit.added', { item: 'Kroon 22' }),
      `Sild 14,15,16: ${t('auditField.material')} PMMA → Zirkoon`,
    ].join(' · '))
  })

  it('people by name; someone who left, "nobody" and "as on the job" said so; yes and no', () => {
    const d = describeEntry(edit({ changes: {
      assigned_to: { old: JAAN, new: MARI }, designed_by: { old: 'job', new: null }, makstud: { old: 'false', new: 'true' } } }), names)
    expect(d).toContain(`${t('auditField.technician')} ${t('audit.formerMember')} → Mari Tamm`)
    expect(d).toContain(`${t('auditField.designer')} ${t('audit.asOnJob')} → ${t('audit.nobody')}`)
    expect(d).toContain(`${t('auditField.paid')} ${t('audit.no')} → ${t('audit.yes')}`)
    expect(d).not.toContain(JAAN)
  })

  it('a shared framework (docs/PLAN-FRAMEWORK.md §8.6): its items changed as "Items on the bar changed", its teeth old → new', () => {
    const d = describeEntry(edit({ work_items: [
      { item: 'Titanium bar 12,13,14,15', changes: { hambad: { old: '13,14,15', new: '12,13,14,15' }, framework: 'changed' } },
      { item: 'Titanium bar 24,25', change: 'removed' },
    ] }))
    expect(translate('en', 'auditField.framework')).toBe('Items on the bar')
    expect(d).toBe([
      `Titanium bar 12,13,14,15: ${t('auditField.teeth')} 13,14,15 → 12,13,14,15, ${t('audit.fieldChanged', { field: t('auditField.framework') })}`,
      t('audit.removed', { item: 'Titanium bar 24,25' }),
    ].join(' · '))
  })

  it('a remake by its number, with its own work items', () => {
    const d = describeEntry(edit({ remakes: [{ remake: 2, changes: { hambad: { old: '11', new: '11,12' }, note: 'changed',
      work_items: [{ item: 'Kroon 12', change: 'added' }] } }, { remake: 3, change: 'added' }] }))
    expect(d).toContain(`${t('audit.remake', { n: 2 })}: ${t('auditField.teeth')} 11 → 11,12`)
    expect(d).toContain(t('audit.added', { item: 'Kroon 12' }))
    expect(d).toContain(t('audit.added', { item: t('audit.remake', { n: 3 }) }))
  })

  it('a patient: by id with a way to the card, never a name; consent in words', () => {
    const e = edit({ changes: { nimi: 'changed', turundusnousolek: { old: 'kysimata', new: 'jah' } } },
      { object: `patient:${MARI}`, job_code: null })
    expect(entryWhat(e)).toBe(t('audit.patientShort', { id: MARI.slice(0, 8) }))
    expect(entryPatient(e)).toBe(MARI)
    expect(describeEntry(e)).toBe(`${t('audit.fieldChanged', { field: t('auditField.name') })} · ${t('auditField.marketingConsent')} ${t('patient.notAsked')} → ${t('patient.allowed')}`)
  })

  it('sql/181: sex and language as changed, the preferred doctor by name, anticoagulants and smoker as changed', () => {
    const e = edit({ changes: { sex: 'changed', language: 'changed', preferred_doctor_id: { old: null, new: MARI }, anticoagulants: 'changed', smoker: 'changed' } },
      { object: `patient:${MARI}`, job_code: null })
    const d = describeEntry(e, new Map([[MARI, 'Dr. Mari Tamm']]))
    for (const f of ['auditField.sex', 'auditField.language', 'auditField.anticoagulants', 'auditField.smoker'] as const) {
      expect(d).toContain(t('audit.fieldChanged', { field: t(f) }))
    }
    expect(d).toContain(`${t('auditField.preferredDoctor')} ${t('audit.nobody')} → Dr. Mari Tamm`)
    expect(d).not.toContain('preferred_doctor_id')
  })

  it('sql/183: a file of the patient added, downloaded or deleted: what it is, under the patient, never its name', () => {
    for (const action of ['upload', 'download', 'file_deleted']) {
      const e = edit({ patient_file: 'f-1', kind: 'opg', size: 10 }, { action, object: `patient:${MARI}`, job_code: null })
      expect(describeEntry(e)).toBe(t('patients.fileKindOpg'))
      expect(entryPatient(e)).toBe(MARI)
    }
  })

  it('the tooth chart: the tooth, its status in words', () => {
    const e = edit({ tooth: 16, changes: { staatus: { old: null, new: 'ravi' }, markus: 'changed' } }, { object: `patient:${MARI}`, job_code: null })
    expect(describeEntry(e)).toBe(`${t('audit.tooth', { n: 16 })}: ${t('auditField.toothStatus')} ${t('audit.toothUnmarked')} → ${t('audit.toothTreatment')}, ${t('audit.fieldChanged', { field: t('auditField.note') })}`)
  })

  it('details that could not be read are said so', () => {
    expect(describeEntry(edit({ unreadable: true }))).toBe(t('audit.unreadable'))
  })
})

describe('permissions and a deleted file (sql/114)', () => {
  const WORKER = '33333333-3333-4333-8333-333333333333'

  it('who got or lost which permission: the member by name, permissions in words', () => {
    const e = entry({ action: 'permission', object: `user:${WORKER}`, job_code: null,
      detail: { granted: ['patients.read'], removed: ['jobs.delete'] } })
    expect(entryWhat(e, new Map([[WORKER, 'Jaan Kask']]))).toBe('Jaan Kask')
    expect(entryWhat(e)).toBe(t('audit.formerMember'))
    expect(describeEntry(e)).toBe(`${t('audit.granted', { list: t('usePermissions.viewPatients') })} · ${t('audit.revoked', { list: t('usePermissions.deleteJobs') })}`)
  })

  it('a role', () => {
    expect(describeEntry(entry({ action: 'permission', object: `user:${WORKER}`, detail: { role: { old: 'technician', new: 'admin' } } })))
      .toBe(t('audit.roleChange', { old: t('audit.roleTechnician'), new: t('audit.roleAdmin') }))
  })

  it('a file: its kind and version, under its job', () => {
    const e = entry({ action: 'file_deleted', detail: { file: 'f1', type: 'design', version: 2 } })
    expect(entryWhat(e)).toBe('TAL-26-0042')
    expect(describeEntry(e)).toBe(t('audit.fileDeletedDetail', { type: t('files.typeDesign'), version: 2 }))
  })

  it('an update of the clinic\'s Wivo (sql/119): which version, how, and the list\'s freshness', () => {
    const installed = entry({ action: 'update', object: 'update:2.4.0', job_code: null,
      detail: { kind: 'installed', from: '2.3.0', to: '2.4.0', mode: 'manual', sha256: 'a'.repeat(64) } })
    expect(entryWhat(installed)).toBe(t('audit.updateObject', { version: '2.4.0' }))
    expect(describeEntry(installed)).toBe(`2.3.0 → 2.4.0 · ${t('audit.updateByHand')}`)
    expect(describeEntry(entry({ action: 'update', object: 'update:2.5.0', detail: { kind: 'refused', reason: 'bad_signature' } })))
      .toBe(t('audit.updateRefused', { reason: 'bad_signature' }))
    const stale = entry({ action: 'update', object: 'update:list', job_code: null, detail: { kind: 'stale', expired: null } })
    expect(entryWhat(stale)).toBe(t('audit.updateListObject'))
    expect(describeEntry(stale)).toBe(t('audit.updateStaleNever'))
    expect(describeEntry(entry({ action: 'update', object: 'update:key', job_code: null, detail: { kind: 'key_accepted', key_id: 'signing-2' } })))
      .toBe(t('audit.updateKeyAccepted', { key: 'signing-2' }))
    expect(actionLabel('update')).toBe(t('audit.update'))
  })

  it('every new kind is in the filter, and the CSV never shows a raw id', () => {
    for (const a of ['create', 'edit', 'permission', 'file_deleted', 'update']) expect(AUDIT_ACTIONS).toContain(a)
    const csv = toCsv([entry({ action: 'permission', object: `user:${WORKER}`, job_code: null, detail: { granted: ['jobs.read'] } }),
                       entry({ action: 'create', object: `patient:${WORKER}`, job_code: null, detail: {} })], auditCsvColumns())
    expect(csv).not.toContain(WORKER)
  })
})

describe('the tooth chart: one entry per click, one row on screen', () => {
  const P = 'patient:p1'
  const click = (id: number, tooth: number, p: Partial<AuditEntry> = {}) =>
    entry({ id, action: 'edit', object: P, job_code: null, detail: { tooth, changes: { staatus: { old: null, new: 'ravi' } } }, ...p })

  it('consecutive clicks by one person on one patient: one row, every entry kept', () => {
    const rows = [click(5, 16), click(4, 21), click(3, 16), entry({ id: 2 }), click(1, 11)]
    const g = groupRows(rows)
    expect(g.map(r => r.kind)).toEqual(['chart', 'entry', 'entry'])
    expect(g[0].kind === 'chart' && g[0].entries.map(e => e.id)).toEqual([5, 4, 3])
    expect(g[0].kind === 'chart' && chartSummary(g[0].entries)).toBe(t('audit.chartChanges', { n: 3, teeth: '16, 21' }))
  })

  it('another person, another patient or one click alone: not grouped', () => {
    expect(groupRows([click(3, 16), click(2, 21, { user_name: 'Jaan' })]).map(r => r.kind)).toEqual(['entry', 'entry'])
    expect(groupRows([click(3, 16), click(2, 21, { object: 'patient:p2' })]).map(r => r.kind)).toEqual(['entry', 'entry'])
    expect(groupRows([click(1, 16)]).map(r => r.kind)).toEqual(['entry'])
  })

  it('a patient\'s other edits are not chart clicks', () => {
    const fields = entry({ id: 2, action: 'edit', object: P, job_code: null, detail: { changes: { nimi: 'changed' } } })
    expect(groupRows([click(3, 16), fields, click(1, 21)]).map(r => r.kind)).toEqual(['entry', 'entry', 'entry'])
  })
})

describe('who made it, after their account is gone (sql/115)', () => {
  const LIIS = '44444444-4444-4444-8444-444444444444'

  it('the name the entry kept; an id with no name left, a former member; nobody signed in, the system', () => {
    expect(entryWho(entry({ user_name: 'Liis Lahkuja', user_id: LIIS }))).toBe('Liis Lahkuja')
    expect(entryWho(entry({ user_name: null, user_id: LIIS }))).toBe(t('audit.formerMemberWho'))
    expect(entryWho(entry({ user_name: null, user_id: null }))).toBe(t('audit.system'))
    expect(entryWho(entry({ user_name: null }))).toBe(t('audit.system'))
  })

  it('the people an entry names: as stored then, even when today\'s list has them otherwise or not at all', () => {
    const e = entry({ action: 'edit', detail: { changes: { assigned_to: { old: null, new: LIIS } }, names: { [LIIS]: 'Liis Lahkuja' } } })
    expect(describeEntry(e)).toBe(`${t('auditField.technician')} ${t('audit.nobody')} → Liis Lahkuja`)
    expect(describeEntry(e, new Map([[LIIS, 'Liis Kask']]))).toContain('Liis Lahkuja')
    const p = entry({ action: 'permission', object: `user:${LIIS}`, job_code: null, detail: { granted: ['jobs.read'], names: { [LIIS]: 'Liis Lahkuja' } } })
    expect(entryWhat(p)).toBe('Liis Lahkuja')
  })

  it('the stored names never show as a field of their own', () => {
    const e = entry({ action: 'edit', detail: { changes: { varv: { old: 'A1', new: 'A2' } }, names: { [LIIS]: 'Liis' } } })
    expect(describeEntry(e)).toBe(`${t('auditField.shade')} A1 → A2`)
  })
})

describe('the clinic set up by provisioning, and its owner claim (sql/173)', () => {
  it('the setup names the clinic and until when its claim code works', () => {
    const e = entry({ action: 'setup', object: 'setup', job_code: null, user_name: null,
      detail: { step: 'clinic', name: 'Hammaslabor OY', country: 'EE', language: 'et', claim_expires: '2026-12-16T10:00:00Z' } })
    expect(describeEntry(e)).toContain('Hammaslabor OY')
    expect(entryWhat(e)).toBe(t('audit.setupObject'))
    expect(actionLabel('setup')).toBe(t('audit.setup'))
  })

  it('each claim attempt in words of its own: only its result', () => {
    const results = [{ result: 'claimed' }, { result: 'wrong_code', tries_left: 2 }, { result: 'wrong_code', locked_until: '2026-12-02T15:00:00Z' },
      { result: 'locked' }, { result: 'expired' }, { result: 'owned' }, { result: 'failed', reason: 'email_taken' }, { result: 'failed', reason: 'auth' }]
    const texts = results.map(detail => describeEntry(entry({ action: 'claim', object: 'claim', job_code: null, detail })))
    expect(new Set(texts).size).toBe(results.length)
    for (const text of texts) expect(text.length).toBeGreaterThan(5)
    expect(entryWhat(entry({ action: 'claim', object: 'claim', job_code: null }))).toBe(t('audit.claimObject'))
    expect(actionLabel('claim')).toBe(t('audit.claim'))
  })
})

describe('pay rates (sql/187)', () => {
  const ANNA = 'aaaaaaaa-0000-4000-8000-000000000001'
  const MARI = 'aaaaaaaa-0000-4000-8000-000000000002'
  const JAAN = 'aaaaaaaa-0000-4000-8000-000000000003'
  const names = new Map([[`stage:disain`, 'Design'], [`stage:freesimine`, 'Milling']])
  const rate = (p: Partial<AuditEntry> & { detail: Record<string, unknown> }, person = MARI): AuditEntry =>
    entry({ action: 'pay_rate', object: `user:${person}`, job_code: null, ...p,
      detail: { stage: 'disain', work_type: 'Crown', unit: 'tooth', amount: 10, names: { [person]: person === MARI ? 'Mari' : 'Jaan' }, ...p.detail } })

  it('has a name in the action list, and the clinic table is named as such', () => {
    expect(AUDIT_ACTIONS).toContain('pay_rate')
    expect(actionLabel('pay_rate')).toBe(t('audit.payRate'))
    expect(entryWhat(rate({ object: 'pay_rates', detail: {} }))).toBe(t('audit.clinicPayRates'))
    expect(entryWhat(rate({ detail: {} }))).toBe('Mari')
  })

  it('an add, a change and a removal, the step by its name and the amount as the pay table says it', () => {
    const cell = t('payWords.cellTooth', { amount: '10' })
    expect(describeEntry(rate({ detail: { change: 'add' } }), names))
      .toBe(t('audit.payRateAdded', { rule: `Design · Crown · ${cell}` }))
    expect(describeEntry(rate({ detail: { change: 'remove', work_type: null } }), names))
      .toBe(t('audit.payRateRemoved', { rule: `Design · ${t('audit.payRateAllTypes')} · ${cell}` }))
    expect(describeEntry(rate({ detail: { change: 'edit', stage: 'freesimine', amount: 9.5, unit: 'job',
      changes: { amount: { old: 8, new: 9.5 }, unit: { old: 'tooth', new: 'job' } } } }), names))
      .toBe(t('audit.payRateChanged', { rule: `Milling · Crown · ${t('payWords.cellTooth', { amount: '8' })} → ${t('payWords.cellJob', { amount: '9.50' })}` }))
    // A step this clinic no longer has: its key.
    expect(describeEntry(rate({ detail: { change: 'add', stage: 'vana' } }))).toContain('vana · Crown')
  })

  it('without the amounts for someone who does not manage payroll: only the step and work type', () => {
    const text = describeEntry(rate({ detail: { change: 'edit', amount: undefined, unit: undefined, amount_hidden: true, changes: {} } }), names)
    expect(text).toBe(t('audit.payRateChanged', { rule: 'Design · Crown' }))
    expect(text).not.toMatch(/€/)
  })

  it('the rules of one bulk add are one row: "Added 3 rules (bulk)"; an older build\'s rules (no batch) stay one row each', () => {
    const bulk = { kind: 'bulk', id: 'b1' }
    const rows = [
      rate({ id: 5, detail: { change: 'add', batch: bulk } }, ANNA),
      rate({ id: 4, detail: { change: 'add', batch: bulk } }, MARI),
      rate({ id: 3, detail: { change: 'add', batch: bulk } }, JAAN),
      rate({ id: 2, detail: { change: 'add' } }),
      rate({ id: 1, detail: { change: 'add' } }),
    ]
    const grouped = groupRows(rows)
    expect(grouped.map(r => r.kind)).toEqual(['batch', 'entry', 'entry'])
    const first = grouped[0]
    expect(first.kind === 'batch' && batchSummary(first.entries)).toBe(t('audit.payBatchBulk', { n: 3 }))
    expect(translate('en', 'audit.payBatchBulk', { n: 6 })).toBe('Added 6 rules (bulk)')
  })

  it('a copy says from whom and to whom: "Copied 4 rules from Anna to Mari, Jaan"', () => {
    const copy = { kind: 'copy', id: 'c1', from: ANNA, from_name: 'Anna' }
    const rows = [
      rate({ id: 4, detail: { change: 'add', batch: copy } }, MARI), rate({ id: 3, detail: { change: 'add', batch: copy } }, MARI),
      rate({ id: 2, detail: { change: 'add', batch: copy } }, JAAN), rate({ id: 1, detail: { change: 'add', batch: copy } }, JAAN),
    ]
    const [g] = groupRows(rows)
    expect(g.kind).toBe('batch')
    if (g.kind !== 'batch') return
    expect(batchSummary(g.entries)).toBe(t('audit.payBatchCopyFrom', { n: 4, from: 'Anna', to: 'Mari, Jaan' }))
    expect(translate('en', 'audit.payBatchCopyFrom', { n: 4, from: 'Anna', to: 'Mari, Jaan' })).toBe('Copied 4 rules from Anna to Mari, Jaan')
    // No source the database could name: only to whom.
    const anon = rows.map(e => ({ ...e, detail: { ...e.detail, batch: { kind: 'copy', id: 'c1' } } }))
    expect(batchSummary(anon)).toBe(t('audit.payBatchCopy', { n: 4, to: 'Mari, Jaan' }))
  })

  it('two batches side by side are two rows; a batch never swallows a chart click', () => {
    const rows = [
      rate({ id: 3, detail: { change: 'add', batch: { kind: 'bulk', id: 'x' } } }),
      rate({ id: 2, detail: { change: 'add', batch: { kind: 'bulk', id: 'y' } } }),
      entry({ id: 1, action: 'edit', object: 'patient:p', job_code: null, detail: { tooth: 11, changes: {} } }),
    ]
    expect(groupRows(rows).map(r => r.kind)).toEqual(['entry', 'entry', 'entry'])
  })

  it('every new text is there in Estonian and Russian', () => {
    for (const k of ['audit.payRate', 'audit.payRateAdded', 'audit.payRateChanged', 'audit.payRateRemoved', 'audit.payRateAllTypes',
      'audit.payRateStep', 'audit.clinicPayRates', 'audit.payBatchBulk', 'audit.payBatchCopyFrom', 'audit.payBatchCopy'] as const) {
      const en = translate('en', k, { n: 2, from: 'A', to: 'B', rule: 'R' })
      expect(translate('et', k, { n: 2, from: 'A', to: 'B', rule: 'R' })).not.toBe(en)
      expect(translate('ru', k, { n: 2, from: 'A', to: 'B', rule: 'R' })).not.toBe(en)
    }
  })
})

describe('a PIN unlock (sql/196)', () => {
  it('names why, whose PIN and how', () => {
    expect(AUDIT_ACTIONS).toContain('pin_unlock')
    expect(actionLabel('pin_unlock')).toBe(t('audit.pinUnlock'))
    const e = entry({ action: 'pin_unlock', object: 'treatment_plan:p1', job_code: null,
      detail: { why: 'kiosk', method: 'pin', person: 'u2', person_name: 'Mari Nurse' } })
    expect(describeEntry(e)).toBe(`${t('audit.pinUnlockKiosk')} · Mari Nurse · ${t('audit.byPin')}`)
    expect(describeEntry({ ...e, detail: { why: 'accept', method: 'password', person_name: 'Dr Kask' } }))
      .toBe(`${t('audit.pinUnlockAccept')} · Dr Kask · ${t('audit.byPassword')}`)
  })
})
