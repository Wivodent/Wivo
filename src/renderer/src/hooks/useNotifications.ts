/**
 * The bell (spec, Phase 1: "realtime badges"). Rows come from `notification`
 * (sql/075), each user sees only their own, and new ones arrive over realtime
 * (sql/076) — the badge moves within seconds of the other side acting.
 */
import { useEffect, useId } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { playSound } from '../lib/sound'

export interface AppNotification {
  id: string
  job_id: string | null
  job_code: string | null
  kind: 'job_shared' | 'stage_handover' | 'question' | 'files_added' | 'stage_reached' | 'assigned' | 'mfa_removed' | 'mfa_reset'
    | 'update_installed' | 'update_failed' | 'update_stale'
    // sql/123: the job moved, told to everyone on it who asked; put on a stage (the bell only).
    | 'stage_progress' | 'stage_assigned'
    // sql/160: named in a message (@mention); a message on a step I am on, or next to; a handover to my step.
    | 'mention' | 'step_message' | 'step_handover'
    // sql/190: a step I am on (or, for the owner, any step) is past its due date.
    | 'step_overdue'
    // sql/200: a job made from an accepted treatment plan (owners and admins, who assign it).
    | 'plan_job'
    // sql/213: an open step I may take; a request to take one (owners); the answer to mine.
    | 'step_free' | 'step_take_request' | 'step_take_answer'
    // sql/125: Resend's sending limit was reached (owners; the bell and the phone, never e-mail).
    | 'mail_quota'
    // sql/130: made the one who makes an option of a job (the bell only).
    | 'option_assigned'
    // sql/138: a Network order or a request to connect; sql/142: a client's message or review answer on an order.
    | 'client_order' | 'client_request' | 'client_message' | 'client_review'
    // sql/144: a job needs adjustment (its technician and designer); a client said how the sent work fitted.
    | 'job_adjust' | 'client_fit'
    // sql/145: a delivery problem (the clinic), it was resolved (who reported it), "Did your order arrive?" (the doctor who ordered it).
    | 'delivery_problem' | 'problem_resolved' | 'received_reminder'
    // sql/151: an automatic invoice to check (owners), or one that could not be made.
    | 'invoice_ready'
    // sql/153: a client approved (the job started) or declined the clinic's price.
    | 'client_price'
  detail: Record<string, unknown>
  created_at: string
  read_at: string | null
}

/** About the person's own sign-in (sql/097), not about a job. */
export function isSecurityNotice(n: Pick<AppNotification, 'kind'>): boolean {
  return n.kind === 'mfa_removed' || n.kind === 'mfa_reset'
}

/** About this clinic's Wivo updates (sql/119), for approvers. Opens Settings. */
export function isUpdateNotice(n: Pick<AppNotification, 'kind'>): boolean {
  return n.kind.startsWith('update_')
}

export function useNotifications() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const channelId = useId()
  const key = ['notifications', user?.id]

  const query = useQuery<AppNotification[]>({
    queryKey: key,
    enabled: !!user?.id,
    queryFn: async () => {
      const { data, error } = await supabase.from('notification')
        .select('id, job_id, job_code, kind, detail, created_at, read_at')
        .order('created_at', { ascending: false }).limit(30)
      if (error) {
        if (error.code === '42P01' || error.code === 'PGRST205') return [] // sql/075 not applied yet
        throw error
      }
      return (data ?? []) as AppNotification[]
    },
  })

  useEffect(() => {
    if (!user?.id) return
    const ch = supabase.channel(`notifications-${user.id}-${channelId}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notification', filter: `user_id=eq.${user.id}` },
        payload => {
          qc.invalidateQueries({ queryKey: ['notifications', user.id] })
          // With the bell's badge — never instead of it.
          const kind = (payload.new as { kind?: string } | undefined)?.kind
          playSound(kind === 'job_shared' || kind === 'files_added' || kind === 'assigned' || kind === 'stage_assigned' || kind === 'option_assigned' ? 'notify-new-work'
            : kind === 'stage_handover' || kind === 'stage_reached' || kind === 'step_handover' ? 'notify-handoff'
              : kind === 'mention' ? 'notify-mention' : 'notify-message')
        })
      // sql/126: a later stage is added to a notification that is already
      // there ("stages A, B, C"): the list refreshes, without a second sound.
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notification', filter: `user_id=eq.${user.id}` },
        () => { qc.invalidateQueries({ queryKey: ['notifications', user.id] }) })
      .subscribe()
    return () => { void supabase.removeChannel(ch) }
  }, [user?.id, channelId, qc])

  const markRead = useMutation({
    mutationFn: async (ids?: string[]) => {
      const { error } = await supabase.rpc('mark_notifications_read', { p_ids: ids ?? null })
      if (error) throw error
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  })

  const items = query.data ?? []
  return { items, unread: items.filter(n => !n.read_at).length, markRead }
}
