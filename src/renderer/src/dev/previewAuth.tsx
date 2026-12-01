/**
 * DEV ONLY: the signed-in owner for the job page preview, with no session
 * (vite.job-preview.config.ts puts this file in place of context/AuthContext).
 */
import type { ReactNode } from 'react'

const clinic = {
  id: 'preview-clinic', name: 'Wivo Clinic', default_language: 'en' as const, country: 'EE', address: null, city: null, postal_code: null,
  phone: null, email: null, reg_code: null, vat_number: null, bank_name: null, bank_account: null, logo_url: null, public_slug: null,
  created_at: '2026-01-01', updated_at: '2026-01-01',
}
const user = { id: 'preview-user', email: 'owner@example.invalid' }
const profile = { id: 'preview-user', role: 'owner', clinic_id: 'preview-clinic', nimi: 'Kevin', full_name: 'Kevin' }

const value = {
  status: 'authenticated' as const, user, profile, clinic, profileFailure: null,
  displayName: 'Kevin', role: 'owner' as const, clinicId: 'preview-clinic', needsClinicSetup: false,
  signOut: async () => {}, refreshProfile: async () => {}, setClinic: () => {},
}

export type Clinic = typeof clinic
export function useAuth() { return value as never as typeof value & Record<string, unknown> }
export function AuthProvider({ children }: { children: ReactNode }) { return <>{children}</> }
export async function fetchClinic() { return clinic }
