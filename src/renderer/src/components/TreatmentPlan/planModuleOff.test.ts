/**
 * With the treatment_plans licence module OFF (Dentiks, 2.5.0) nothing of the
 * plan side shows: the smile preview, the shade picker, the face images, a plan
 * screen, the plan PDF, the plan note on a job, the plan settings. Every entry
 * point and its gate; a new entry point that is not in this list is the one to
 * add here (the two lists at the bottom catch a new consumer).
 *
 * What stays on purpose: the patient's own data export (a patient's right to
 * their records does not depend on a licence: a switched-off module hides and
 * refuses writes, it never refuses a read, shared/permissions.ts).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(__dirname, '..', '..')
const read = (p: string): string => readFileSync(join(SRC, p), 'utf8')

describe('treatment_plans module off: every entry point is gated', () => {
  it('the patient card: panel, builder, header button, Show plan, Plan on tooth, and the builder itself, all behind planAccess (module + clinical + read)', () => {
    const profile = read('components/Patients/PatientProfile.tsx')
    expect(profile).toContain('const plans = usePlanAccess()')
    expect(profile).toContain('useShownPlan(patient.id, plans.on)')
    expect(profile).toContain('onNewPlan={plans.write ?')
    expect(profile).toContain('plan={plans.on ? shownPlan : null} onPlanTooth={plans.write ?')
    expect(profile).toMatch(/\{plans\.on && \(\s*<TreatmentPlansPanel/)
    expect(profile).toContain('{builder && plans.on && (')
    expect(read('components/TreatmentPlan/planAccess.ts')).toContain("a.moduleOn('treatment_plans') && a.clinical")
  })

  it('the natural shade picker (the VITA shade list) needs the module', () => {
    expect(read('components/Patients/NaturalShadeField.tsx')).toContain("!moduleOn('treatment_plans') ? null")
  })

  it('the plan note on a job, its link and the board\'s "from treatment plans" list need the module (usePlanJobs)', () => {
    const hook = read('hooks/useTreatmentPlans.ts')
    expect(hook).toContain("enabled: enabled && moduleOn('treatment_plans')")
  })

  it('the plan settings need the module: defaults, kiosk PIN, and the service editor\'s plan parts', () => {
    expect(read('components/Settings/PublicServicesSection.tsx')).toContain("{moduleOn('treatment_plans') && <PlanDefaults />}")
    expect(read('components/Settings/SecuritySection.tsx')).toContain("{moduleOn('treatment_plans') && <KioskPinSection />}")
    const editor = read('components/Settings/ServiceEditor.tsx')
    expect(editor).toContain("useLicense().moduleOn('treatment_plans')")
    expect(editor).toContain('{plansOn && <LabSection')
    expect(editor).toContain('{plansOn && <PlanPreviewPanel')
    expect(editor).toContain('{plansOn && <Switch id={fid(\'inPlans\')')
  })

  it('the smile, face images, second screen and plan PDF are reachable only from PlanBuilder, which only the gated profile mounts', () => {
    const fromBuilderOnly = ['SmilePanel', 'useSmileImages', 'SecondScreen', 'makePlanPdf', 'planPdfHtml', 'PlanOptions', 'PlanVisitsStep']
    const users = new Map<string, string[]>()
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) { walk(full); continue }
        if (!/\.tsx?$/.test(name) || /\.test\.|\/dev\//.test(full.replace(/\\/g, '/'))) continue
        const rel = relative(SRC, full).replace(/\\/g, '/')
        if (rel.startsWith('components/TreatmentPlan/') || rel.startsWith('dev/')) continue
        const text = readFileSync(full, 'utf8')
        for (const sym of fromBuilderOnly) if (new RegExp(`\\b${sym}\\b`).test(text) && /import[^;]*TreatmentPlan\//.test(text)) users.set(sym, [...(users.get(sym) ?? []), rel])
      }
    }
    walk(SRC)
    // Nothing outside the TreatmentPlan folder (and the dev previews) imports them.
    expect([...users.entries()]).toEqual([])
  })

  it('PlanBuilder is mounted in one place only, behind plans.on', () => {
    const mounts: string[] = []
    const walk = (dir: string): void => {
      for (const name of readdirSync(dir)) {
        const full = join(dir, name)
        if (statSync(full).isDirectory()) { walk(full); continue }
        const rel = relative(SRC, full).replace(/\\/g, '/')
        if (!/\.tsx$/.test(name) || /\.test\./.test(name) || rel.startsWith('dev/') || rel.startsWith('components/TreatmentPlan/')) continue
        if (/<PlanBuilder\b|<TreatmentPlansPanel\b/.test(readFileSync(full, 'utf8'))) mounts.push(rel)
      }
    }
    walk(SRC)
    expect(mounts).toEqual(['components/Patients/PatientProfile.tsx'])
  })

  it('the phone page /screen opens only with a code the PC made from the gated builder (no menu entry, no plan list)', () => {
    const page = read('mobile/PlanScreenPage.tsx')
    expect(page).toContain("useState<Phase>(fnUrl && token ? 'opening' : 'gone')")
    expect(read('components/TreatmentPlan/PlanBuilder.tsx')).toContain('onSecondScreen={canWrite ?')
  })
})
