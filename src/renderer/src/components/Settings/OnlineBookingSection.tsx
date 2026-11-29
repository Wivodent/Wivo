/**
 * Settings → Online booking (2.3.2): its own page beside the Patient price
 * list, which keeps only the services. Two cards: whether online booking is
 * ready, and the hours the website may offer.
 *
 * The hours live in their own column (sql/061), read by the public edge
 * function and by nothing else in the app; owners and admins read them
 * through clinic_settings_private (sql/102).
 */
import { useEffect, useState } from 'react'
import { useSettings } from '../../stores/useSettings'
import { supabase, getActiveClinicId } from '../../lib/supabase'
import { fetchPrivateSettings } from '../../lib/clinicSettings'
import { BookingHoursSection, type BookingConfig } from './BookingHoursSection'
import { BookingReadiness } from './BookingReadiness'

export function OnlineBookingSection() {
  const { settings } = useSettings()
  const [broneering, setBroneering] = useState<BookingConfig | null>(null)
  const [clinicSlug, setClinicSlug] = useState<string | null>(null)

  useEffect(() => {
    const clinicId = getActiveClinicId()
    if (!clinicId) return
    void fetchPrivateSettings().then(async priv => {
      const value = priv ? priv.broneering : (await supabase
        .from('clinic_settings').select('broneering').eq('clinic_id', clinicId).maybeSingle()).data?.broneering
      setBroneering((value as BookingConfig) ?? {})
    })
    supabase.from('clinics').select('public_slug').eq('id', clinicId).maybeSingle()
      .then(({ data }) => setClinicSlug((data?.public_slug as string) ?? null))
  }, [])

  if (!broneering) return null
  const teenused = [...settings.avalikudTeenused].sort((a, b) => a.jarjekord - b.jarjekord)
  return (
    <>
      {/* First, because every one of these failures looks identical from the
          website: the form shows no times. */}
      <BookingReadiness slug={clinicSlug} teenused={teenused} broneering={broneering} />
      <BookingHoursSection value={broneering} onSaved={setBroneering} />
    </>
  )
}
