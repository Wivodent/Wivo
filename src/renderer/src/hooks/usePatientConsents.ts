import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { fetchPatientConsents, recordConsent, type ConsentRead } from '../lib/patientConsents'
import { useRealtimeInvalidate } from './useRealtimeInvalidate'

const KEY = 'patient_consents'

/** A patient's consent history (sql/180), live. Before sql/180: `supported` false. */
export function usePatientConsents(patientId: string | null | undefined) {
  useRealtimeInvalidate('patient_consents', [[KEY]], !!patientId)
  return useQuery<ConsentRead>({
    queryKey: [KEY, patientId],
    enabled: !!patientId,
    queryFn: () => fetchPatientConsents(patientId!),
  })
}

export function useRecordConsent() {
  const qc = useQueryClient()
  return useMutation<void, Error, Parameters<typeof recordConsent>[0]>({
    mutationFn: recordConsent,
    onSuccess: (_d, v) => { void qc.invalidateQueries({ queryKey: [KEY, v.patientId] }) },
  })
}
