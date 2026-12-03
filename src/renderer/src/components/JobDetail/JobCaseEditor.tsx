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
 */
import type { NewJobState } from '@shared/wizard'
import type { PriceBook } from '@shared/pricing/priceBook'
import { useWorkTypes, useEditorCatalog, useToothChart } from '@/stores/useSettings'
import { useCaseEditor } from '../NewJobWizard/case/useCaseEditor'
import { CaseBoard } from '../NewJobWizard/case/CaseBoard'
import type { JobFinish } from '../NewJobWizard/case/CasePanel'

export function JobCaseEditor({ state, patch, book, jobFinish, lockedTypes }: {
  state: NewJobState
  patch: (p: Partial<NewJobState>) => void
  /** Each item's price in Case details; left out without Payments (sql/102). */
  book?: PriceBook
  jobFinish: JobFinish
  /** The items the job opened with: their work type is chosen, a change of material keeps it. */
  lockedTypes: readonly string[]
}) {
  const { types } = useWorkTypes()
  const catalog = useEditorCatalog()
  const toothChart = useToothChart()
  const editor = useCaseEditor({ state, patch, catalog, types, toothChart, lockedTypes })
  return <CaseBoard editor={editor} catalog={catalog} types={types} book={book} jobFinish={jobFinish} />
}
