import { useEffect, useId } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { supabase, getActiveClinicId } from '../lib/supabase'
import { PATIENT_COLUMNS, PATIENT_PROFILE_COLUMNS, PATIENT_SMILE_COLUMNS, type Patient, type PatientInput } from '../types/patient'

/**
 * Every patient of the clinic, by named columns (never `*` or a health note,
 * sql/179), with sex, language and the preferred doctor where the database
 * has them (sql/181). Before 181 those are left out (undefined on each row),
 * and the card neither shows nor saves them.
 */
export async function fetchPatients(): Promise<Patient[]> {
  // The natural shade (sql/201) where the database has it.
  const smile = await supabase.from('patients').select(`${PATIENT_COLUMNS}, ${PATIENT_PROFILE_COLUMNS}, ${PATIENT_SMILE_COLUMNS}`).order('nimi', { ascending: true })
  if (!smile.error) return smile.data as unknown as Patient[]
  if (smile.error.code !== '42703' && smile.error.code !== 'PGRST204') throw smile.error
  const full = await supabase.from('patients').select(`${PATIENT_COLUMNS}, ${PATIENT_PROFILE_COLUMNS}`).order('nimi', { ascending: true })
  if (!full.error) return full.data as unknown as Patient[]
  if (full.error.code !== '42703' && full.error.code !== 'PGRST204') throw full.error
  const { data, error } = await supabase.from('patients').select(PATIENT_COLUMNS).order('nimi', { ascending: true })
  if (error) throw error
  return data as unknown as Patient[]
}

const QUERY_KEY = ['patients']
const JOBS_KEY = ['jobs']

// --- Fetch all patients + subscribe to realtime changes ---
export function usePatients() {
  const qc = useQueryClient()

  // A realtime topic is global to the Supabase client: .channel(topic) returns
  // the EXISTING channel for a topic already in use, and .on('postgres_changes')
  // throws once that channel is subscribed. Two components call this hook
  // (PatientsView and the PatientPicker inside JobDetailPanel) and both can be
  // mounted at once, so the topic must be unique per mount or the second one
  // throws in its effect and takes the whole app down.
  const channelId = useId()

  useEffect(() => {
    const channel = supabase
      .channel(`patients-realtime-${channelId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'patients' }, () => {
        qc.invalidateQueries({ queryKey: QUERY_KEY })
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [qc, channelId])

  return useQuery<Patient[]>({
    queryKey: QUERY_KEY,
    // Named columns: never the old health columns (sql/179, lib/patientHealth).
    queryFn: fetchPatients,
  })
}

// --- Create a new patient ---
export function useCreatePatient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (input: PatientInput) => {
      const { data, error } = await supabase.from('patients').insert({ ...input, clinic_id: getActiveClinicId() }).select(PATIENT_COLUMNS).single()
      if (error) throw error
      return data as unknown as Patient
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: QUERY_KEY })
  })
}

// --- Update an existing patient ---
export function useUpdatePatient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: Partial<Patient> & { id: string }) => {
      const { data, error } = await supabase
        .from('patients')
        .update({ ...patch, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select(PATIENT_COLUMNS)
        .single()
      if (error) throw error
      return data as unknown as Patient
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY })
      // A renamed patient changes the name shown on every linked job
      qc.invalidateQueries({ queryKey: JOBS_KEY })
    }
  })
}

// --- Delete a patient (linked jobs keep their patsient name, patient_id → null) ---
export function useDeletePatient() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from('patients').delete().eq('id', id)
      if (error) throw error
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: QUERY_KEY })
      qc.invalidateQueries({ queryKey: JOBS_KEY })
    }
  })
}

/**
 * "Link old jobs" (Kevin, 2026-12-01; sql/166): link exactly these jobs to
 * this patient. Nothing is linked by name on its own; the database links only
 * jobs that are unlinked, of this clinic and written with the patient's name,
 * and logs it (audit: link_jobs). Returns how many were linked.
 */
export class LinkJobsUnavailable extends Error {}
export function useLinkPatientJobs() {
  const qc = useQueryClient()
  return useMutation<number, Error, { patientId: string; jobIds: string[] }>({
    mutationFn: async ({ patientId, jobIds }) => {
      const { data, error } = await supabase.rpc('link_patient_jobs', { p_patient: patientId, p_jobs: jobIds })
      if (error) {
        if (error.code === 'PGRST202' || error.code === '42883') throw new LinkJobsUnavailable()  // sql/166 not run yet
        throw error
      }
      return Number(data ?? 0)
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: JOBS_KEY })
    }
  })
}
