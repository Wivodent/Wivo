import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPatientHealth, markHealthChecked, savePatientHealth, type HealthRead } from '../lib/patientHealth'
import type { HealthNotes } from '../types/patient'
import { useRealtimeInvalidate } from './useRealtimeInvalidate'

const KEY = 'patient_health'

/**
 * A patient's health notes (sql/179). The database returns nothing to someone
 * without patients.health; before sql/179 it reads them from patients as before.
 */
export function usePatientHealth(patientId: string | null | undefined) {
  useRealtimeInvalidate('patient_health', [[KEY]], !!patientId)
  return useQuery<HealthRead>({
    queryKey: [KEY, patientId],
    enabled: !!patientId,
    queryFn: () => fetchPatientHealth(patientId!),
  })
}

export function useSavePatientHealth() {
  const qc = useQueryClient()
  return useMutation<void, Error, { patientId: string; legacy: boolean; notes: HealthNotes; extras?: boolean }>({
    mutationFn: ({ patientId, legacy, notes, extras }) => savePatientHealth(patientId, legacy, notes, extras),
    onSuccess: (_d, v) => {
      void qc.invalidateQueries({ queryKey: [KEY, v.patientId] })
      if (v.legacy) void qc.invalidateQueries({ queryKey: ['patients'] })
    },
  })
}

export function useMarkHealthChecked() {
  const qc = useQueryClient()
  return useMutation<void, Error, string>({
    mutationFn: patientId => markHealthChecked(patientId),
    onSuccess: (_d, patientId) => { void qc.invalidateQueries({ queryKey: [KEY, patientId] }) },
  })
}
