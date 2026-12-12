/**
 * Searching the audit log (sql/105 audit_search): the filters as the database
 * takes them, paging, and the CSV. The CSV holds exactly the columns the
 * screen shows — nothing the audit log does not already show.
 *
 * Edits (sql/114, docs/AUDIT.md) are read here into a line: "Teeth 11,21 →
 * 11,21,22 · Material Zirkoon → E.max · Description changed". People are
 * named as the entry stored them when it was written (sql/115), else from the
 * clinic's own lists (`Names`); a patient is only ever their id.
 */
import { format } from 'date-fns'
import type { CsvColumn } from '@shared/export/csv'
import type { MessageKey } from '@shared/i18n'
import { t, dateLocale } from '@/lib/i18n'

export interface AuditEntry {
  id: number
  at: string
  user_name: string | null
  action: string
  object: string
  job_code: string | null
  detail: Record<string, unknown>
  /** Who made it, kept after their account is gone (sql/115); absent before it. */
  user_id?: string | null
}

/** Names for the ids an entry holds: the clinic's members and clients. Anyone not in it has left. */
export type Names = ReadonlyMap<string, string>
const NO_NAMES: Names = new Map()

/** Every kind of entry the log holds (audit_log_action_valid, last set in sql/196). */
export const AUDIT_ACTIONS = [
  'create', 'edit', 'view', 'download', 'upload', 'file_deleted', 'share', 'unshare', 'stage_move', 'partnership',
  'export', 'question', 'delete', 'restore', 'permission', 'stock_override', 'mfa_added', 'mfa_removed', 'mfa_reset',
  'account_deleted', 'update', 'stage_start', 'stage_edit', 'password_set', 'purge', 'cancel', 'credit',
  'stage_done', 'step_pay_edit', 'convert_step',
  // sql/166: old jobs a person linked to a patient.
  'link_jobs',
  // sql/173: the clinic set up by provisioning, and its owner claim.
  'setup', 'claim',
  // sql/175: treatment plans (presenting now; a new version, cancelling and accepting later).
  'plan_present', 'plan_version', 'plan_cancel', 'plan_accept',
  // sql/187: a pay rate added, changed or removed (one person's own, or the clinic's table).
  'pay_rate',
  // sql/194: an accepted plan's schedule changed (what is not invoiced yet).
  'plan_schedule',
  // sql/196: kiosk mode or an idle Accept screen unlocked, with whose PIN (or password).
  'pin_unlock',
  // sql/199: an owner or admin gave a package discount above the clinic's cap, with a reason.
  'plan_discount_over',
  // sql/202: a plan shown on a second screen by QR code: made, opened on a device, an option chosen there, ended.
  'plan_screen',
] as const

export function actionLabel(a: string): string {
  return ({
    view: t('audit.view'), download: t('audit.download'), upload: t('audit.upload'), share: t('audit.share'),
    unshare: t('audit.unshare'), stage_move: t('audit.stageMove'), partnership: t('audit.partnership'),
    export: t('audit.export'), question: t('audit.question'),
    delete: t('audit.delete'), restore: t('audit.restore'), stock_override: t('audit.stockOverride'),
    mfa_added: t('audit.mfaAdded'), mfa_removed: t('audit.mfaRemoved'), mfa_reset: t('audit.mfaReset'),
    account_deleted: t('audit.accountDeleted'),
    password_set: t('audit.passwordSet'),
    purge: t('audit.purge'),
    cancel: t('audit.cancel'),
    credit: t('audit.credit'),
    create: t('audit.create'), edit: t('audit.edit'), permission: t('audit.permission'), file_deleted: t('audit.fileDeleted'),
    update: t('audit.update'), stage_start: t('audit.stageStart'), stage_edit: t('audit.stageEdit'),
    stage_done: t('audit.stageDone'), step_pay_edit: t('audit.stepPayEdit'), convert_step: t('audit.convertStep'),
    link_jobs: t('audit.linkJobs'),
    setup: t('audit.setup'), claim: t('audit.claim'),
    plan_present: t('audit.planPresent'), plan_version: t('audit.planVersion'),
    plan_cancel: t('audit.planCancel'), plan_accept: t('audit.planAccept'),
    pay_rate: t('audit.payRate'),
    plan_schedule: t('audit.planSchedule'),
    pin_unlock: t('audit.pinUnlock'),
    plan_discount_over: t('audit.discountOver'),
    plan_screen: t('audit.planScreen'),
  } as Record<string, string>)[a] ?? a
}

/** The CSV exports (sql/106), by the name the screen gives them. */
export function exportKindLabel(kind: string): string {
  return ({
    audit_log: t('audit.csvAuditLog'), jobs: t('audit.csvJobs'), customers: t('audit.csvCustomers'),
    invoices: t('audit.csvInvoices'), patient_contacts: t('audit.csvPatientContacts'), payouts: t('audit.csvPayouts'),
    payout_lines: t('audit.csvPayoutLines'), revision_repricing: t('audit.csvRevisionRepricing'),
    treatment_plan_pdf: t('audit.pdfTreatmentPlan'), step_durations: t('audit.csvStepDurations'),
  } as Record<string, string>)[kind] ?? kind
}

/** A recorded export's filters, short: "Stage: print · Search". */
export function filtersText(filters: unknown): string {
  if (!filters || typeof filters !== 'object') return ''
  const label = (k: string): string => ({
    search: t('audit.fSearch'), stage: t('audit.fStage'), period: t('audit.fPeriod'), workTypes: t('audit.fWorkTypes'),
    pay: t('audit.fPay'), revisions: t('audit.fRevisions'), debtors: t('audit.fDebtors'), archived: t('audit.fArchived'),
    status: t('audit.fStatus'), person: t('audit.who'), action: t('audit.action'), jobCode: t('audit.jobCode'),
    from: t('audit.from'), to: t('audit.to'),
  } as Record<string, string>)[k] ?? k
  return Object.entries(filters as Record<string, unknown>).map(([k, v]) => {
    if (v === true) return label(k)
    const value = Array.isArray(v) ? v.join(', ') : k === 'action' ? actionLabel(String(v)) : String(v)
    return `${label(k)}: ${value}`
  }).join(' · ')
}

// ── Edits (sql/114) ─────────────────────────────────────────────────────────

/** The fields an edit names: jobs, work items, remakes, patients and the tooth chart (audit_field_rules). */
const FIELD_LABELS: Record<string, MessageKey> = {
  too: 'auditField.workType', materjal: 'auditField.material', varv: 'auditField.shade', kondivarv: 'auditField.stumpShade',
  masina: 'auditField.machine', hambad: 'auditField.teeth', kiirtoo: 'auditField.rush', mudel: 'auditField.model',
  materjali_yhikud: 'auditField.materialUnits', assigned_to: 'auditField.technician', designed_by: 'auditField.designer',
  kuupaev: 'auditField.received', valmis_aeg: 'auditField.deadline', valmis_kuupaev: 'auditField.finished',
  delivery_status: 'auditField.delivery', delivered_at: 'auditField.delivered', customer_id: 'auditField.client',
  patient_id: 'auditField.patient', hind: 'auditField.price', disain_hind: 'auditField.designPrice', makstud: 'auditField.paid',
  makse_kuupaev: 'auditField.paymentDate', extras: 'auditField.extras', kulu_yle: 'auditField.costOverrides',
  rev_hambad: 'auditField.remakeTeeth', rev_varv: 'auditField.remakeShade', uus_valmis: 'auditField.newDeadline',
  status: 'auditField.stage', patsient: 'auditField.patientName', kirjeldus: 'auditField.description',
  muudatused: 'auditField.changeNotes', customer_ref: 'auditField.clientReference', print_id: 'auditField.printId',
  disain_id: 'auditField.designId', mudel_id: 'auditField.modelId', extra_costs: 'auditField.extraCosts',
  markused: 'auditField.notes',
  // a work item
  bridge: 'auditField.bridge', implantaadid: 'auditField.implants', kruvi: 'auditField.abutment',
  kruvid: 'auditField.abutmentsPerTooth', disain_hambad: 'auditField.designedTeeth', note: 'auditField.note',
  // a shared framework (docs/PLAN-FRAMEWORK.md §8.6): its `framework.on` changed
  framework: 'auditField.framework',
  // a remake
  reasons: 'auditField.reasons', reason: 'auditField.reasons', purunenud_hambad: 'auditField.brokenTeeth',
  deadline: 'auditField.deadline', price: 'auditField.price', taspidev: 'auditField.billable',
  uusi_tarvikuid: 'auditField.newParts',
  // a patient
  nimi: 'auditField.name', synniaeg: 'auditField.birthDate', telefon: 'auditField.phone', email: 'auditField.email',
  arst: 'auditField.doctor', kliinik: 'auditField.referringClinic', ravikaart: 'auditField.medicalCard',
  allergiad: 'auditField.allergies', eelistused: 'auditField.preferences', lougad: 'auditField.jaws',
  markmed: 'auditField.notes', varvi_eelistus: 'auditField.shadePreference', lougaliiges: 'auditField.jawJoint',
  turundusnousolek: 'auditField.marketingConsent', nousoleku_aeg: 'auditField.consentTime',
  // the health notes (sql/179)
  checked_at: 'auditField.healthChecked',
  // the patient's sex, language and preferred doctor; anticoagulants and smoker (sql/181)
  sex: 'auditField.sex', language: 'auditField.language', preferred_doctor_id: 'auditField.preferredDoctor',
  natural_shade: 'auditField.naturalShade',
  anticoagulants: 'auditField.anticoagulants', anticoagulants_note: 'auditField.anticoagulantsNote', smoker: 'auditField.smoker',
  // the tooth chart
  staatus: 'auditField.toothStatus', markus: 'auditField.note',
}

const fieldLabel = (k: string): string => (FIELD_LABELS[k] ? t(FIELD_LABELS[k]) : k)

const MEMBER_FIELDS = new Set(['assigned_to', 'designed_by', 'preferred_doctor_id'])
const BOOLEAN_FIELDS = new Set(['kiirtoo', 'mudel', 'makstud', 'bridge', 'taspidev'])
const ISO_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

const CODE_LABELS: Record<string, Record<string, MessageKey>> = {
  turundusnousolek: { jah: 'patient.allowed', ei: 'patient.declined', kysimata: 'patient.notAsked' },
  staatus: { ravi: 'audit.toothTreatment', puudub: 'audit.toothMissing', terve: 'audit.toothHealthy' },
}

const PERMISSION_LABELS: Record<string, MessageKey> = {
  'jobs.read': 'usePermissions.viewJobs', 'jobs.write': 'usePermissions.editJobs', 'jobs.delete': 'usePermissions.deleteJobs',
  'patients.read': 'usePermissions.viewPatients', 'patients.write': 'usePermissions.editPatients',
  'visits.read': 'usePermissions.viewVisits', 'visits.write': 'usePermissions.manageVisits',
  'stats.read': 'usePermissions.viewStatistics', 'payments.read': 'usePermissions.viewPayments',
  'payments.write': 'usePermissions.managePayments', 'settings.read': 'usePermissions.viewSettings',
  'pipeline.write': 'usePermissions.editStages', 'payroll.manage': 'usePermissions.managePayroll',
  'stock.read': 'usePermissions.viewStock', 'stock.write': 'usePermissions.manageStock',
  'updates.install': 'usePermissions.installUpdates',
  // sql/161: "Give access" to one job (a mention of someone who could not see it).
  job_access: 'audit.jobAccess',
  'network.orders': 'usePermissions.networkOrders',
  'patients.health': 'usePermissions.healthNotes',
}

const ROLE_LABELS: Record<string, MessageKey> = {
  owner: 'audit.roleOwner', admin: 'audit.roleAdmin', doctor: 'audit.roleDoctor', technician: 'audit.roleTechnician',
  assistant: 'audit.roleAssistant', worker: 'audit.roleTechnician',
}

const FILE_TYPE_LABELS: Record<string, MessageKey> = {
  scan: 'files.typeScan', photo: 'files.typePhoto', xray: 'files.typeXray', print: 'files.typePrint',
  design: 'files.typeDesign', other: 'files.typeOther',
}

const label = (labels: Record<string, MessageKey>, v: string): string => (labels[v] ? t(labels[v]) : v)

/** A file of the patient, not of a job (sql/183): its kind, never its name. */
const PATIENT_FILE_LABELS: Record<string, MessageKey> = {
  xray: 'patients.fileKindXray', opg: 'patients.fileKindOpg', photo: 'patients.fileKindPhoto',
  consent: 'patients.fileKindConsent', other: 'patients.fileKindOther',
}

/** The names an entry stored when it was written (sql/115) win over today's lists. */
function namesFor(e: AuditEntry, names: Names): Names {
  const stored = e.detail?.names
  if (!stored || typeof stored !== 'object') return names
  return new Map([...names, ...Object.entries(stored as Record<string, string>)])
}

/** A patient as the log names them: by id, never by name. */
export const patientShort = (id: string): string => t('audit.patientShort', { id: id.slice(0, 8) })

function valueText(field: string, v: unknown, names: Names): string {
  const s = v === null || v === undefined ? '' : String(v)
  if (MEMBER_FIELDS.has(field)) return s === 'job' ? t('audit.asOnJob') : s === '' ? t('audit.nobody') : names.get(s) ?? t('audit.formerMember')
  if (BOOLEAN_FIELDS.has(field)) return s === 'true' ? t('audit.yes') : t('audit.no')
  if (field === 'staatus' && s === '') return t('audit.toothUnmarked')
  if (s === '') return '—'
  if (field === 'customer_id') return names.get(s) ?? t('audit.formerClient')
  if (field === 'patient_id') return patientShort(s)
  if (CODE_LABELS[field]) return label(CODE_LABELS[field], s)
  if (ISO_TIME.test(s)) return format(new Date(s), 'd MMM yyyy HH:mm', { locale: dateLocale })
  return s
}

type Item = { item?: string; remake?: number; change?: string; changes?: Record<string, unknown> }

/** One work item or remake: "Added: Kroon 22", "Remake 1: Teeth 11 → 11,12". */
function listText(list: unknown, names: Names): string[] {
  if (!Array.isArray(list)) return []
  return (list as Item[]).map(x => {
    const name = typeof x.remake === 'number' ? t('audit.remake', { n: x.remake }) : String(x.item ?? '')
    if (x.change === 'added') return t('audit.added', { item: name })
    if (x.change === 'removed') return t('audit.removed', { item: name })
    return `${name}: ${changesText(x.changes, names).join(', ')}`
  })
}

/** The changes of one row or element, each as "Field old → new" or "Field changed". */
function changesText(changes: unknown, names: Names): string[] {
  if (!changes || typeof changes !== 'object') return []
  return Object.entries(changes as Record<string, unknown>).flatMap(([k, v]) => {
    if (k === 'unreadable') return [t('audit.unreadable')]
    if (k === 'work_items') return listText(v, names)
    if (v === 'changed') return [t('audit.fieldChanged', { field: fieldLabel(k) })]
    if (v === 'added') return [t('audit.noteAdded')]
    if (v && typeof v === 'object' && 'new' in v) {
      const { old, new: now } = v as { old: unknown; new: unknown }
      return [`${fieldLabel(k)} ${valueText(k, old, names)} → ${valueText(k, now, names)}`]
    }
    return [fieldLabel(k)]
  })
}

function editText(d: Record<string, unknown>, names: Names): string {
  if (d.unreadable) return t('audit.unreadable')
  const parts = [...changesText(d.changes, names), ...listText(d.work_items, names), ...listText(d.remakes, names)]
  return typeof d.tooth === 'number' ? `${t('audit.tooth', { n: d.tooth })}: ${parts.join(', ')}` : parts.join(' · ')
}

function permissionText(d: Record<string, unknown>): string {
  const list = (v: unknown) => (Array.isArray(v) ? v.map(p => label(PERMISSION_LABELS, String(p))).join(', ') : '')
  const role = d.role as { old?: string; new?: string } | undefined
  return [
    Array.isArray(d.granted) && d.granted.length ? t('audit.granted', { list: list(d.granted) }) : '',
    Array.isArray(d.removed) && d.removed.length ? t('audit.revoked', { list: list(d.removed) }) : '',
    role ? t('audit.roleChange', { old: label(ROLE_LABELS, String(role.old ?? '')), new: label(ROLE_LABELS, String(role.new ?? '')) }) : '',
  ].filter(Boolean).join(' · ')
}

/** An update of this clinic's Wivo (sql/119): an install, the list's freshness, or a key. */
function updateText(d: Record<string, unknown>): string {
  const how = ({ manual: t('audit.updateByHand'), automatic: t('audit.updateAutomatic'), setup: t('audit.updateAtSetup') } as Record<string, string>)[String(d.mode ?? '')] ?? ''
  const reason = String(d.reason ?? '')
  switch (d.kind) {
    case 'installed': return [`${d.from ?? '—'} → ${d.to ?? ''}`, how].filter(Boolean).join(' · ')
    case 'failed': return t('audit.updateFailed', { reason })
    case 'refused': return t('audit.updateRefused', { reason })
    case 'stale': return d.expired
      ? t('audit.updateStale', { date: format(new Date(String(d.expired)), 'd MMM yyyy HH:mm', { locale: dateLocale }) })
      : t('audit.updateStaleNever')
    case 'fresh': return t('audit.updateFresh')
    case 'key_accepted': return t('audit.updateKeyAccepted', { key: String(d.key_id ?? '') })
    case 'key_revoked': return t('audit.updateKeyRevoked', { key: String(d.key_id ?? '') })
    default: return ''
  }
}

/** The clinic set up by provisioning (sql/173): its name, and until when its owner claim code works. */
function setupText(d: Record<string, unknown>): string {
  if (d.step !== 'clinic') return ''
  const until = typeof d.claim_expires === 'string' ? format(new Date(d.claim_expires), 'd MMM yyyy', { locale: dateLocale }) : ''
  return t('audit.setupDetail', { name: String(d.name ?? ''), date: until })
}

/** One attempt at the owner claim (sql/173): only its result, never a code or an address. */
function claimText(d: Record<string, unknown>): string {
  switch (d.result) {
    case 'claimed': return t('audit.claimClaimed')
    case 'wrong_code': return typeof d.locked_until === 'string'
      ? t('audit.claimWrongLocked', { time: format(new Date(d.locked_until), 'd MMM yyyy HH:mm', { locale: dateLocale }) })
      : t('audit.claimWrong')
    case 'locked': return t('audit.claimLocked')
    case 'expired': return t('audit.claimExpired')
    case 'owned': return t('audit.claimOwned')
    case 'failed': return d.reason === 'email_taken' ? t('audit.claimFailedEmail') : t('audit.claimFailed')
    default: return ''
  }
}

/** A change to a job's own stages (sql/123): which stage, and what. */
function stageEditText(d: Record<string, unknown>): string {
  const stage = String(d.stage ?? '')
  switch (d.change) {
    case 'people': return t('audit.stageEditPeople', { stage })
    case 'skipped': return t('audit.stageEditSkipped', { stage })
    case 'unskipped': return t('audit.stageEditUnskipped', { stage })
    case 'added': return t('audit.stageEditAdded', { stage })
    // sql/162: Undo done.
    case 'undone': return t('audit.stageEditUndone', { stage })
    // sql/159: Edit flow saved the job's whole flow at once.
    case 'flow': return t('audit.stageEditFlow', { n: Number(d.nodes ?? 0) })
    // sql/190: the steps' due dates.
    case 'due': return t('audit.stageEditDue', { n: Number(d.nodes ?? 0) })
    default: return stage
  }
}

// ── Pay rates (sql/187) ─────────────────────────────────────────────────────

/** A step by its name on this clinic's pipeline (`stage:<key>` in Names), else its key. */
const stageText = (key: unknown, names: Names): string => {
  const k = String(key ?? '')
  return names.get(`stage:${k}`) ?? k
}

const money = (n: number): string => n.toFixed(2).replace(/\.00$/, '')

/** "8 €/tooth": as the pay rates table says it. */
function rateAmountText(amount: unknown, unit: unknown): string {
  const a = money(Number(amount ?? 0))
  switch (unit) {
    case 'tooth': return t('payWords.cellTooth', { amount: a })
    case 'implant': return t('payWords.cellImplant', { amount: a })
    case 'item': return t('payWords.cellItem', { amount: a })
    default: return t('payWords.cellJob', { amount: a })
  }
}

/**
 * One pay rate added, changed or removed: "Added: Design · Crown · 10 €/tooth",
 * "Changed: Milling · all work types · 8 €/tooth → 9.5 €/job". The amounts are
 * left out by the database for someone who does not manage payroll
 * (amount_hidden): then only the step and work type.
 */
function payRateText(d: Record<string, unknown>, names: Names): string {
  const type = d.work_type === null || d.work_type === undefined || d.work_type === '' ? t('audit.payRateAllTypes') : String(d.work_type)
  const parts = [stageText(d.stage, names), type]
  const changes = (d.changes && typeof d.changes === 'object' ? d.changes : {}) as Record<string, { old?: unknown; new?: unknown }>
  if (!d.amount_hidden) {
    if (d.change === 'edit' && (changes.amount || changes.unit)) {
      const oldAmount = changes.amount ? changes.amount.old : d.amount
      const oldUnit = changes.unit ? changes.unit.old : d.unit
      parts.push(`${rateAmountText(oldAmount, oldUnit)} → ${rateAmountText(d.amount, d.unit)}`)
    } else {
      parts.push(rateAmountText(d.amount, d.unit))
    }
  }
  if (changes.stage) parts.push(`${t('audit.payRateStep')} ${stageText(changes.stage.old, names)} → ${stageText(changes.stage.new, names)}`)
  if (changes.work_type) parts.push(`${t('auditField.workType')} ${String(changes.work_type.old ?? t('audit.payRateAllTypes'))} → ${String(changes.work_type.new ?? t('audit.payRateAllTypes'))}`)
  const line = parts.join(' · ')
  switch (d.change) {
    case 'add': return t('audit.payRateAdded', { rule: line })
    case 'remove': return t('audit.payRateRemoved', { rule: line })
    default: return t('audit.payRateChanged', { rule: line })
  }
}

/** The detail column. */
export function describeEntry(e: AuditEntry, names: Names = NO_NAMES): string {
  const d = e.detail ?? {}
  if (e.action === 'stage_move') return `${d.from ?? ''} → ${d.to ?? ''}`
  // sql/123: "I started", and a job's own stages changed.
  if (e.action === 'stage_start') return String(d.stage ?? '')
  // sql/155: a step marked done, a step pay line changed by hand, a work type made a step.
  if (e.action === 'stage_done') return String(d.stage ?? '')
  if (e.action === 'step_pay_edit') return `${String(d.stage ?? '')} · ${String(d.change ?? '')}`
  if (e.action === 'convert_step') return String(d.stage ?? '')
  if (e.action === 'link_jobs') return t('audit.linkJobsDetail', { n: Number(d.jobs ?? 0) })
  if (e.action === 'stage_edit') return stageEditText(d)
  if (e.action === 'partnership') return String(d.step ?? '')
  // A CSV export (sql/106): how many rows and with which filters.
  if (e.action === 'export' && typeof d.kind === 'string') {
    const f = filtersText(d.filters)
    return [t('audit.rows', { n: Number(d.rows ?? 0) }), f].filter(Boolean).join(' · ')
  }
  if (e.action === 'export') return t('audit.files', { n: Number(d.files ?? 0) })
  // Two-factor sign-in (sql/097): whose, which authenticator, why.
  if (e.action === 'mfa_added') return String(d.name ?? '')
  if (e.action === 'mfa_removed') return t('audit.mfaRemovedDetail', { name: String(d.name ?? ''), how: d.how === 'password' ? t('audit.byPassword') : t('audit.byCode') })
  if (e.action === 'mfa_reset') return t('audit.mfaResetDetail', { who: String(d.target_name ?? ''), reason: String(d.reason ?? '') })
  // An account deleted for good (sql/110): whose.
  if (e.action === 'account_deleted') return String(d.target_name ?? '')
  // A password set by the owner (sql/135): whose, and that they were signed out.
  if (e.action === 'password_set') return d.signed_out ? t('audit.passwordSetDetail', { who: String(d.target_name ?? '') }) : String(d.target_name ?? '')
  // sql/114: edits, permissions, a deleted file.
  if (e.action === 'edit') return editText(d, namesFor(e, names))
  if (e.action === 'permission') return permissionText(d)
  // sql/183: a file of the patient added, downloaded or deleted (under the patient): what it is.
  if (['upload', 'download', 'file_deleted'].includes(e.action) && typeof d.patient_file === 'string') return label(PATIENT_FILE_LABELS, String(d.kind ?? ''))
  if (e.action === 'file_deleted') return t('audit.fileDeletedDetail', { type: label(FILE_TYPE_LABELS, String(d.type ?? '')), version: Number(d.version ?? 0) })
  if (e.action === 'update') return updateText(d)
  if (e.action === 'setup') return setupText(d)
  if (e.action === 'claim') return claimText(d)
  if (e.action === 'pay_rate') return payRateText(d, names)
  // sql/196: kiosk mode or an idle Accept screen opened again: whose PIN (or password) it was.
  if (e.action === 'pin_unlock') {
    return t('audit.pinUnlockDetail', {
      why: d.why === 'accept' ? t('audit.pinUnlockAccept') : t('audit.pinUnlockKiosk'),
      name: String(d.person_name ?? ''),
      how: d.method === 'password' ? t('audit.byPassword') : t('audit.byPin'),
    })
  }
  if (e.action === 'plan_screen') {
    if (d.event === 'open') return t('audit.planScreenOpen', { device: String(d.agent ?? '') || '?' })
    if (d.event === 'choose') return t('audit.planScreenChoose')
    if (d.event === 'stop') return t('audit.planScreenStop', { n: Number(d.opens ?? 0) })
    return t('audit.planScreenStart')
  }
  if (e.action === 'plan_discount_over') {
    return t('audit.discountOverDetail', { label: String(d.label ?? ''), pct: Number(d.pct ?? 0), max: Number(d.max ?? 0), reason: String(d.reason ?? '') })
  }
  return ''
}

export const entryWhen = (e: AuditEntry): string => format(new Date(e.at), 'd MMM yyyy HH:mm:ss', { locale: dateLocale })
/** Who made it: their name as it was; someone whose name is gone, a former member; nobody signed in, the system. */
export const entryWho = (e: AuditEntry): string =>
  e.user_name || (e.user_id ? t('audit.formerMemberWho') : t('audit.system'))

/** The patient an entry is about, if any: their id. */
export const entryPatient = (e: AuditEntry): string | null => (e.object.startsWith('patient:') ? e.object.slice(8) : null)

/** What the entry is about: a job's code, a patient's short id, a member's name, an export. Never a raw id. */
export function entryWhat(e: AuditEntry, names: Names = NO_NAMES): string {
  if (e.job_code) return e.job_code
  // The treatment plan's PDF is recorded the same way (sql/176), as a PDF.
  if (e.object.startsWith('csv:')) return `${e.object.endsWith('_pdf') ? 'PDF' : 'CSV'}: ${exportKindLabel(e.object.slice(4))}`
  const patient = entryPatient(e)
  if (patient) return patientShort(patient)
  if (e.object.startsWith('user:')) return namesFor(e, names).get(e.object.slice(5)) ?? t('audit.formerMember')
  if (e.object === 'update:list') return t('audit.updateListObject')
  if (e.object === 'update:key') return t('audit.updateKeyObject')
  if (e.object.startsWith('update:')) return t('audit.updateObject', { version: e.object.slice(7) })
  if (e.object === 'setup') return t('audit.setupObject')
  if (e.object === 'claim') return t('audit.claimObject')
  // sql/187: a cell of the clinic's own pay table (one person's own rate is under 'user:').
  if (e.object === 'pay_rates') return t('audit.clinicPayRates')
  return e.object
}

// ── The patient's tooth chart: one entry per click, one row on screen ───────

export const isChartEntry = (e: AuditEntry): boolean =>
  e.action === 'edit' && e.object.startsWith('patient:') && typeof e.detail?.tooth === 'number'

export type AuditRow =
  | { kind: 'entry'; entry: AuditEntry }
  | { kind: 'chart'; entries: AuditEntry[] }
  | { kind: 'batch'; entries: AuditEntry[] }

/** A pay rate's bulk add or copy (sql/187): { kind, id, from, from_name }, or null. */
export function payBatchOf(e: AuditEntry): { kind: string; id: string; from?: string; from_name?: string } | null {
  if (e.action !== 'pay_rate') return null
  const b = e.detail?.batch as { kind?: unknown; id?: unknown; from?: unknown; from_name?: unknown } | undefined
  if (!b || typeof b !== 'object' || typeof b.id !== 'string' || typeof b.kind !== 'string') return null
  return {
    kind: b.kind, id: b.id,
    ...(typeof b.from === 'string' ? { from: b.from } : {}),
    ...(typeof b.from_name === 'string' ? { from_name: b.from_name } : {}),
  }
}

/**
 * Consecutive chart clicks by the same person on the same patient become one
 * row that expands; so do the rules of one bulk add or copy of pay rates
 * (the same batch). Only how they are shown: every entry stays as stored.
 */
export function groupRows(rows: AuditEntry[]): AuditRow[] {
  const out: AuditRow[] = []
  for (const e of rows) {
    const last = out[out.length - 1]
    const batch = payBatchOf(e)
    if (batch && last) {
      const first = last.kind === 'entry' ? last.entry : last.entries[0]
      if (last.kind !== 'chart' && payBatchOf(first)?.id === batch.id) {
        if (last.kind === 'batch') last.entries.push(e)
        else out[out.length - 1] = { kind: 'batch', entries: [last.entry, e] }
        continue
      }
    }
    if (isChartEntry(e) && last && (last.kind === 'chart' || (last.kind === 'entry' && isChartEntry(last.entry)))) {
      const first = last.kind === 'chart' ? last.entries[0] : last.entry
      if (first.object === e.object && first.user_name === e.user_name) {
        if (last.kind === 'chart') last.entries.push(e)
        else out[out.length - 1] = { kind: 'chart', entries: [last.entry, e] }
        continue
      }
    }
    out.push({ kind: 'entry', entry: e })
  }
  return out
}

/** A grouped row's line: "Tooth chart: 3 changes (16, 21, 22)". */
export function chartSummary(entries: AuditEntry[]): string {
  const teeth = [...new Set(entries.map(e => Number(e.detail.tooth)))].sort((a, b) => a - b)
  return t('audit.chartChanges', { n: entries.length, teeth: teeth.join(', ') })
}

/**
 * A grouped batch's line: "Added 6 rules (bulk)", "Copied 4 rules from Anna to
 * Mari, Jaan". The people copied to are the entries' own (their names as
 * stored), in the order first seen.
 */
export function batchSummary(entries: AuditEntry[], names: Names = NO_NAMES): string {
  const b = payBatchOf(entries[0])
  const n = entries.length
  if (b?.kind !== 'copy') return t('audit.payBatchBulk', { n })
  const to: string[] = []
  for (const e of entries) {
    const who = entryWhat(e, names)
    if (!to.includes(who)) to.push(who)
  }
  const from = b.from_name ?? (b.from ? names.get(b.from) : undefined)
  return from
    ? t('audit.payBatchCopyFrom', { n, from, to: to.join(', ') })
    : t('audit.payBatchCopy', { n, to: to.join(', ') })
}

export interface AuditFilters {
  userId: string
  action: string
  jobCode: string
  /** yyyy-MM-dd, this computer's day; both ends included. Empty: open. */
  from: string
  to: string
}

export const NO_FILTERS: AuditFilters = { userId: '', action: '', jobCode: '', from: '', to: '' }

/** A local day → the moment it starts. */
function dayStart(day: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null
}

/** The filters as audit_search takes them: from the start of the first day to the start of the day after the last. */
export function filterArgs(f: AuditFilters): Record<string, string | null> {
  const from = dayStart(f.from)
  const to = dayStart(f.to)
  if (to) to.setDate(to.getDate() + 1)
  return {
    p_user: f.userId || null,
    p_action: f.action || null,
    p_job_code: f.jobCode.trim() || null,
    p_from: from ? from.toISOString() : null,
    p_to: to ? to.toISOString() : null,
  }
}

/** Where the next page starts: after the last row of this one. */
export interface Cursor { at: string; id: number }
export const cursorAfter = (rows: AuditEntry[]): Cursor | null =>
  rows.length ? { at: rows[rows.length - 1].at, id: rows[rows.length - 1].id } : null

/** The CSV: the screen's columns, in its words; one line per entry, as stored. */
export function auditCsvColumns(names: Names = NO_NAMES): CsvColumn<AuditEntry>[] {
  return [
    { header: t('audit.when'), value: entryWhen },
    { header: t('audit.who'), value: entryWho },
    { header: t('audit.action'), value: e => actionLabel(e.action) },
    { header: t('audit.what'), value: e => entryWhat(e, names) },
    { header: t('audit.detail'), value: e => describeEntry(e, names) },
  ]
}

/** The most rows one CSV takes; above it the export says to narrow the search. */
export const CSV_MAX_ROWS = 10_000
