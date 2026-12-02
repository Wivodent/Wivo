import { useEffect, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase, getActiveClinicId } from '../lib/supabase'
import type { Visit, VisitInput } from '../types/visit'

const QUERY_KEY = ['visits']

/** A database without sql/182 refused the visit's teeth (no such column). */
export const teethColumnMissing = (e: { code?: string; message?: string } | null | undefined): boolean =>
  !!e && (e.code === 'PGRST204' || e.code === '42703') && /teeth/.test(e.message ?? '')

/**
 * Does this database keep a visit's teeth (sql/182)? Asked once by selecting
 * the column with no rows (as Settings' migration list does). Until it
 * answers, or when it cannot, the teeth picker stays hidden.
 */
export function useVisitTeethSupported(): boolean {
  const { data } = useQuery({
    queryKey: ['visits_teeth_supported'],
    staleTime: Infinity,
    queryFn: async () => {
      const { error } = await supabase.from('visits').select('teeth').limit(0)
      return !error
    },
  })
  return data === true
}

/** The visit without `teeth` when they are empty: what a database without sql/182 accepts. */
function withoutEmptyTeeth<T extends { teeth?: number[] }>(row: T): T | null {
  if (row.teeth && row.teeth.length) return null
  const { teeth: _drop, ...rest } = row
  return rest as T
}

// --- Fetch all visits + subscribe to realtime changes ---
export function useVisits() {
  const qc = useQueryClient()

  // Unique per mount: a realtime topic is global to the Supabase client, and
  // .on('postgres_changes') throws once a channel with that topic is subscribed.
  // A shared topic is what took the whole app down in 1.1.4.
  const channelId = useId()

  useEffect(() => {
    const channel = supabase
      .channel(`visits-realtime-${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'visits' }, () => {
        qc.invalidateQueries({ queryKey: QUERY_KEY })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [qc, channelId])

  return useQuery<Visit[]>({
    queryKey: QUERY_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from('visits')
        .select('*')
        .order('algus', { ascending: true })
      if (error) throw error
      return data as Visit[]
    }
  })
}

export function useCreateVisit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: VisitInput) => {
      const row = { ...input, clinic_id: getActiveClinicId() }
      let { data, error } = await supabase.from('visits').insert(row).select().single()
      // Before sql/182: no teeth to keep. Saved without them, unless some were picked (then the error says so).
      const bare = teethColumnMissing(error) ? withoutEmptyTeeth(row) : null
      if (bare) ({ data, error } = await supabase.from('visits').insert(bare).select().single())
      if (error) throw error
      return data as Visit
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEY })
  })
}

export function useUpdateVisit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Visit> & { id: string }) => {
      const row = { ...patch, updated_at: new Date().toISOString() }
      let { data, error } = await supabase.from('visits').update(row).eq('id', id).select().single()
      const bare = teethColumnMissing(error) ? withoutEmptyTeeth(row) : null
      if (bare) ({ data, error } = await supabase.from('visits').update(bare).eq('id', id).select().single())
      if (error) throw error
      return data as Visit
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEY })
  })
}

export function useDeleteVisit() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('visits').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEY })
  })
}
