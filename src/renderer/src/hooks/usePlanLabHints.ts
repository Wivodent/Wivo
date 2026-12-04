/**
 * Treatment plans: the usual lab wait from this clinic's own data (test
 * feedback E2), for Visits & payment and for the builder's maker choice (C2).
 */
import { useQuery } from '@tanstack/react-query'
import { inHouseLabDays, partnerLabDays, type LabHint, type StepTimeRow } from '@shared/plan'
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

