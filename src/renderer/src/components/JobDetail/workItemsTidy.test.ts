/**
 * The job page's work items and the wizard's case editor keep marks where they
 * belong (2.3.2): every job-page change goes through tidyItem, and every case
 * change keeps step 3's design split (the rules themselves: shared/case and
 * shared/wizard tests).
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8')

describe('marks stay with their teeth', () => {
  it('the job page runs every change through tidyItem', () => {
    const src = read('WorkItemsField.tsx')
    expect(src).toContain('const onChange = (items: WorkItem[]) => onChangeRaw(items.map(tidyItem))')
    expect(src).not.toMatch(/onChangeRaw\((?!items\.map\(tidyItem\))/)
  })

  it('the case editor keeps the design split on every change', () => {
    // Every commit goes through settleCase (inside settleEdit, which then settles the bars), which keeps the split
    // (and Edit job settles the case it opens with settleCase alone).
    const editor = read('../NewJobWizard/case/useCaseEditor.ts')
    expect(editor).toContain('return keepDesignSplit(prev, designByType, out)')
    expect(editor).toContain('return settleFrameworks(settleCase(prev, designByType, next))')
    expect(editor).toContain('const out = settleEdit(kase, state.designByType,')
  })
})
