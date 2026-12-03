/**
 * Edit job's work: Add Job's case editor (case/CaseBoard), the same board,
 * mouth map, item list, item fields and options (Kevin, 2026-12-02: "editing
 * looks and works exactly like adding").
 *
 * The case lives in the job page's edit (JobDetailPanel `caseWiz`, opened by
 * jobEdit.startCaseOf); the editor here keeps only what is about editing it
 * (Undo / Redo, the selection, the brush). Mounted again for each edit, so
 * Undo never reaches into a previous one.
 *
 * What only a new job has stays out: the steps it will go through and the
 * case flow. A job's steps change with Edit flow on the job page.
 *
 * The patient's history (caseHistory) as in Add Job: their other jobs,
 * entries and marks faded under the case, in each tooth's menu, and the
 * recorded facts (implant details, "Replace the existing crown?"). The job
 * being edited is left out. Nothing is marked missing here: the job's case
 * is what it says. A change of patient on the form takes the links to the
 * previous patient's jobs off the case.
 */
import { useEffect, useRef } from 'react'
import type { NewJobState } from '@shared/wizard'
import type { PriceBook } from '@shared/pricing/priceBook'
import { useWorkTypes, useEditorCatalog, useToothChart } from '@/stores/useSettings'
import { useCaseEditor } from '../NewJobWizard/case/useCaseEditor'
import { CaseBoard } from '../NewJobWizard/case/CaseBoard'
import type { JobFinish } from '../NewJobWizard/case/CasePanel'
import { useCaseHistory } from '../NewJobWizard/case/useCaseHistory'
import { stripReplaces } from '../NewJobWizard/case/caseHistory'
import { EMPTY_CASE } from '@shared/case'

export function JobCaseEditor({ state, patch, book, jobFinish, lockedTypes, patientId = null, jobId = null }: {
  state: NewJobState
  patch: (p: Partial<NewJobState>) => void
  /** Each item's price in Case details; left out without Payments (sql/102). */
  book?: PriceBook
  jobFinish: JobFinish
  /** The items the job opened with: their work type is chosen, a change of material keeps it. */
  lockedTypes: readonly string[]
  /** The patient the job's form links (patients.id): their history under the case. Null: none. */
  patientId?: string | null
  /** The job being edited: left out of its patient's history. */
  jobId?: string | null
}) {
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const toothChart = useToothChart()
  const history = useCaseHistory(patientId, { excludeJobId: jobId })
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart, lockedTypes, recorded: history?.facts ?? null })
  // Another patient picked on the form: the links to the previous patient's jobs go.
  const linked = useRef(patientId)
  useEffect(() => {
    if (linked.current === patientId) return
    linked.current = patientId
    const kase = state.case ?? EMPTY_CASE
    const out = stripReplaces(kase)
    if (out !== kase) editor.commit(out, [], false)
  }, [patientId, state.case, editor])
  return <CaseBoard editor={editor} catalog={catalog} types={types} book={book} jobFinish={jobFinish} history={history} />
}
