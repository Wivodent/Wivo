import { useEffect } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { deletePatientFile, fetchPatientFiles, type PatientFilesRead } from '../lib/patientFiles'
import { onUploadDone } from '../lib/uploadQueue'
import { useRealtimeInvalidate } from './useRealtimeInvalidate'

const KEY = 'patient_files'

/** The patient's own files (sql/183), live; reloaded when one of theirs finishes uploading. Before sql/183: `supported` false. */
export function usePatientFiles(patientId: string | null | undefined) {
  const qc = useQueryClient()
  useRealtimeInvalidate('patient_files', [[KEY]], !!patientId)
  useEffect(() => onUploadDone(done => {
    if (done === patientId) void qc.invalidateQueries({ queryKey: [KEY, patientId] })
  }), [qc, patientId])
  return useQuery<PatientFilesRead>({
    queryKey: [KEY, patientId],
    enabled: !!patientId,
    queryFn: () => fetchPatientFiles(patientId!),
  })
}

/** Marks a file deleted (patients.write); the file is kept (sql/183). */
export function useDeletePatientFile() {
  const qc = useQueryClient()
  return useMutation<void, Error, { fileId: string; patientId: string }>({
    mutationFn: v => deletePatientFile(v.fileId),
    onSuccess: (_d, v) => { void qc.invalidateQueries({ queryKey: [KEY, v.patientId] }) },
  })
}
