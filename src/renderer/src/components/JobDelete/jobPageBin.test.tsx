/**
 * The job page's bin (the 2026 look, 03) asks before it deletes (Kevin,
 * 2026-12-14). The bin only opens "Delete this job?" (JobDeleteDialog,
 * sql/146); the job is deleted only from that dialog's own Delete button,
 * and an order from a Network client also needs a reason and its code typed.
 */
import { describe, it, expect, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { t } from '@/lib/i18n'
import type { DeleteCheck } from '@/lib/jobDelete'

vi.mock('../../lib/supabase', () => ({ supabase: { rpc: async () => ({ data: null, error: null }) } }))
const { JobDeleteDialog } = await import('./JobDeleteDialog')

const panel = readFileSync(join(__dirname, '../JobDetail/JobDetailPanel.tsx'), 'utf8')

function dialog(check: DeleteCheck, onConfirm = vi.fn(async () => {})) {
  const qc = new QueryClient()
  qc.setQueryData(['job-delete-check', 'j1'], check)
  const html = renderToStaticMarkup(
    <QueryClientProvider client={qc}><JobDeleteDialog jobId="j1" jobCode="TF-1" onConfirm={onConfirm} onClose={() => {}} /></QueryClientProvider>,
  )
  return { html, onConfirm }
}

const plain: DeleteCheck = { job_code: 'TF-1', order: null, invoice_lines: 0, payments: 0, pay_lines: 0, files: 0, blocked: null }

describe('the job page\'s bin asks before deleting', () => {
  it('every bin on the job page only opens the dialog', () => {
    const bins = [...panel.matchAll(/<button[^>]*?onClick=\{([^}]*\})?[^>]*aria-label=\{t\('jobDelete\.delete'\)\}/g)]
    expect(bins.length).toBeGreaterThanOrEqual(2)  // the job page's header and Edit job's
    for (const b of bins) expect(b[0]).toContain('onClick={() => setDeleteConfirm(true)}')
  })

  it('the job is deleted only from the dialog\'s confirmation', () => {
    // onDelete is called in one place, handleDelete, and handleDelete only goes to the dialog.
    expect(panel.match(/\bonDelete\(/g)).toHaveLength(1)
    expect(panel).toMatch(/async function handleDelete\(opts: \{[^}]*\}\) \{\s+if \(!job \|\| !onDelete\) return\s+await onDelete\(job\.id, opts\)/)
    const uses = [...panel.matchAll(/handleDelete\b/g)].length
    const asConfirm = [...panel.matchAll(/<JobDeleteDialog [^>]*onConfirm=\{handleDelete\}/g)].length
    expect(uses).toBe(asConfirm + 1)  // its definition, and the dialogs
  })

  it('the dialog asks: the question, what the job is tied to, Cancel and Delete; nothing is deleted by opening it', () => {
    const { html, onConfirm } = dialog(plain)
    expect(html).toContain('role="dialog"')
    expect(html).toContain(t('jobDelete.title', { code: 'TF-1' }))
    expect(html).toContain(t('jobDelete.plainText'))
    expect(html).toContain(t('confirm.cancel'))
    expect(html).toContain(t('jobDelete.delete'))
    expect(onConfirm).not.toHaveBeenCalled()
  })

  it('a Network client\'s order: Delete waits for a reason and the code typed', () => {
    const { html } = dialog({ ...plain, order: { id: 'o1', ref: 'R-1', client: 'Dentiks' } })
    expect(html).toContain(t('jobDelete.reasonForClient'))
    // The only button that can be disabled is the dialog's Delete.
    expect(html).toContain('<button type="button" disabled=""')
    expect(dialog(plain).html).not.toContain('disabled=""')
  })

  it('tied to an invoice or a payment: no Delete at all', () => {
    const { html } = dialog({ ...plain, invoice_lines: 1 })
    expect(html).toContain(t('jobDelete.blockedMoney'))
    expect(html).not.toContain('bg-rose-600 px-5')
  })
})
