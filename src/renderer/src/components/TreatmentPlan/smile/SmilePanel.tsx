/**
 * The smile illustration in the plan builder (small): the option's teeth Now
 * or After it, on an illustrated face; under it the face in one click each
 * (woman or man, under 50 or 50+, beard, the drawing's skin tone) and
 * whether the patient and the PDF see it. It only draws what the doctor
 * chose: it has no shade or treatment control of its own.
 */
import { useMemo, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  FACE_TONES, cropAspect, faceDefault, faceOf, smileTeeth, smileText,
  type FaceAge, type FaceSex, type SmileItem, type SmileView,
} from '@shared/smile'
import type { PlanLang } from '@shared/plan'
import { t } from '@/lib/i18n'
import type { PlanSmile } from './planSmile'
import { useSmileImages } from './useSmile'
import { CROP } from './faceData'

/** The skin tones' swatches: data (the drawings' tones), the same in every theme. */
const TONE_SWATCH = ['#f3d9c4', '#e6bf9b', '#d19f76', '#a8724c', '#7a4e31', '#4f3222'] as const

export interface SmilePanelProps {
  patient: { sex?: string | null; synniaeg?: string | null; natural_shade?: string | null }
  missingToday: readonly number[]
  items: readonly SmileItem[]
  lang: PlanLang
  /** Today, YYYY-MM-DD (the age band). */
  today: string
  smile: PlanSmile
  onSmile: (fn: (s: PlanSmile) => PlanSmile) => void
  canWrite: boolean
  /** The option's letter (the picture's text for a screen reader). */
  optionLabel: string
}

const chip = (on: boolean) =>
  `min-h-[30px] rounded-lg border px-2.5 text-xs font-semibold disabled:opacity-60 ${on ? 'border-accent bg-accent/10 text-accent' : 'border-ink-faint/30 text-ink-soft hover:bg-bg-sidebar'}`

export function SmilePanel(p: SmilePanelProps) {
  const [view, setView] = useState<SmileView>('after')
  const def = faceDefault(p.patient, p.today)
  const face = faceOf(p.smile.face, def)
  const words = smileText(p.lang)
  const teeth = useMemo(
    () => smileTeeth({ view, missingToday: p.missingToday, natural: p.patient.natural_shade ?? null, items: p.items }),
    [view, p.missingToday, p.patient.natural_shade, p.items],
  )
  const [img] = useSmileImages([face ? { face, teeth, size: 512, stamp: words.label } : null])
  const setFace = (patch: Partial<PlanSmile['face']>) => p.onSmile(s => ({ ...s, face: { ...s.face, ...patch } }))
  const sex = face?.sex ?? p.smile.face.sex ?? def.sex
  const age = face?.age ?? p.smile.face.age ?? def.age

  return (
    <section className="space-y-2 rounded-xl border border-ink-faint/20 p-3" aria-label={t('smile.title')} data-plan-smile>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">{t('smile.title')}</h3>
        <div className="flex gap-1" role="group" aria-label={t('smile.view')}>
          {(['now', 'after'] as const).map(v => (
            <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={chip(view === v)} data-smile-view={v}>
              {t(v === 'now' ? 'smile.now' : 'smile.after')}
            </button>
          ))}
        </div>
      </div>

      <div className="mx-auto w-full max-w-[320px] overflow-hidden rounded-xl bg-bg-sidebar" style={{ aspectRatio: cropAspect(CROP) }}>
        {!face
          ? <p className="flex h-full items-center p-4 text-center text-xs text-ink-muted" data-smile-choose>{t('smile.chooseFace')}</p>
          : img.status === 'ready'
            ? <img src={img.url} alt={words.alt.replace('{label}', p.optionLabel)} className="h-full w-full object-cover" data-smile-image />
            : img.status === 'unavailable'
              ? <p className="flex h-full items-center p-4 text-center text-xs text-ink-muted" data-smile-unavailable>{t('smile.unavailable')}</p>
              : <p className="flex h-full items-center justify-center gap-2 text-xs text-ink-muted"><Loader2 size={14} className="animate-spin" /> {t('smile.drawing')}</p>}
      </div>
      <p className="text-[11px] text-ink-muted" data-smile-label>{words.label}</p>

      <div className="flex flex-wrap gap-1">
        {(['female', 'male'] as FaceSex[]).map(s => (
          <button key={s} type="button" aria-pressed={sex === s} onClick={() => setFace({ sex: s })} className={chip(sex === s)}>
            {t(s === 'female' ? 'smile.woman' : 'smile.man')}
          </button>
        ))}
        {([40, 65] as FaceAge[]).map(a => (
          <button key={a} type="button" aria-pressed={age === a} onClick={() => setFace({ age: a })} className={chip(age === a)}>
            {t(a === 40 ? 'smile.under50' : 'smile.from50')}
          </button>
        ))}
        {sex === 'male' && (
          <button type="button" aria-pressed={!!face?.beard} onClick={() => setFace({ beard: !face?.beard })} className={chip(!!face?.beard)} data-smile-beard>
            {t('smile.beard')}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={t('smile.tone')}>
        {FACE_TONES.map((n, i) => (
          <button key={n} type="button" aria-pressed={face?.tone === n} onClick={() => setFace({ tone: n })}
            title={t('smile.toneN', { n })} aria-label={t('smile.toneN', { n })} data-smile-tone={n}
            className={`h-7 w-7 rounded-full border-2 ${face?.tone === n ? 'border-accent ring-2 ring-accent/40' : 'border-ink-faint/30'}`}
            style={{ background: TONE_SWATCH[i] }} />
        ))}
      </div>
      <label className="flex items-center gap-2 text-xs text-ink-soft">
        <input type="checkbox" checked={p.smile.show} disabled={!p.canWrite} onChange={e => p.onSmile(s => ({ ...s, show: e.target.checked }))} data-smile-show />
        {t('smile.show')}
      </label>
      <p className="text-[11px] text-ink-faint">{t('smile.faceNotStored')}</p>
    </section>
  )
}
