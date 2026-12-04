/**
 * Jobs at the scan visit (docs/PLAN-TREATMENT-PLAN.md 8.4, Q11): which of an
 * accepted plan's items start their lab work at a visit, how they group into
 * jobs, and what Add Job is opened with for each group. Pure: no React, no
 * database.
 *
 * - **One job per item,** except that items on connected teeth (the same
 *   tooth, or neighbours in the same jaw) made by the same maker (in-house,
 *   or the same partner) go together: the bridge 35-37 and the implant 36 are
 *   one job, as on the board. The doctor splits or joins them before going on.
 * - **Each job opens Add Job,** pre-filled: the item's case item (Add Job's
 *   own CaseItem, copied when the plan was built), the shade the doctor chose
 *   (a "Decide later" shade is left empty and REQUIRED there), the lab notes,
 *   the deadline (the working day before the fit visit, at 17:00), and the
 *   partner. Nothing is created here: the doctor confirms in Add Job, with
 *   its own checks.
 * - **The partner gets the work only:** the seed carries no price, no visit,
 *   no plan or option, no patient words. Add Job shares the job as always
 *   (share_job: partial, the identity check on the lab note).
 *
 * The doctor decides the treatment; Wivo only adds up prices and times.
 */
import type { CaseItem, CaseState } from '../case/types'
import { UPPER, LOWER, archOf, csv, parseTeeth } from '../case/teeth'
import type { PlanMark } from '../portal/publicService'
import type { BoardStep, VisitBoard } from './visitBoard'
import { workingDayBefore } from './calendar'

/** What a plan item says about its lab work (the builder's ItemDraft carries all of it). */
export interface PlanJobItem {
  id: string
  teeth: readonly number[]
  made_by: 'in_house' | 'partner'
  partner_org: string | null
  case_item: CaseItem | null
  shade: string | null
  shade_later: boolean
  lab_note: string | null
  /** How the map draws it (the price list's `marks`): a planned implant folds into the work over it. */
  mark?: PlanMark
}

/** Who makes an item: in-house, or one partner. Items of different makers are never one job by default. */
export const makerOf = (i: Pick<PlanJobItem, 'made_by' | 'partner_org'>): string =>
  i.made_by === 'partner' ? `partner:${i.partner_org ?? ''}` : 'in_house'

const stepsOf = (board: VisitBoard, itemId: string): BoardStep[] =>
  board.steps.filter(s => s.itemId === itemId).sort((a, b) => a.stepNo - b.stepNo)

/**
 * The item's step at this visit where its lab work starts (the job is made
 * there): the last visit before the FIRST visit that waits for the lab; with
 * no lab wait, its first scan. Null: none here.
 */
export function jobStartStep(board: VisitBoard, itemId: string, visitId: string): BoardStep | null {
  const steps = stepsOf(board, itemId)
  const firstLab = steps.findIndex(s => s.waitLab)
  const start = firstLab > 0 ? steps[firstLab - 1] : firstLab < 0 ? steps.find(s => s.kind === 'scan') : undefined
  return start && start.visitId === visitId ? start : null
}

/** The items whose lab work starts at this visit: Add Job's case item, and a start step here. In the plan's order. */
export function jobItemsAt(board: VisitBoard, items: readonly PlanJobItem[], visitId: string): PlanJobItem[] {
  return items.filter(i => i.case_item && jobStartStep(board, i.id, visitId))
}

/** Two teeth side by side in the same jaw (11 and 21 too). */
export function neighbours(a: number, b: number): boolean {
  if (archOf(a) !== archOf(b)) return false
  const row: readonly number[] = archOf(a) === 'upper' ? UPPER : LOWER
  const ia = row.indexOf(a)
  const ib = row.indexOf(b)
  return ia >= 0 && ib >= 0 && Math.abs(ia - ib) === 1
}

/** The same tooth, or neighbours. */
export function connectedTeeth(a: readonly number[], b: readonly number[]): boolean {
  return a.some(x => b.some(y => x === y || neighbours(x, y)))
}

/** The default jobs (Q11): one per item, joined for connected teeth with the same maker. Item ids, in the plan's order. */
export function defaultJobGroups(items: readonly PlanJobItem[]): string[][] {
  const parent = items.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])))
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      if (makerOf(items[i]) === makerOf(items[j]) && connectedTeeth(items[i].teeth, items[j].teeth)) parent[find(j)] = find(i)
    }
  }
  const groups = new Map<number, string[]>()
  items.forEach((item, i) => {
    const root = find(i)
    groups.set(root, [...(groups.get(root) ?? []), item.id])
  })
  return [...groups.values()]
}

/** Can these groups be one job? Only work of one maker: a job is shared with one partner, or none. */
export function canJoinJobs(items: readonly PlanJobItem[], groups: readonly (readonly string[])[]): boolean {
  const ids = new Set(groups.flat())
  const makers = new Set(items.filter(i => ids.has(i.id)).map(makerOf))
  return groups.length > 1 && makers.size === 1
}

/** The groups at these positions joined into the first of them; the rest keep their order. */
export function joinJobGroups(groups: readonly string[][], at: readonly number[]): string[][] {
  const picked = [...new Set(at)].filter(i => i >= 0 && i < groups.length).sort((a, b) => a - b)
  if (picked.length < 2) return groups.map(g => [...g])
  const joined = picked.flatMap(i => groups[i])
  return groups.flatMap((g, i) => (i === picked[0] ? [joined] : picked.includes(i) ? [] : [[...g]]))
}

/** A group split into one job per item, where it was. */
export function splitJobGroup(groups: readonly string[][], at: number): string[][] {
  return groups.flatMap((g, i) => (i === at ? g.map(id => [id]) : [[...g]]))
}

/** What Add Job is opened with for one group. */
export interface PlanJobSeed {
  /** The same group of the same visit of the same plan: Add Job resumes its own draft of it. */
  key: string
  /** The steps the job's id is written to (link_plan_job): each item's start step and every step after it. */
  stepIds: string[]
  /** Add Job's case: the items' case items, a planned implant folded into the work over it. */
  case: CaseState
  /** Case items whose shade was left for later: Add Job asks for it. */
  requireShade: string[]
  /** 'YYYY-MM-DD': the earliest fit visit less the buffer's working days (1: the working day before); null without a fit visit. */
  deadline: string | null
  /** 'HH:MM' with the deadline. */
  time: string | null
  /** The doctor's notes for the lab, one per line (the job's description; checked when shared). */
  description: string
  /** The partner who makes all of the group's work; null: in-house (or several makers). */
  partnerOrg: string | null
}

/**
 * Add Job's pre-fill for one group (8.4). `workTypes`: the clinic's work type
 * names; a case item whose type is not one of them is left without a type, so
 * Add Job asks for it rather than guessing.
 */
export function planJobSeed(a: {
  planId: string
  visitId: string
  board: VisitBoard
  items: readonly PlanJobItem[]
  group: readonly string[]
  closed: readonly string[]
  workTypes: readonly string[]
  /**
   * New ids for the job's case items, so the job (and a partner reading its
   * work items) carries no id of the plan. Without it the plan item's id is
   * kept (the list on screen, the tests).
   */
  newId?: () => string
  /** T5: the lab's buffer, working days before the first visit that waits for the lab (planLabBufferDays); 1 when not given. */
  bufferDays?: number
}): PlanJobSeed {
  const inGroup = new Set(a.group)
  const members = a.items.filter(i => inGroup.has(i.id))
  const dayOf = new Map(a.board.visits.map(v => [v.id, v.day]))
  const known = new Set(a.workTypes)
  const stepIds: string[] = []
  const fitDays: string[] = []
  for (const item of members) {
    const start = jobStartStep(a.board, item.id, a.visitId)
    if (!start) continue
    const later = stepsOf(a.board, item.id).filter(s => s.stepNo >= start.stepNo)
    stepIds.push(...later.map(s => s.id))
    const fit = later.find(s => s.stepNo > start.stepNo && s.visitId)
    const day = fit?.visitId ? dayOf.get(fit.visitId) : undefined
    if (day) fitDays.push(day)
  }

  let caseItems: CaseItem[] = []
  const requireShade: string[] = []
  for (const item of members) {
    if (!item.case_item) continue
    const { shade: oldShade, ...rest } = item.case_item
    const shade = !item.shade_later && item.shade?.trim() ? { ...(oldShade ?? {}), base: item.shade.trim() } : undefined
    const too = rest.too && known.has(rest.too) ? rest.too : ''
    caseItems.push({ ...rest, id: item.id, too, hambad: csv(item.teeth.length ? item.teeth : parseTeeth(rest.hambad)), ...(shade ? { shade } : {}) })
    if (item.shade_later) requireShade.push(item.id)
  }
  // A planned implant under other work of the group (the implant 36 under the bridge 35-37): one piece,
  // the bridge with 36 on an implant, as Add Job draws it.
  for (const item of members.filter(i => i.mark === 'implant')) {
    const own = caseItems.find(c => c.id === item.id)
    const host = caseItems.find(c => c.id !== item.id && members.find(m => m.id === c.id)?.mark !== 'implant'
      && item.teeth.every(t => parseTeeth(c.hambad).includes(t)))
    if (!own || !host) continue
    const implants = [...new Set([...parseTeeth(host.implantaadid), ...item.teeth])]
    caseItems = caseItems
      .filter(c => c.id !== item.id)
      .map(c => (c.id === host.id ? { ...c, implantaadid: csv(implants), ...(own.implantSpecs ? { implantSpecs: { ...own.implantSpecs, ...(c.implantSpecs ?? {}) } } : {}) } : c))
    const k = requireShade.indexOf(item.id)
    if (k >= 0) requireShade.splice(k, 1)
  }

  if (a.newId) {
    const fresh = new Map(caseItems.map(c => [c.id, a.newId!()]))
    caseItems = caseItems.map(c => ({ ...c, id: fresh.get(c.id)! }))
    requireShade.splice(0, requireShade.length, ...requireShade.map(id => fresh.get(id)!).filter(Boolean))
  }

  const closed = new Set(a.closed)
  const fit = fitDays.sort()[0]
  let deadline = fit ?? null
  for (let i = 0; deadline && i < Math.max(Math.round(a.bufferDays ?? 1), 0); i++) deadline = workingDayBefore(deadline, closed)
  const notes = [...new Set(members.map(i => i.lab_note?.trim()).filter((s): s is string => !!s))]
  const partners = new Set(members.map(makerOf))
  const only = members[0]
  return {
    key: `plan:${a.planId}:${a.visitId}:${[...a.group].sort().join(',')}`,
    stepIds,
    case: { items: caseItems, missing: [] },
    requireShade,
    deadline,
    time: deadline ? '17:00' : null,
    description: notes.join('\n'),
    partnerOrg: partners.size === 1 && only?.made_by === 'partner' && only.partner_org ? only.partner_org : null,
  }
}

/** What a plan's job still needs before the lab can start (T5): a person, a due date, a shade; the material is shown too. */
export type PlanJobGap = 'person' | 'due' | 'shade' | 'material'

export function planJobGaps(job: { assigned_to?: string | null; valmis_aeg?: string | null; varv?: string | null; materjal?: string | null }): PlanJobGap[] {
  const out: PlanJobGap[] = []
  if (!job.assigned_to) out.push('person')
  if (!job.valmis_aeg) out.push('due')
  if (!job.varv?.trim()) out.push('shade')
  if (!job.materjal?.trim()) out.push('material')
  return out
}

/** "Needs setup" on the board and in the sidebar: until it has a person, a due date and a shade. */
export const planJobNeedsSetup = (job: Parameters<typeof planJobGaps>[0]): boolean =>
  planJobGaps(job).some(g => g !== 'material')
