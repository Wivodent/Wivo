/**
 * Kevin's second round of plan test findings (T1-T9, 2026-12-04), as the
 * screens' source and markup show them.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')

describe('T9: accepting needs no authenticator code', () => {
  it('the code dialog opens only when the clinic asks for one, or the database still does', () => {
    const s = src('PlanVisitsStep.tsx')
    expect(s).toContain('if (settings.planAcceptCode) setAsking(true)')
    expect(s).toContain("else await confirmed(false)")
    expect(s).toContain("hint === 'fresh_code_required') { setAsking(true); return }")
  })
  it('an idle Accept screen asks for a PIN (sql/196), cancelling with a payment for the code', () => {
    const s = src('PlanVisitsStep.tsx')
    expect(s).toContain("useIdle(settings.planIdlePinMin, stage === 'accept' && canEdit && !result)")
    expect(s).toContain('<PinUnlockDialog planId={draft.id} why="accept"')
    expect(s).toContain("setCancelCode(true)")
  })
})

describe('T1: the package discount field', () => {
  it('shows "max N %" and, only for the owner or an admin above it, the reason', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { DiscountField } = await import('./DiscountField')
    const { t } = await import('@/lib/i18n')
    const f = (pct: number, mayGoOver: boolean) => renderToStaticMarkup(<DiscountField pct={pct} reason={null} max={10} mayGoOver={mayGoOver} onChange={() => {}} />)
    expect(f(5, false)).toContain(t('plan.discountMaxShort', { n: 10 }))
    expect(f(5, true)).not.toContain('data-plan-discount-reason')
    expect(f(20, true)).toContain('data-plan-discount-reason')
    expect(f(20, false)).not.toContain('data-plan-discount-reason')
  })
  it('the builder lets only the owner or an admin go above, and asks for the reason before saving', () => {
    const s = src('PlanBuilder.tsx')
    expect(s).toContain('mayGoOver={perms.isOrgAdmin}')
    expect(s).toContain("t('plan.discountReasonMissing'")
    expect(src('PlanOptions.tsx')).toContain('mayGoOver={false}')
  })
})

describe('T3: after accepting, the way out', () => {
  it('"Done · back to patient" filled, the jobs and the schedule beside it, the fingerprint under Details', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { PlanAccept } = await import('./PlanAccept')
    const { t } = await import('@/lib/i18n')
    const html = renderToStaticMarkup(<PlanAccept optionLabel="A" total={100} payModeLabel="" visits={2} presented deposit={0} depositMoved={false}
      canPay={false} depositReceived={false} onDepositReceived={() => {}} method="kaart" onMethod={() => {}} agreed onAgreed={() => {}}
      problems={[]} busy={false} error={null} onAccept={() => {}}
      result={{ sha256: 'abc123', visits_booked: 2, deposit_invoice: null, deposit_number: null, deposit_paid: false, deposit_moved: false, payment_plan: null, old_visits: [] }}
      onDone={() => {}} onOpenJobs={() => {}} onReschedule={() => {}} />)
    expect(html).toMatch(/class="btn-primary"[^>]*data-plan-done/)
    expect(html).toContain(t('plan.doneBackToPatient'))
    expect(html).toMatch(/class="btn-secondary"[^>]*data-plan-open-jobs/)
    expect(html).toMatch(/class="btn-secondary"[^>]*data-plan-reschedule-open/)
    expect(html.indexOf('<details')).toBeLessThan(html.indexOf('abc123'))
  })
})

describe('T4: buttons on the navy page are found', () => {
  const files = ['PlanBuilder.tsx', 'PlanOptions.tsx', 'PlanVisitsStep.tsx', 'PlanVisits.tsx', 'PlanAccept.tsx', 'PlanJobs.tsx', 'PlanReschedule.tsx']
  it('no transparent button with a faint border anywhere in the plan screens', () => {
    for (const f of files) expect(src(f), f).not.toContain('btn-ghost border border-ink-faint/30')
  })
  it('the header bars (on the page): the primary filled for the page, the rest on-page buttons', () => {
    expect(src('PlanBuilder.tsx')).toMatch(/btn-page-primary[^"]*" data-plan-save/)
    expect(src('PlanVisitsStep.tsx')).toContain('className="btn-page-primary" data-plan-next-accept')
    expect(src('PlanVisitsStep.tsx')).toContain('className="btn-on-page-danger" data-plan-cancel')
    expect(src('PlanOptions.tsx')).toMatch(/btn-page-primary[^"]*" data-plan-show/)
    expect(src('PlanOptions.tsx')).toMatch(/btn-page-primary[^"]*" data-plan-continue/)
  })
  it('in Contrast the page primary is white with navy text', () => {
    const css = readFileSync(join(__dirname, '..', '..', 'styles', 'index.css'), 'utf8')
    expect(css).toMatch(/\[data-theme='lagoon'\]\) \.btn-page-primary \{\s*background-color: rgb\(255 255 255\);\s*color: rgb\(var\(--t-bg\)\)/)
  })
})

describe('T6 and T7: the item card', () => {
  const s = src('PlanBuilder.tsx')
  it('a service with no materials says where to add them; the maker and the shade are offered for every treatment', () => {
    expect(s).toContain("t('plan.noMaterials')")
    expect(s).toContain('const makes = !isBar && !!service && !isVisitService(service)')
    expect(s).toMatch(/\{makes && \(\s*<label[^>]*data-plan-maker>/)
    expect(s).toContain('const asksShade = whitening || (makes && (material ? material.toon : true))')
  })
  it('the lab cost line is the builder’s only: nothing of it in the patient’s view, the PDF or the snapshot', () => {
    expect(s).toContain('data-plan-lab-cost')
    for (const f of ['PlanOptions.tsx', 'planPdf.ts', 'shownPlan.ts']) expect(src(f), f).not.toMatch(/labCost|partnerUnit|lab-cost/i)
  })
})

describe('T5: the jobs of an accepted plan are made and not lost', () => {
  it('accepting makes the jobs (as Add Job would) and the Accept screen lists what each still needs, with "Set up now"', async () => {
    const s = src('PlanVisitsStep.tsx')
    expect(s).toContain('makeJobs.mutateAsync({')
    expect(s).toContain('bufferDays: settings.planLabBufferDays')
    const auto = src('planJobsAuto.ts')
    expect(auto).toContain('newJobStateFrom(')
    expect(auto).toContain('toJobInput(state,')
    expect(auto).toContain('link.mutateAsync({ stepIds: seed.stepIds')
    const { renderToStaticMarkup } = await import('react-dom/server')
    const { PlanAccept } = await import('./PlanAccept')
    const { t } = await import('@/lib/i18n')
    const html = renderToStaticMarkup(<PlanAccept optionLabel="A" total={100} payModeLabel="" visits={2} presented deposit={0} depositMoved={false}
      canPay={false} depositReceived={false} onDepositReceived={() => {}} method="kaart" onMethod={() => {}} agreed onAgreed={() => {}}
      problems={[]} busy={false} error={null} onAccept={() => {}}
      result={{ sha256: 'x', visits_booked: 2, deposit_invoice: null, deposit_number: null, deposit_paid: false, deposit_moved: false, payment_plan: null, old_visits: [] }}
      jobs={{ busy: false, failed: [], onSetUp: () => {}, rows: [
        { id: 'j1', code: 'R-12', work: 'Kroon 21,22', gaps: ['person', 'shade'] },
        { id: 'j2', code: 'R-13', work: 'Sild 35,36,37', gaps: [] },
      ] }} />)
    expect(html).toContain(t('plan.jobsMadeTitle', { n: 2 }))
    expect(html).toContain(t('plan.jobMissing', { what: `${t('plan.gapPerson')}, ${t('plan.gapShade')}` }))
    expect((html.match(/data-plan-setup-job/g) ?? []).length).toBe(1)
  })
  it('the board filters "From treatment plans · needs setup"; the sidebar counts them; the bell names the patient, the work and the due date', () => {
    const board = readFileSync(join(__dirname, '..', 'Board', 'Board.tsx'), 'utf8')
    expect(board).toContain("t('board.planJobsFilter')")
    expect(board).toContain('planJobNeedsSetup(j)')
    expect(readFileSync(join(__dirname, '..', 'Sidebar.tsx'), 'utf8')).toContain('data-sidebar-plan-jobs')
    expect(readFileSync(join(__dirname, '..', 'NotificationBell.tsx'), 'utf8')).toContain("n.kind === 'plan_job'")
    expect(readFileSync(join(__dirname, '..', 'JobDetail', 'JobDetailPanel.tsx'), 'utf8')).toContain("t('jobs.paidThroughPlan'")
  })
  it('"Paid by the patient through plan v2" is a link: the patient\'s page opens with that plan (Kevin 2026-12-04)', () => {
    const panel = readFileSync(join(__dirname, '..', 'JobDetail', 'JobDetailPanel.tsx'), 'utf8')
    expect(panel).toContain('onClick={() => onOpenPlan(link.patient_id, link.plan_id)} data-job-plan-link')
    expect(panel).toContain('onOpenPlan={onOpenPatient}')
    const app = readFileSync(join(__dirname, '..', '..', 'App.tsx'), 'utf8')
    expect(app).toContain('const openPatient = useCallback((patientId: string, planId?: string) => {')
    expect(app).toContain('focusPlanId={focusPlanId}')
    const view = readFileSync(join(__dirname, '..', 'Patients', 'PatientsView.tsx'), 'utf8')
    expect(view).toContain('openPlan={openPlan?.patientId === selected.id ? openPlan : null}')
    const profile = readFileSync(join(__dirname, '..', 'Patients', 'PatientProfile.tsx'), 'utf8')
    expect(profile).toMatch(/if \(!openPlan\) return\s*setBuilder\(\{ planId: openPlan\.planId \}\)/)
  })
})
