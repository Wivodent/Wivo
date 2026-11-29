/** A member's name on pay screens: full name → sign-in (e-mail or username) → role. */
import { t } from '@shared/i18n' // not @/lib/i18n: node tests import this

export function personName(
  w: { full_name?: string | null; role?: string | null; org_role?: string | null },
  login?: string | null,
): string {
  return w.full_name?.trim() || login?.trim() || roleName(w)
}

function roleName(w: { role?: string | null; org_role?: string | null }): string {
  if (w.role === 'owner') return t('payPeople.owner')
  switch (w.org_role) {
    case 'admin': return t('payPeople.admin')
    case 'doctor': return t('payPeople.doctor')
    case 'technician': return t('payPeople.technician')
    case 'assistant': return t('payPeople.assistant')
    default: return t('payPeople.staff')
  }
}
