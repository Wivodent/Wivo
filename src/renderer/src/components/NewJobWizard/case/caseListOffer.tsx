/**
 * "Add to your list?" (2.4.3): after a value is typed under "Other..." in a
 * case list (material, method, machine, implant system, platform, connection,
 * Ti base, scan body, design mode), a small offer under the field adds it to
 * the clinic's list (Settings -> Case setup; for a material, the one
 * materials list Settings -> Materials shows too).
 *
 * Offered only where a CaseListOfferContext is given: the app gives one to the
 * people who may change the clinic's lists (the owner, as the database allows:
 * clinic_settings_update_owner, sql/019). Without it (anyone else, the
 * previews, the tests, the Network form) nothing is offered.
 */
import { createContext, useContext } from 'react'
import { Plus } from 'lucide-react'
import { onList, type CaseCatalog, type ListKind } from '@shared/case'
import { FOCUS_RING } from '../wizardTheme'
import { t } from '@/lib/i18n'

export interface CaseListOffer {
  /** Adds the value to the clinic's list and saves it: the entry's id and the lists as saved, or null. */
  add: (kind: ListKind, value: string, systemId?: string | null) => { id: string; lists: CaseCatalog } | null
}

export const CaseListOfferContext = createContext<CaseListOffer | null>(null)

export const useCaseListOffer = (): CaseListOffer | null => useContext(CaseListOfferContext)

/** `Add "Locator" to your list? [Add to list]` under a typed value that is not on the list; nothing otherwise. */
export function AddToListOffer({ kind, value, lists, systemId, onAdded }: {
  kind: ListKind
  value: string | null | undefined
  /** The lists the field offers from (what is on them is not offered again). */
  lists: CaseCatalog
  /** A platform's implant system. */
  systemId?: string | null
  /** After the add: the new entry's id and the lists as saved, so the field can choose it. */
  onAdded?: (id: string, lists: CaseCatalog) => void
}) {
  const offer = useCaseListOffer()
  const v = (value ?? '').trim()
  if (!offer || !v || onList(lists, kind, v, systemId)) return null
  return (
    <p data-add-to-list={kind} className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-soft">
      <span>{t('caseLists.addOffer', { value: v })}</span>
      <button type="button" className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-accent px-2 font-semibold text-accent hover:bg-accent/10 ${FOCUS_RING}`}
        onClick={() => {
          const out = offer.add(kind, v, systemId)
          if (out) onAdded?.(out.id, out.lists)
        }}>
        <Plus size={14} aria-hidden="true" /> {t('caseLists.addYes')}
      </button>
    </p>
  )
}
