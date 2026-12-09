import { useState } from 'react'
import {
  AlertTriangle, ChevronDown, ChevronRight, ChevronUp, Eye, EyeOff, Globe, Plus, Trash2,
} from 'lucide-react'
import type { PlanLang, PublicService } from '@shared/portal/publicService'
import { publicPriceRange, publicPlanSummary, publishIssues, publishProblems } from '@shared/portal/publicQuote'
import { useSettings } from '../../stores/useSettings'
import { useAuth } from '../../context/AuthContext'
import { useLicense } from '../../hooks/useLicense'
import { PlanDefaults } from './PlanPriceEditor'
import { ServiceEditor, issueText } from './ServiceEditor'
import { t } from '@/lib/i18n'

/**
 * Seaded → Patsiendi hinnakiri.
 *
 * A separate tab in the Kliinik group, deliberately NOT inside Hinnad. That
 * physical separation is the requirement: one list is what the lab charges the
 * clinic, the other is what the patient pays, and they are different numbers.
 *
 * The preview renders through the SAME publicPriceRange / publicPlanSummary the
 * edge function calls, so what the owner sees here is what the website shows.
 * Two renderers would drift, and this one is about money.
 */
export function PublicServicesSection() {
  const {
    settings, addPublicService, removePublicService, updatePublicService, movePublicService,
  } = useSettings()
  const [uus, setUus] = useState('')
  const [avatud, setAvatud] = useState<string | null>(null)
  // The clinic's language: a service's top-level words are in it (older builds and the website read them).
  const { clinic } = useAuth()
  const { moduleOn } = useLicense()
  const defLang: PlanLang = clinic?.default_language ?? 'et'
  // Online booking (readiness and hours) is its own page since 2.3.2: OnlineBookingSection.

  const teenused = [...settings.avalikudTeenused].sort((a, b) => a.jarjekord - b.jarjekord)
  const avaldatud = teenused.filter(service => service.avalik && publishProblems(service).length === 0).length

  const lisa = () => {
    if (!uus.trim()) return
    addPublicService(uus)
    setUus('')
  }

  return (
    <section>
      <div className="flex items-center gap-2 mb-1">
        <Globe size={14} className="text-accent" />
        <h3 className="text-sm font-semibold text-ink">{t('settings.patientPriceList')}</h3>
      </div>

      {/* Said once, loudly. Editing this list IS publishing. */}
      <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 mb-3 max-w-2xl">
        <AlertTriangle size={15} className="text-amber-500 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-xs text-ink-soft leading-relaxed">
          {t('settings.thisIsThe')}{' '}
          <strong className="text-ink">{t('settings.publicWebsitePriceList')}</strong>{' '}
          {t('settings.aPriceChangedHereBecomesVisible')}
        </p>
      </div>

      <p className="text-xs text-ink-faint mb-3">
        {t('settings.visibleOnTheWebsite')} <strong className="text-ink-muted">{avaldatud}</strong>{' '}
        {t('settings.serviceServices', { avaldatud })}
        {teenused.length > avaldatud && t('settings.draftOrWithIssuesDraftsOr', { teenused, avaldatud, value: teenused.length - avaldatud })}
      </p>

      {moduleOn('treatment_plans') && <PlanDefaults />}

      <div className="space-y-1.5 mb-3">
        {teenused.length === 0 && (
          <p className="text-xs text-ink-faint">
            {t('settings.noServicesTheWebsiteShowsNo')}
          </p>
        )}
        {teenused.map((service, idx) => (
          <ServiceRow
            key={service.id}
            teenus={service}
            avatud={avatud === service.id}
            isFirst={idx === 0}
            isLast={idx === teenused.length - 1}
            onToggle={() => setAvatud(avatud === service.id ? null : service.id)}
            onPatch={patch => updatePublicService(service.id, patch)}
            onRemove={() => removePublicService(service.id)}
            onMove={dir => movePublicService(service.id, dir)}
            defLang={defLang}
          />
        ))}
      </div>

      <div className="flex gap-2 max-w-md">
        <input
          value={uus}
          onChange={e => setUus(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); lisa() } }}
          placeholder={t('settings.newServiceNameEGDental')}
          className="input flex-1 text-sm"
        />
        <button
          type="button"
          disabled={!uus.trim()}
          onClick={lisa}
          className="btn-ghost text-xs border border-ink-faint/25 disabled:opacity-40"
        >
          <Plus size={13} /> {t('settings.add')}
        </button>
      </div>

    </section>
  )
}

function ServiceRow({
  teenus, avatud, isFirst, isLast, onToggle, onPatch, onRemove, onMove, defLang,
}: {
  teenus: PublicService
  defLang: PlanLang
  avatud: boolean
  isFirst: boolean
  isLast: boolean
  onToggle: () => void
  onPatch: (patch: Partial<PublicService>) => void
  onRemove: () => void
  onMove: (dir: 'up' | 'down') => void
}) {
  const [kustuta, setKustuta] = useState(false)
  // A6: each reason in the app's language, not "1 issue".
  const probleemid = publishIssues(teenus)
  const hind = publicPriceRange(teenus)
  const plaan = publicPlanSummary(teenus)

  return (
    <div className="overflow-hidden border-t border-ink-faint/15 first:border-t-0">
      <div className="flex items-center gap-2 px-2.5 py-2 hover:bg-bg-sidebar/60">
        <button type="button" onClick={onToggle} className="text-ink-faint">
          {avatud ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        </button>

        <button
          type="button"
          onClick={() => onPatch({ avalik: !teenus.avalik })}
          title={teenus.avalik ? t('settings.publicClickToHide') : t('settings.draftClickToPublish')}
          className={teenus.avalik ? 'text-emerald-600' : 'text-ink-faint'}
        >
          {teenus.avalik ? <Eye size={14} /> : <EyeOff size={14} />}
        </button>

        <button type="button" onClick={onToggle} className="flex-1 min-w-0 text-left">
          <p className="text-sm text-ink truncate">{teenus.nimi || t('settings.untitledService')}</p>
          <p className="text-[11px] text-ink-faint">
            {hind.tekst} · {plaan.visiite} {t('settings.visitVisits', { plaan })} · {plaan.kestusTekst}
            {probleemid.length > 0 && (
              <span className="text-orange-500 font-medium" data-row-issues> · {probleemid.map(issueText).join(' · ')}</span>
            )}
          </p>
        </button>

        <button type="button" onClick={() => onMove('up')} disabled={isFirst}
          className="p-1 text-ink-faint hover:text-ink disabled:opacity-25" title={t('settings.up')}>
          <ChevronUp size={13} />
        </button>
        <button type="button" onClick={() => onMove('down')} disabled={isLast}
          className="p-1 text-ink-faint hover:text-ink disabled:opacity-25" title={t('settings.down')}>
          <ChevronDown size={13} />
        </button>
        <button
          type="button"
          onClick={() => (kustuta ? onRemove() : setKustuta(true))}
          onBlur={() => setKustuta(false)}
          className={`p-1 ${kustuta ? 'text-red-500' : 'text-ink-faint hover:text-red-500'}`}
          title={kustuta ? t('settings.clickAgainToDelete') : t('settings.delete')}
        >
          <Trash2 size={13} />
        </button>
      </div>

      {avatud && (
        <div className="border-t border-ink-faint/15 p-3 bg-bg-sidebar/40">
          <ServiceEditor teenus={teenus} onPatch={onPatch} defLang={defLang} />
        </div>
      )}
    </div>
  )
}
