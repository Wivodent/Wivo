/**
 * DEV ONLY: the treatment plan preview's made-up database (dev/planPreview).
 * Answers every request to https://preview.invalid from the rows below before
 * anything is sent: tables by name, filtered by `col=eq.x` and `col=in.(a,b)`;
 * RPCs by name; a write answers as saved; anything else answers empty.
 */
import type { PublicService } from '@shared/portal/publicService'
import { PLAN_SETTINGS_DEFAULTS } from '@shared/plan'
import { newItem, newOption, withMaterial, type ItemDraft, type OptionDraft } from '../components/TreatmentPlan/planDraft'

const ORIGIN = 'https://preview.invalid'

export const PREVIEW_PATIENT = { id: 'patient-anna', nimi: 'Anna Tamm', clinic_id: 'preview-clinic' } as never

/** A crown on 16 made in 2024, a bridge 44-46 in 2025: today's mouth. */
export const PREVIEW_JOBS = [
  { id: 'job-1', patient_id: 'patient-anna', patsient: 'Anna Tamm', status: 'valmis', delivery_status: 'yle_antud', fitted_at: '2024-03-02', kuupaev: '2024-02-20', created_at: '2024-02-20',
    too: 'Kroon', hambad: '16', work_items: [{ id: 'w1', too: 'Kroon', hambad: '16', restoration: 'crown', materjal: 'Zirconia' }] },
  { id: 'job-2', patient_id: 'patient-anna', patsient: 'Anna Tamm', status: 'valmis', delivery_status: 'yle_antud', fitted_at: '2025-05-12', kuupaev: '2025-05-01', created_at: '2025-05-01',
    too: 'Sild', hambad: '44,45,46', work_items: [{ id: 'w2', too: 'Sild', hambad: '44,45,46', restoration: 'bridge', pontics: '45', materjal: 'Metal-ceramic' }] },
] as never[]

/** The preview plan's options A, B and C (the board's three), as the builder holds them. */
export function previewOptions(list: readonly PublicService[]): OptionDraft[] {
  const s = (id: string) => list.find(x => x.id === id)!
  const option = (label: string, sort: number, more: Partial<OptionDraft>, items: ItemDraft[]): OptionDraft =>
    ({ ...newOption(label, PLAN_SETTINGS_DEFAULTS, sort), id: `opt-${label}`, ...more, items })
  return [
    // The board's Plan A: 3 120, 5 % off, 2 964.
    option('A', 0, { discount_pct: 5, title: 'Bridge and crowns' }, [
      newItem(s('extraction'), [47], null, 0),
      newItem(s('implant'), [36], null, 1),
      withMaterial(newItem(s('bridge'), [35, 36, 37], null, 2), s('bridge'), 'zr'),
      { ...withMaterial(newItem(s('emax'), [21, 22], null, 3), s('emax'), 'emax'), shade: 'A2' },
      { ...withMaterial(newItem(s('crown'), [17], null, 4), s('crown'), 'zr'), shade_later: true },
    ]),
    option('B', 1, { discount_pct: 5, doctor_recommends: true, title: 'Implants' }, [
      newItem(s('extraction'), [47], null, 0),
      newItem(s('implant'), [36], null, 1),
      newItem(s('implant'), [37], null, 2),
      { ...withMaterial(newItem(s('emax'), [21, 22], null, 3), s('emax'), 'emax'), shade: 'A2' },
    ]),
    option('C', 2, { title: 'Basic' }, [
      newItem(s('extraction'), [47], null, 0),
      { ...withMaterial(newItem(s('crown'), [17, 21, 22], null, 1), s('crown'), 'mc'), price_override: 690 },
    ]),
  ]
}

function rowsOf(list: readonly PublicService[]) {
  const options = previewOptions(list)
  const plan = { id: 'plan-1', org_id: 'preview-clinic', patient_id: 'patient-anna', version: 1, previous_id: null, status: 'draft', title: 'Lower left and front',
    doctor_id: 'preview-user', language: 'lv', prices_valid_until: null, chosen_option_id: null, deposit: null, deposit_invoice_id: null,
    created_at: '2026-12-11T09:30:00Z', updated_at: '2026-12-11T09:30:00Z' }
  return {
    treatment_plans: [plan],
    treatment_plan_options: options.map(o => ({ id: o.id, org_id: 'preview-clinic', plan_id: 'plan-1', label: o.label, title: o.title, subtitle: o.subtitle,
      doctor_recommends: o.doctor_recommends, discount_pct: o.discount_pct, discount_amount: o.discount_amount, sort: o.sort })),
    treatment_plan_items: options.flatMap(o => o.items.map((i, n) => ({ ...i, org_id: 'preview-clinic', plan_id: 'plan-1', option_id: o.id, sort: n }))),
  }
}

export function installPlanPreviewFetch(list: readonly PublicService[]): void {
  const ROWS: Record<string, Record<string, unknown>[]> = {
    ...rowsOf(list),
    patient_teeth: [{ patient_id: 'patient-anna', fdi: 18, staatus: 'puudub', markus: null }],
    profiles: [{ id: 'preview-user', full_name: 'Kevin', role: 'owner' }],
  }
  const RPC: Record<string, unknown> = {
    patient_price_list: { services: list, closed: ['2026-12-24', '2026-12-25', '2027-03-26', '2027-03-29'] },
    partner_orgs: [{ partnership_id: 'p1', org_id: 'org-dentiks', name: 'Dentiks', country: 'LV', status: 'active', share_stock: false, default_visibility: 'partial', roles: [], i_am_inviter: true }],
  }
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })
  const real = window.fetch.bind(window)
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url)
    if (url.origin !== ORIGIN) return real(input, init)
    const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?([\w]+)$/)
    if (!m) return json({ message: 'preview: not here' }, 404)
    if (m[1]) return json(RPC[m[2]] ?? [])
    const method = init?.method ?? 'GET'
    if (method !== 'GET' && method !== 'HEAD') return json([])
    let rows = ROWS[m[2]] ?? []
    for (const [col, v] of url.searchParams) {
      if (['select', 'order', 'limit', 'offset'].includes(col)) continue
      if (v.startsWith('eq.')) rows = rows.filter(r => String(r[col]) === v.slice(3))
      else if (v.startsWith('in.(')) { const set = new Set(v.slice(4, -1).split(',').map(x => x.replace(/^"|"$/g, ''))); rows = rows.filter(r => set.has(String(r[col]))) }
    }
    const one = (new Headers(init?.headers).get('Accept') ?? '').includes('vnd.pgrst.object')
    return one ? (rows[0] ? json(rows[0]) : json({ code: 'PGRST116', message: 'none' }, 406)) : json(rows)
  }
}
