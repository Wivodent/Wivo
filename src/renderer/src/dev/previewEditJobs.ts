/**
 * DEV ONLY: a job of every kind, as the database stores them, for Edit job's
 * round-trip tests (components/JobDetail/jobEdit.test.ts) and the job page
 * preview's Edit job screenshots (dev/jobPreview.tsx ?job=<kind>).
 *
 * Made up, in the shapes the app has written over the years: items from Add
 * Job's case editor (2.3.2 and later, with the catalog, the shade in three
 * parts, implant settings, options, item prices from a Network order,
 * missing teeth), items from the old Edit page (before 2.3.2: no
 * restoration, the material on the job, a bridge flag, implants as teeth, a
 * designer per item), and a job from before work items (the single `too` /
 * `hambad` / `materjal` / `varv` columns and the old single revision).
 */
import type { Job } from '@/types/job'

const at = (d: number) => new Date(Date.UTC(2026, 10, 20 + d, 8, 30)).toISOString()

const base = {
  kuupaev: '2026-11-24', created_at: at(0), updated_at: at(3),
  patient_id: null, customer_id: 'cust-oz', customer_ref: 'OZ-2041', order_source: 'person' as const, ordered_by: null, order_doctor: null,
  delivery_status: 'labor' as const, delivered_at: null,
  kirjeldus: null, print_id: null, disain_id: null, kondivarv: null,
  valmis_aeg: '2026-12-04T15:00:00.000Z', valmis_kuupaev: null, kiirtoo: false, mudel: false, mudel_id: null, printed_model: false,
  hind: 640, disain_hind: null, makstud: false, makse_kuupaev: null, assigned_to: 'p3', designed_by: 'p1',
  revisions: [], markused: [], extras: [], extra_costs: [], kulu_yle: {}, case_meta: null, template_id: null,
}

export type EditJobKind = 'single' | 'bridge' | 'implantBridge' | 'allOn4' | 'flow' | 'oldItems' | 'preItems' | 'framework' | 'oneBar'

export const EDIT_JOBS: Record<EditJobKind, Job> = {
  /** One crown from Add Job's case editor: catalog material, method, shade in three parts, an option, its price. */
  single: {
    ...base, id: 'job-single', job_code: 'TF-FO-261124-011', status: 'disain', patsient: 'Mari Tamm',
    too: 'Kroon', materjal: 'Ivoclar IPS e.max CAD', masina: 'Ceramill Motion 2', varv: 'A2', kondivarv: 'ND2', hambad: '11',
    kirjeldus: 'Glaze: Glossy', hind: 320,
    work_items: [{
      id: 'it-s1', too: 'Kroon', hambad: '11', restoration: 'crown', materialId: 'ivoclar-emax-cad', materjal: 'Ivoclar IPS e.max CAD',
      method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A2', incisal: 'A1', cervical: 'A3' }, designMode: 'copy',
      valikud: { kontakt: ['tugev'] }, hind: 320, note: 'Match 21',
    }],
  } as unknown as Job,

  /** A three-unit bridge and a crown, with the missing tooth marked (sql/157). */
  bridge: {
    ...base, id: 'job-bridge', job_code: 'TF-FO-261124-012', status: 'printimine', patsient: 'Jaan Kask',
    too: 'Sild', materjal: 'Kuraray Noritake KATANA Zirconia STML', masina: 'Ceramill Motion 2', varv: 'A3', hambad: '14,15,16,26', hind: 980,
    case_meta: { missing: [15, 46] },
    work_items: [
      { id: 'it-b1', too: 'Sild', hambad: '14,15,16', bridge: true, restoration: 'bridge', pontics: '15', connector: 'anatomic',
        materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML', method: 'milled', masina: 'Ceramill Motion 2',
        shade: { base: 'A3' }, hind: 750 },
      { id: 'it-b2', too: 'Kroon', hambad: '26', restoration: 'crown', materialId: 'ivoclar-emax-cad', materjal: 'Ivoclar IPS e.max CAD',
        method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A3' }, hind: 230, own: ['material'] },
    ],
  } as unknown as Job,

  /** An implant bridge 34–37 on two implants, each with its system, and the codes the old screens read. */
  implantBridge: {
    ...base, id: 'job-implant-bridge', job_code: 'TF-FO-261124-013', status: 'disain', patsient: 'Liis Mets',
    too: 'Implantaadisild', materjal: 'Ivoclar IPS e.max ZirCAD', masina: 'Ceramill Motion 2', varv: 'B1', hambad: '34,35,36,37', hind: 2400,
    work_items: [{
      id: 'it-i1', too: 'Implantaadisild', hambad: '34,35,36,37', bridge: true, restoration: 'implant_bridge', implantaadid: '34,37', pontics: '35,36',
      materialId: 'ivoclar-emax-zircad', materjal: 'Ivoclar IPS e.max ZirCAD', method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'B1' },
      implantSpecs: {
        '34': { systemId: 'straumann-blx', manufacturer: 'Straumann', line: 'BLX', platform: 'RB', connection: 'ti_base', tiBase: 'Straumann Variobase', scanBody: 'Straumann CARES Mono Scanbody' },
        '37': { systemId: 'straumann-blx', manufacturer: 'Straumann', line: 'BLX', platform: 'WB', connection: 'ti_base', tiBase: 'Straumann Variobase' },
      },
      kruvid: { '34': 'Straumann BLX RB', '37': 'Straumann BLX WB' },
      valikuTegijad: { kontakt: 'p2' }, hind: 2400,
    }],
  } as unknown as Job,

  /** An All-on-4 on the upper jaw: a bar on four multi-unit implants. */
  allOn4: {
    ...base, id: 'job-allon4', job_code: 'TF-FO-261124-014', status: 'disain', patsient: 'Peeter Saar',
    too: 'All-on-X', materjal: 'Generic Titanium Grade 5', masina: 'Ceramill Motion 2', varv: 'A2', hambad: '16,15,14,13,12,11,21,22,23,24,25,26', hind: 5200,
    kiirtoo: true, mudel: true, mudel_id: 'M-77', printed_model: true,
    work_items: [{
      id: 'it-a1', too: 'All-on-X', hambad: '16,15,14,13,12,11,21,22,23,24,25,26', restoration: 'bar', implantaadid: '15,12,22,25',
      materialId: 'titanium-gr5', materjal: 'Generic Titanium Grade 5', method: 'milled', masina: 'Ceramill Motion 2',
      implantSpecs: Object.fromEntries(['15', '12', '22', '25'].map(t => [t, { systemId: 'nobel-active', manufacturer: 'Nobel Biocare', line: 'NobelActive', platform: 'RP', connection: 'multi_unit' }])),
      kruvid: Object.fromEntries(['15', '12', '22', '25'].map(t => [t, 'Nobel Biocare NobelActive RP'])),
    }],
    extras: [{ id: 'x1', nimi: 'Try-in', hind: 120 }],
    extra_costs: [{ nimi: 'Courier', summa: 15 }],
    kulu_yle: { material: 410 },
  } as unknown as Job,

  /** A job with its own flow (sql/159): two items, each with its steps (EDIT_JOB_STAGES). */
  flow: {
    ...base, id: 'job-flow', job_code: 'TF-FO-261124-015', status: 'printimine', patsient: 'Anna Lepp',
    too: 'Kroon', materjal: 'Ivoclar IPS e.max CAD', masina: 'Ceramill Motion 2', varv: 'A1', hambad: '21,36', hind: 1290, template_id: 'tpl-default',
    work_items: [
      { id: 'it-f1', too: 'Kroon', hambad: '21', restoration: 'crown', materialId: 'ivoclar-emax-cad', materjal: 'Ivoclar IPS e.max CAD',
        method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A1' }, designed_by: 'p1' },
      { id: 'it-f2', too: 'Implantkroon', hambad: '36', restoration: 'implant_crown', implantaadid: '36',
        implantSpecs: { '36': { systemId: 'straumann-blt', manufacturer: 'Straumann', line: 'BLT', platform: 'RC', connection: 'screw_crown' } },
        kruvid: { '36': 'Straumann BLT RC' }, materialId: 'kuraray-katana-ht', materjal: 'Kuraray Noritake KATANA Zirconia HT', method: 'milled',
        masina: 'Ceramill Motion 2', shade: { base: 'A1' }, designed_by: 'p2', own: ['material'] },
    ],
  } as unknown as Job,

  /** Items from the old Edit page (before 2.3.2): no restoration, the material on the job, implants as teeth, a designer each. */
  oldItems: {
    ...base, id: 'job-old-items', job_code: 'TF-FO-251010-021', status: 'valmis', patsient: 'Toomas Rebane', kuupaev: '2025-10-10',
    too: 'Kroon', materjal: 'Zirconia', masina: 'SprintRay Pro 95', varv: 'A3.5', kondivarv: 'ND4', hambad: '11,21,44,45,46', hind: 1150,
    valmis_kuupaev: '2025-10-17', delivery_status: 'yle_antud', delivered_at: '2025-10-18T09:00:00.000Z', materjali_yhikud: 3,
    work_items: [
      { id: 'old-1', too: 'Kroon', hambad: '11,21', materjal: 'Zirconia', designed_by: 'p1', disain_hambad: '11' },
      { id: 'old-2', too: 'Implantaadisild', hambad: '44,45,46', bridge: true, implantaadid: '44,46', kruvi: 'MIS C1', kruvid: { '46': 'Straumann BL' }, designed_by: 'p2' },
    ],
    makstud: true, makse_kuupaev: '2025-10-20',
  } as unknown as Job,

  /**
   * A shared framework (docs/PLAN-FRAMEWORK.md): an implant bridge 15–13 and
   * crowns 12, 11 on one titanium bar, its own item after them.
   */
  framework: {
    ...base, id: 'job-framework', job_code: 'TF-FO-261203-004', status: 'disain', patsient: 'Eva Park',
    too: 'Implantaadisild', materjal: 'Kuraray Noritake KATANA Zirconia STML', masina: 'Ceramill Motion 2', varv: 'A2', hambad: '15,14,13,12,11', hind: 2620,
    work_items: [
      { id: 'it-fw1', too: 'Implantaadisild', hambad: '15,14,13', bridge: true, restoration: 'implant_bridge', implantaadid: '15,13', pontics: '14',
        materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML', method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A2' } },
      { id: 'it-fw2', too: 'Kroon', hambad: '12,11', restoration: 'crown',
        materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML', method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A2' } },
      { id: 'it-fw3', too: 'Titanium bar', hambad: '15,14,13,12,11', restoration: 'framework', framework: { on: ['it-fw1', 'it-fw2'] },
        materialId: 'titanium-gr5', materjal: 'Generic Titanium Grade 5', method: 'milled', masina: 'DWX-52', note: 'Passive fit' },
    ],
  } as unknown as Job,

  /**
   * A job made before bars (docs/PLAN-FRAMEWORK.md §10): an implant bridge
   * 15–13 and crowns 12, 11, each carrying the Metal bar option, priced per
   * item. It stays as it is until somebody chooses "Make one bar".
   */
  oneBar: {
    ...base, id: 'job-one-bar', job_code: 'TF-FO-261120-009', status: 'disain', patsient: 'Olev Mets',
    too: 'Implantaadisild', materjal: 'Kuraray Noritake KATANA Zirconia STML', masina: 'Ceramill Motion 2', varv: 'A2', hambad: '15,14,13,12,11', hind: 2800,
    work_items: [
      { id: 'it-ob1', too: 'Implantaadisild', hambad: '15,14,13', bridge: true, restoration: 'implant_bridge', implantaadid: '15,13', pontics: '14',
        materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML', method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A2' },
        valikud: { framework: ['metal-bar'] } },
      { id: 'it-ob2', too: 'Kroon', hambad: '12,11', restoration: 'crown',
        materialId: 'kuraray-katana-stml', materjal: 'Kuraray Noritake KATANA Zirconia STML', method: 'milled', masina: 'Ceramill Motion 2', shade: { base: 'A2' },
        valikud: { framework: ['metal-bar'] } },
    ],
  } as unknown as Job,

  /** A job from before work items: the single columns, and the old single revision. */
  preItems: {
    ...base, id: 'job-pre-items', job_code: null, status: 'valmis', patsient: 'Kalle Kuusk', kuupaev: '2024-03-02',
    too: 'Sild', materjal: 'Zirconia', masina: null, varv: 'A2', kondivarv: 'ND3', hambad: '24,25,26', hind: 600, disain_hind: 40,
    valmis_aeg: '2024-03-09T12:00', valmis_kuupaev: '2024-03-09', work_items: [], printed_model: undefined,
    muudatused: 'Shorter pontic', rev_hambad: '25', rev_varv: null, uus_valmis: null,
  } as unknown as Job,
}

/**
 * The flow job's steps as job_stage rows (sql/155, sql/159): Design done for
 * both items, Printing now for the crown, the implant crown waiting.
 */
export const EDIT_JOB_STAGES = [
  { id: 'st-1', job_id: 'job-flow', stage_key: 'disain', position: 0, task: null, skipped_at: null, started_at: at(1), started_by: 'p1', done_at: at(2), done_by: 'p1', job_stage_person: [{ profile_id: 'p1' }], work_item_ids: ['it-f1'] },
  { id: 'st-2', job_id: 'job-flow', stage_key: 'disain', position: 1, task: null, skipped_at: null, started_at: at(1), started_by: 'p2', done_at: at(2), done_by: 'p2', job_stage_person: [{ profile_id: 'p2' }], work_item_ids: ['it-f2'] },
  { id: 'st-3', job_id: 'job-flow', stage_key: 'printimine', position: 2, task: null, skipped_at: null, started_at: null, started_by: null, done_at: null, done_by: null, job_stage_person: [{ profile_id: 'p3' }], work_item_ids: ['it-f1'] },
  { id: 'st-4', job_id: 'job-flow', stage_key: 'printimine', position: 3, task: null, skipped_at: null, started_at: null, started_by: null, done_at: null, done_by: null, job_stage_person: [{ profile_id: 'p3' }], work_item_ids: ['it-f2'] },
  { id: 'st-5', job_id: 'job-flow', stage_key: 'valmis', position: 4, task: null, skipped_at: null, started_at: null, started_by: null, done_at: null, done_by: null, job_stage_person: [], work_item_ids: ['it-f1', 'it-f2'] },
]

/**
 * The framework job's steps (docs/PLAN-FRAMEWORK.md §7): each item's design
 * and the bar's own design and printing, all done (the bar printed 2 Dec by
 * Tehnik); the crowns' and the bridge's printing now; polishing and done
 * shared by the bar and its items. Edit job's "The bar's print is already
 * done" reads these.
 */
const fw = (id: string, stage_key: string, position: number, items: string[], done: string | null, by: string | null) => ({
  id, job_id: 'job-framework', stage_key, position, task: null, skipped_at: null, started_at: done, started_by: by, done_at: done, done_by: by,
  job_stage_person: by ? [{ profile_id: by }] : [{ profile_id: 'p3' }], work_item_ids: items,
})
export const FRAMEWORK_JOB_STAGES = [
  fw('fs-1', 'disain', 0, ['it-fw1'], at(9), 'p1'),
  fw('fs-2', 'disain', 1, ['it-fw2'], at(9), 'p1'),
  fw('fs-3', 'disain', 2, ['it-fw3'], at(10), 'p1'),
  fw('fs-4', 'print', 3, ['it-fw3'], at(12), 'p3'),
  fw('fs-5', 'print', 4, ['it-fw1'], null, null),
  fw('fs-6', 'print', 5, ['it-fw2'], null, null),
  fw('fs-7', 'poleeri', 6, ['it-fw1', 'it-fw2', 'it-fw3'], null, null),
  fw('fs-8', 'valmis', 7, ['it-fw1', 'it-fw2', 'it-fw3'], null, null),
]

/**
 * The framework job as the preview's ?bar= shows it: 'damaged', as an older
 * build leaves it (crown 11 deleted from crowns 12, 11, the bar's teeth left
 * as they were: "Fix the bar"); 'unticked', saved with crowns 12, 11 taken off
 * the bar while its steps still share them ("update the steps").
 */
export function frameworkVariant(kind: string | null): Job {
  const job = EDIT_JOBS.framework
  if (kind === 'damaged') return { ...job, work_items: job.work_items!.map(i => (i.id === 'it-fw2' ? { ...i, hambad: '12' } : i)) } as Job
  if (kind === 'unticked') {
    return { ...job, work_items: job.work_items!.map(i => (i.framework ? { ...i, hambad: '15,14,13', framework: { on: ['it-fw1'] } } : i)) } as Job
  }
  return job
}
