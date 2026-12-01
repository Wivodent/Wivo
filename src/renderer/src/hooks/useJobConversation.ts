/**
 * The job's Conversation and its step threads (docs/WORK-STEPS-PLAN.md §14,
 * sql/160): the same job thread as JobThread, with each message's step, kind
 * (a handover) and mentions; posting with a step and mentions; Mark done with
 * a handover; and what is unread for me.
 *
 * A database without sql/160 answers job_thread without the new columns
 * (every message is a Whole job one) and has no post_job_message: a message
 * for the whole job goes through post_job_comment, as before; a step message
 * or a mention is "not available yet".
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { retryTransient } from '@/lib/retryTransient'
import { useAuth } from '@/context/AuthContext'
import { useJobThread, type ThreadMessage } from './usePartners'

/** A message as the Conversation reads it. The step fields are absent before sql/160. */
export interface ConversationMessage extends ThreadMessage {
  job_stage_id?: string | null
  stage_key?: string | null
  kind?: 'comment' | 'handover' | null
  handover_from?: string | null
  handover_from_key?: string | null
  mentions?: string[] | null
}

const missing = (code?: string) => code === 'PGRST202' || code === '42883'

/** The thing a database without sql/160 cannot do: said as such, never as a raw error. */
export class StepThreadsUnavailable extends Error {
  code = 'PGRST202'
  constructor() { super('post_job_message is not available yet') }
}

export function useConversation(jobId: string | null) {
  const q = useJobThread(jobId)
  return { ...q, data: (q.data ?? []) as ConversationMessage[] }
}

export function usePostJobMessage(jobId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ body, isQuestion, fileId = null, stageId = null, mentions = [] }: {
      body: string; isQuestion: boolean; fileId?: string | null; stageId?: string | null; mentions?: string[]
    }) => {
      const { error } = await supabase.rpc('post_job_message', {
        p_job: jobId, p_body: body, p_is_question: isQuestion, p_file: fileId, p_stage: stageId, p_mentions: mentions,
      })
      if (!error) return
      if (!missing(error.code)) throw error
      // sql/160 not run yet: a Whole job message as before; a step or a mention cannot be said.
      if (stageId) throw new StepThreadsUnavailable()
      const old = await supabase.rpc('post_job_comment', { p_job: jobId, p_body: body, p_is_question: isQuestion, p_file: fileId })
      if (old.error) throw old.error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['job_thread', jobId] })
      qc.invalidateQueries({ queryKey: ['open_questions'] })
      qc.invalidateQueries({ queryKey: ['job_files', jobId] })
    },
  })
}

/**
 * Mark done, with an optional note and file for the next person (a handover).
 * Without either: Mark done. Tried once more when the first try timed out or
 * lost its connection (retryTransient): the database counts it once (sql/162,
 * sql/164), so one click always completes (test copy 2026-12-01).
 */
export async function markDoneWithHandover(stageId: string, note: string, fileId: string | null, mentions: string[]): Promise<void> {
  const plain = async () => {
    const { error } = await supabase.rpc('mark_job_node_done', { p_stage: stageId })
    if (error) throw error
  }
  if (!note.trim() && !fileId) return retryTransient(plain)
  return retryTransient(async () => {
    const { error } = await supabase.rpc('mark_job_node_done_handover', {
      p_stage: stageId, p_note: note.trim() || null, p_file: fileId, p_mentions: mentions,
    })
    if (!error) return
    if (missing(error.code)) throw new StepThreadsUnavailable()
    throw error
  })
}

// ─── Unread, kept per person and device ─────────────────────────────────────

const seenKey = (user: string, job: string) => `wivo.conversationSeen:${user}:${job}`
const listeners = new Set<() => void>()
const readSeen = (key: string): string => { try { return localStorage.getItem(key) ?? '' } catch { return '' } }

/**
 * What is new for me in a job's conversation: messages from others since I
 * last had the Conversation open on this device, and how many of them name
 * me. `markSeen` when it is open.
 */
export function useConversationUnread(jobId: string, messages: readonly ConversationMessage[]) {
  const { user } = useAuth()
  const me = user?.id ?? ''
  const key = seenKey(me, jobId)
  const seen = useSyncExternalStore(cb => { listeners.add(cb); return () => listeners.delete(cb) }, () => readSeen(key), () => '')
  const counts = useMemo(() => {
    const fresh = messages.filter(m => !m.mine && m.created_at > seen)
    return { unread: fresh.length, mentions: fresh.filter(m => (m.mentions ?? []).includes(me)).length }
  }, [messages, seen, me])
  const markSeen = useCallback(() => {
    const last = messages.reduce((a, m) => (m.created_at > a ? m.created_at : a), '')
    if (!last || last <= readSeen(key)) return
    try { localStorage.setItem(key, last) } catch { /* private window: unread stays as it is */ }
    listeners.forEach(l => l())
  }, [messages, key])
  return { ...counts, markSeen }
}
