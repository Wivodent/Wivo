/**
 * Who can be @mentioned on a job (Kevin, 2026-11-30; sql/161): the team
 * members who can open it. The others are named apart ("X can't see this
 * job"), and whoever may grant it can give them access to this job; a mention
 * of someone without access is kept on the message and told only once they
 * have it (grant_job_access delivers it).
 *
 * A database without sql/161: everyone in the team, as before, and nobody can
 * be given access from here.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { mentionedIds, type MentionPerson } from '@/lib/mentions'

const missing = (code?: string) => code === 'PGRST202' || code === '42883'

export interface MentionPeople {
  /** Can open the job: offered in the autocomplete. */
  openers: MentionPerson[]
  /** In the team, cannot open the job. */
  blocked: MentionPerson[]
  /** May this person give someone access to this job? */
  canGrant: boolean
  grant: (profileId: string) => Promise<void>
  granting: boolean
}

export function useMentionPeople(jobId: string, team: readonly MentionPerson[]): MentionPeople {
  const qc = useQueryClient()
  const { data: rows } = useQuery<{ profile_id: string; full_name: string | null; can_open: boolean }[] | null>({
    queryKey: ['job_mention_people', jobId],
    staleTime: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('job_mention_people', { p_job: jobId })
      if (error) { if (missing(error.code)) return null; throw error }
      return (data ?? []) as { profile_id: string; full_name: string | null; can_open: boolean }[]
    },
  })
  const { data: canGrant = false } = useQuery<boolean>({
    queryKey: ['may_grant_job_access', jobId],
    staleTime: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase.rpc('may_grant_job_access', { p_job: jobId })
      if (error) { if (missing(error.code)) return false; throw error }
      return data === true
    },
  })
  const grant = useMutation({
    mutationFn: async (profileId: string) => {
      const { error } = await supabase.rpc('grant_job_access', { p_job: jobId, p_profile: profileId })
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['job_mention_people', jobId] })
    },
  })
  const nameOf = (id: string, fallback: string | null) => team.find(p => p.id === id)?.name ?? fallback ?? ''
  const openers = rows == null ? [...team] : rows.filter(r => r.can_open).map(r => ({ id: r.profile_id, name: nameOf(r.profile_id, r.full_name) })).filter(p => p.name)
  const blocked = rows == null ? [] : rows.filter(r => !r.can_open).map(r => ({ id: r.profile_id, name: nameOf(r.profile_id, r.full_name) })).filter(p => p.name)
  return { openers, blocked, canGrant, grant: id => grant.mutateAsync(id), granting: grant.isPending }
}

/**
 * The people a message mentions, as sent: everyone it names, whether they can
 * open the job or not (the database tells only those who can, and the others
 * once they are given access).
 */
export const mentionsToSend = (body: string, people: Pick<MentionPeople, 'openers' | 'blocked'>): string[] =>
  mentionedIds(body, [...people.openers, ...people.blocked])
