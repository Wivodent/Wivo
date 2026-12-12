/**
 * Treatment plans: the usual lab wait from this clinic's own data (test
 * feedback E2), for Visits & payment and for the builder's maker choice (C2).
 */
import { useQuery } from '@tanstack/react-query'
import { inHouseLabDays, partnerLabDays, partnerUnitSources, type PartnerUnit, type LabHint, type StepTimeRow } from '@shared/plan'
import { supabase } from '../lib/supabase'

/**
 * The usual lab wait from this clinic's own data (E2): step times of the work
 * types made here, and "shared -> received" of the jobs sent to each partner,
 * over the last year. Only someone who may see Reports gets step times; any
 * refusal is no hint.
 */
export function useLabHints(workTypes: readonly string[], partners: readonly string[], enabled: boolean) {
  const wt = [...new Set(workTypes.filter(Boolean))].sort()
  const po = [...new Set(partners.filter(Boolean))].sort()
  return useQuery<{ steps: Map<string, LabHint>; partners: Map<string, LabHint> }>({
    queryKey: ['plan_lab_hints', wt.join('|'), po.join('|')],
    enabled: enabled && (wt.length > 0 || po.length > 0),
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const from = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10)
      const steps = new Map<string, LabHint>()
      const partnerHints = new Map<string, LabHint>()
      if (wt.length) {
        const { data, error } = await supabase.rpc('step_durations', { p_from: from, p_to: null })
        if (!error && Array.isArray(data)) for (const w of wt) { const h = inHouseLabDays(data as StepTimeRow[], w); if (h) steps.set(w, h) }
      }
      for (const org of po) {
        const { data, error } = await supabase.from('job_share').select('created_at, jobs(received_at)')
          .eq('partner_org', org).is('revoked_at', null).gte('created_at', from).limit(500)
        if (error || !data) continue
        const rows = (data as unknown as { created_at: string; jobs: { received_at: string | null } | null }[])
          .map(r => ({ shared_at: r.created_at, received_at: r.jobs?.received_at ?? null }))
        const h = partnerLabDays(rows)
        if (h) partnerHints.set(org, h)
      }
      return { steps, partners: partnerHints }
    },
  })
}


/**
 * T7: what this clinic last paid each partner per unit, by work type, from
 * its own shared jobs (job_share.partner_price over the job's teeth), for the
 * builder's doctor-only lab cost line. Any refusal is no price.
 */
export function usePartnerUnitPrices(partners: readonly string[], enabled: boolean) {
  const po = [...new Set(partners.filter(Boolean))].sort()
  return useQuery<Map<string, PartnerUnit>>({
    queryKey: ['plan_partner_prices', po.join('|')],
    enabled: enabled && po.length > 0,
    staleTime: 10 * 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.from('job_share').select('partner_org, partner_price, created_at, jobs(too, hambad, job_code)')
        .in('partner_org', po).is('revoked_at', null).not('partner_price', 'is', null).order('created_at', { ascending: false }).limit(500)
      if (error || !data) return new Map()
      const rows = (data as unknown as { partner_org: string; partner_price: number | string | null; created_at: string; jobs: { too: string | null; hambad: string | null; job_code: string | null } | null }[])
        .map(r => ({
          partner_org: r.partner_org, partner_price: r.partner_price == null ? null : Number(r.partner_price), created_at: r.created_at,
          work_type: r.jobs?.too ?? null, teeth: (r.jobs?.hambad ?? '').split(',').filter(x => x.trim()).length,
          job_code: r.jobs?.job_code ?? null,
        }))
      // With the job and the day each price came from (Kevin 2026-12-04).
      return partnerUnitSources(rows)
    },
  })
}
