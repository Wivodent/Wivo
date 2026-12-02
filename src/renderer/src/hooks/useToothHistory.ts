import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { addToothEntry, fetchToothHistory, type NewToothEntry, type ToothHistoryRead } from '../lib/toothHistory'
import { useRealtimeInvalidate } from './useRealtimeInvalidate'

const KEY = 'tooth_history'

/** The patient's tooth history (sql/184), live. Before sql/184: `supported` false. */
export function useToothHistory(patientId: string | null | undefined) {
  useRealtimeInvalidate('tooth_history', [[KEY]], !!patientId)
  return useQuery<ToothHistoryRead>({
    queryKey: [KEY, patientId],
    enabled: !!patientId,
    queryFn: () => fetchToothHistory(patientId!),
  })
}

/** "+ Note on 21", an imported entry, or a correction: always a new entry. */
export function useAddToothEntry() {
  const qc = useQueryClient()
  return useMutation<void, Error, NewToothEntry>({
    mutationFn: addToothEntry,
    onSuccess: (_d, v) => { void qc.invalidateQueries({ queryKey: [KEY, v.patientId] }) },
  })
}
