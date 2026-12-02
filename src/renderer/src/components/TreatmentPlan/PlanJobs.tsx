/**
 * "Make jobs" at the scan visit of an accepted plan (docs/PLAN-TREATMENT-PLAN.md
 * 8.4, Q11): the lab work that starts at this visit, grouped into jobs (one
 * per item, joined for connected teeth with the same maker; the doctor splits
 * or joins), and for each group Add Job opened pre-filled (shared/plan
 * planJobSeed): the patient, the case from the plan's items, the shade (a
 * "Decide later" shade is required there), the deadline (the working day
 * before the fit visit, 17:00), the notes for the lab, the partner. Nothing
 * is made here: Add Job makes the job with its own checks, and after it is
 * made its id is written to the plan's steps (link_plan_job), so the visit
 * shows "-> Job ...".
 *
 * The partner gets the work only, as with any job: Add Job shares it partial
 * (share_job), the lab note through the identity check; the partner's price
 * is entered in the share as always. No plan price, visit or option leaves.
 */
import { useMemo, useState } from 'react'
import { AnimatePresence } from 'framer-motion'
import { AlertTriangle, ArrowRight, Combine, Hammer, Split, X } from 'lucide-react'
import { format, isValid, parseISO } from 'date-fns'
import { teethLabel } from '@shared/case'
import type { PublicService } from '@shared/portal/publicService'
import {
  canJoinJobs, defaultJobGroups, joinJobGroups, jobItemsAt, planJobSeed, splitJobGroup,
  type BoardVisit, type PlanJobSeed, type VisitBoard,
} from '@shared/plan'
import type { Job } from '../../types/job'
import type { Patient } from '../../types/patient'
import { useWorkTypes } from '@/stores/useSettings'
import { usePartnerOrgs, type ShareSpec } from '../../hooks/usePartners'
import { useLinkPlanJob } from '../../hooks/useTreatmentPlans'
import { NewJobWizard } from '../NewJobWizard/NewJobWizard'
import { readDraft } from '../NewJobWizard/state/draft'
import { isBlankDraft } from '../NewJobWizard/state/useNewJobWizard'
import { describeError } from '../Patients/errors'
import type { ItemDraft } from './planDraft'
import type { PlanStepRow } from './planBoardRows'
import { jobItemsOf, linkedJobs } from './planJobRows'
import { t, dateLocale } from '@/lib/i18n'

const dayLabel = (s: string | null): string => {
  const d = s ? parseISO(s) : null
  return d && isValid(d) ? format(d, 'EEE d MMM yyyy', { locale: dateLocale }) : ''
}

export interface JobLine { name: string; teeth: readonly number[]; material: string | null; shade: string | null; shadeLater: boolean }
export interface JobGroupView { lines: JobLine[]; maker: string; deadline: string | null; time: string | null; note: string | null }
export interface MadeJobView { code: string | null; lines: JobLine[] }

export interface PlanJobsListProps {
  visitSeq: number
  groups: JobGroupView[]
  made: MadeJobView[]
  /** Add Job holds another job's unfinished draft: it opens first. */
  otherDraft: boolean
  checked: ReadonlySet<number>
  /** The checked groups can be one job (one maker). */
  canJoin: boolean
  onCheck: (i: number) => void
  onJoin: () => void
  onSplit: (i: number) => void
  onOpen: (i: number) => void
  onClose: () => void
}

const lineText = (l: JobLine): string => [l.name, l.teeth.length ? teethLabel(l.teeth) : null, l.material].filter(Boolean).join(' · ')

/** The list of jobs to make at one visit, as the doctor sees it before Add Job. */
export function PlanJobsList(p: PlanJobsListProps) {
  const someChecked = p.checked.size > 1
  return (
    <section className="card space-y-3 p-3" aria-label={t('plan.makeJobsTitle', { n: p.visitSeq })} data-plan-jobs>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="min-w-0 flex-1 text-base font-bold text-ink">{t('plan.makeJobsTitle', { n: p.visitSeq })}</h3>
        {p.groups.length > 1 && (
          <button type="button" onClick={p.onJoin} disabled={!someChecked || !p.canJoin} className="btn-ghost border border-ink-faint/30 text-sm disabled:opacity-40" data-plan-jobs-join>
            <Combine size={14} /> {t('plan.joinJobs')}
          </button>
        )}
        <button type="button" onClick={p.onClose} className="btn-ghost text-sm" aria-label={t('plan.closeMakeJobs')} title={t('plan.closeMakeJobs')}><X size={15} /></button>
      </div>
      <p className="text-xs text-ink-muted">{t('plan.makeJobsNote')}</p>
      {someChecked && !p.canJoin && <p className="text-xs font-medium text-amber-800 dark:text-amber-200" data-plan-jobs-cannot-join>{t('plan.joinOneMaker')}</p>}
      {p.otherDraft && (
        <p className="flex items-start gap-1.5 rounded-lg border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900" data-plan-jobs-other-draft>
          <AlertTriangle size={13} className="mt-0.5 shrink-0" aria-hidden="true" /> {t('plan.otherDraft')}
        </p>
      )}
      {p.groups.length === 0 && p.made.length === 0 && <p className="text-sm text-ink-muted">{t('plan.noJobsHere')}</p>}
      <ol className="space-y-2">
        {p.groups.map((g, i) => (
          <li key={i} className="rounded-xl border border-ink-faint/25 p-3" data-plan-job-group={i + 1}>
            <div className="flex flex-wrap items-start gap-2">
              {p.groups.length > 1 && (
                <input type="checkbox" className="mt-1" checked={p.checked.has(i)} onChange={() => p.onCheck(i)} aria-label={t('plan.pickToJoin', { n: i + 1 })} />
              )}
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-bold text-ink">{t('plan.jobN', { n: i + 1 })} <span className="font-normal text-ink-muted">· {g.maker}</span></p>
                <ul className="space-y-0.5 text-sm text-ink">
                  {g.lines.map((l, k) => (
                    <li key={k}>
                      {lineText(l)}
                      {l.shadeLater
                        ? <span className="ml-1 text-xs font-semibold text-amber-800 dark:text-amber-200" data-plan-job-shade-later> · {t('plan.shadeDecideInAddJob')}</span>
                        : l.shade ? <span className="text-ink-muted"> · {t('plan.shadeIs', { shade: l.shade })}</span> : null}
                    </li>
                  ))}
                </ul>
                <p className="text-xs text-ink-muted" data-plan-job-deadline>
                  {g.deadline ? t('plan.jobDue', { day: dayLabel(g.deadline), time: g.time ?? '' }) : t('plan.jobNoFit')}
                </p>
                {g.note && <p className="break-words text-xs text-ink-muted">{t('plan.labNoteIs', { note: g.note })}</p>}
              </div>
              <div className="flex flex-col items-end gap-1.5">
                <button type="button" onClick={() => p.onOpen(i)} className="btn-primary text-sm" data-plan-job-open>
                  <Hammer size={14} /> {t('plan.openInAddJob')}
                </button>
                {g.lines.length > 1 && (
                  <button type="button" onClick={() => p.onSplit(i)} className="btn-ghost border border-ink-faint/30 text-xs" data-plan-job-split>
                    <Split size={13} /> {t('plan.splitJob')}
                  </button>
                )}
              </div>
            </div>
          </li>
        ))}
      </ol>
      {p.made.length > 0 && (
        <div className="space-y-1" data-plan-jobs-made>
          <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('plan.jobsMade')}</p>
          <ul className="space-y-0.5 text-sm text-ink">
            {p.made.map((m, i) => (
              <li key={i} className="flex flex-wrap items-center gap-1.5">
                <ArrowRight size={13} className="text-emerald-700" aria-hidden="true" />
                <span className="font-semibold">{m.code ? t('plan.toJob', { code: m.code }) : t('plan.toJobNoCode')}</span>
                <span className="text-ink-muted">{m.lines.map(lineText).join(', ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

/** What the doctor sees of one item in the list. */
const lineOf = (i: ItemDraft): JobLine => ({
  name: i.names.nimi ?? '', teeth: i.teeth, material: i.material_names?.nimi ?? null, shade: i.shade, shadeLater: i.shade_later,
})

/** The partner pre-filled in Add Job's share: lab work, partial as always; stages and the partner's price are the doctor's. */
export function shareFor(partnerOrg: string | null, partners: readonly { org_id: string; status: string; roles: ShareSpec['role'][] }[]): ShareSpec | undefined {
  const p = partnerOrg ? partners.find(x => x.org_id === partnerOrg && x.status === 'active') : undefined
  return p ? { partnerOrg: p.org_id, caseType: 'lab_work', role: p.roles[0] ?? 'design', stages: [], consent: false, partnerPrice: null } : undefined
}

/**
 * After Add Job made a job: its id is written to the group's steps, but only
 * when the job on screen was that group's (its seed key); a job made from
 * another draft that opened instead is not linked. A warning for the success
 * screen, or null.
 */
export async function linkAfterCreate(a: {
  seed: Pick<PlanJobSeed, 'key' | 'stepIds'> | null
  jobId: string
  seedKey: string | undefined
  link: (stepIds: string[]) => Promise<unknown>
}): Promise<string | null> {
  if (!a.seed || a.seedKey !== a.seed.key) return t('plan.jobNotFromPlan')
  try {
    await a.link(a.seed.stepIds)
    return null
  } catch (e) {
    return t('plan.jobLinkFailed', { reason: describeError(e) })
  }
}

/** The container: the groups, Add Job for one of them, and the link after it is made. */
export function PlanJobs({ patient, planId, visit, board, items, services, closed, stepRows, jobCodes, onClose }: {
  patient: Patient
  planId: string
  visit: BoardVisit
  board: VisitBoard
  items: readonly ItemDraft[]
  services: readonly PublicService[]
  closed: readonly string[]
  stepRows: readonly PlanStepRow[]
  jobCodes: ReadonlyMap<string, string>
  onClose: () => void
}) {
  const { types } = useWorkTypes()
  const { data: partners = [] } = usePartnerOrgs()
  const link = useLinkPlanJob()
  const jobItems = useMemo(() => jobItemsOf(items, services), [items, services])
  const here = useMemo(() => jobItemsAt(board, jobItems, visit.id), [board, jobItems, visit.id])
  const linked = linkedJobs(board, stepRows, here, visit.id)
  const [groupsState, setGroups] = useState<string[][]>(() => defaultJobGroups(here.filter(i => !linked.has(i.id))))
  // An item linked since (its job was just made) leaves its group.
  const groups = groupsState.map(g => g.filter(id => !linked.has(id))).filter(g => g.length > 0)
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [open, setOpen] = useState<PlanJobSeed | null>(null)
  const byId = new Map(items.map(i => [i.id, i]))

  const seedOf = (group: readonly string[], newId?: () => string): PlanJobSeed =>
    planJobSeed({ planId, visitId: visit.id, board, items: here, group, closed, workTypes: types.map(x => x.nimi), newId })
  const partnerName = (org: string | null): string => {
    const p = org ? partners.find(x => x.org_id === org) : undefined
    return p && p.status === 'active' ? p.name : t('plan.partnerNotConnected')
  }
  const views: JobGroupView[] = groups.map(g => {
    const seed = seedOf(g)
    const first = here.find(i => i.id === g[0])
    return {
      lines: g.map(id => byId.get(id)).filter((i): i is ItemDraft => !!i).map(lineOf),
      maker: first?.made_by === 'partner' ? t('plan.partnerNamed', { name: partnerName(first.partner_org) }) : t('plan.inHouse'),
      deadline: seed.deadline, time: seed.time, note: seed.description || null,
    }
  })
  const made: MadeJobView[] = [...new Set(linked.values())].map(job => ({
    code: jobCodes.get(job) || null,
    lines: [...linked].filter(([, j]) => j === job).map(([id]) => byId.get(id)).filter((i): i is ItemDraft => !!i).map(lineOf),
  }))
  const pickedGroups = [...checked].filter(i => i < groups.length).map(i => groups[i])
  const keys = new Set(groups.map(g => seedOf(g).key))
  const draft = readDraft()
  const otherDraft = !!draft && !isBlankDraft(draft.state) && !(draft.state.seedKey && keys.has(draft.state.seedKey))

  const afterCreate = (job: Job, seedKey: string | undefined): Promise<string | null> =>
    linkAfterCreate({ seed: open, jobId: job.id, seedKey, link: stepIds => link.mutateAsync({ stepIds, jobId: job.id, planId }) })

  return (
    <>
      <PlanJobsList visitSeq={visit.seq} groups={views} made={made} otherDraft={otherDraft} checked={checked}
        canJoin={canJoinJobs(here, pickedGroups)}
        onCheck={i => setChecked(c => { const n = new Set(c); if (n.has(i)) n.delete(i); else n.add(i); return n })}
        onJoin={() => { setGroups(joinJobGroups(groups, [...checked])); setChecked(new Set()) }}
        onSplit={i => { setGroups(splitJobGroup(groups, i)); setChecked(new Set()) }}
        onOpen={i => setOpen(seedOf(groups[i], () => crypto.randomUUID()))}
        onClose={onClose} />
      <AnimatePresence>
        {open && (
          <NewJobWizard
            open
            key={open.key}
            initialDate={open.deadline ? `${open.deadline}T${open.time ?? '17:00'}` : undefined}
            initialPatient={{ name: patient.nimi, patientId: patient.id }}
            initialCase={open.case}
            initialDescription={open.description}
            requireShade={open.requireShade}
            seedKey={open.key}
            initialShare={shareFor(open.partnerOrg, partners)}
            afterCreate={afterCreate}
            onClose={() => setOpen(null)}
            onCreated={() => setOpen(null)}
          />
        )}
      </AnimatePresence>
    </>
  )
}

