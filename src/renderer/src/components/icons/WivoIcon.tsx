/**
 * Wivo's line icons (canvas board "Icons", Kevin 2.3.2): one module for the case rail,
 * restoration types, steps and production methods. 24px grid, stroke 1.8, currentColor.
 * Generated from the board (scratchpad gen_icons.py); change the board, then regenerate.
 */
import type { SVGProps } from 'react'
import { t, type MessageKey } from '@shared/i18n'

type El = ['path' | 'rect' | 'circle', Record<string, string>]
const ICONS = {
  crown: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z"}]] as El[],
  partial_crown: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z"}], ["path", {"d": "M12 4v6h6"}]] as El[],
  inlay: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z", "strokeOpacity": ".45"}], ["rect", {"x": "9.5", "y": "6.5", "width": "5", "height": "4", "rx": "1"}]] as El[],
  onlay: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z", "strokeOpacity": ".45"}], ["path", {"d": "M7 7.5c1.5-2 3-2.7 5-2.7s3.5.7 5 2.7v3H7z"}]] as El[],
  veneer: [["path", {"d": "M8 4c4 0 8 3 8 8s-2 8-4 8"}], ["path", {"d": "M12 4c-3 2-4 5-4 8s1 6 4 8"}]] as El[],
  bridge: [["path", {"d": "M2.5 8c0-2 1.5-3 3.5-3s3.5 1 3.5 3c0 2-.6 4-1 8H4c-.5-4-1.5-6-1.5-8zM14.5 8c0-2 1.5-3 3.5-3s3.5 1 3.5 3c0 2-1 4-1.5 8h-3c-.4-4-1-6-1-8z"}], ["path", {"d": "M9.5 8h5M9.3 11h5.4"}]] as El[],
  pontic: [["path", {"d": "M7 9c0-2.5 2.2-4 5-4s5 1.5 5 4c0 2.5-2 5-5 5s-5-2.5-5-5z"}], ["path", {"d": "M5 17h14", "strokeDasharray": "2 2"}]] as El[],
  missing: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11H7.6C6.8 14 6 12 6 9z", "strokeDasharray": "2.5 2.5"}]] as El[],
  implant_crown: [["path", {"d": "M7 6c0-1.7 2.2-3 5-3s5 1.3 5 3c0 1.7-.5 3-1 4H8c-.5-1-1-2.3-1-4z"}], ["path", {"d": "M9.5 10h5l-.6 11h-3.8z"}], ["path", {"d": "M9.7 13.5h4.6M9.8 17h4.4"}]] as El[],
  abutment_crown: [["path", {"d": "M7 5.5c0-1.6 2.2-2.8 5-2.8s5 1.2 5 2.8c0 1.4-.4 2.4-.8 3.2H7.8C7.4 7.9 7 6.9 7 5.5z"}], ["path", {"d": "M9.5 8.7h5v2.6h-5z"}], ["path", {"d": "M10 11.3h4l-.5 9.7h-3z"}], ["path", {"d": "M10.2 15h3.6M10.4 18h3.2"}]] as El[],
  ti_base: [["path", {"d": "M9 4h6v4H9z"}], ["path", {"d": "M7 8h10v3H7z"}], ["path", {"d": "M12 11v9"}], ["path", {"d": "M10 20h4"}]] as El[],
  multi_unit: [["path", {"d": "M8 3h8l-1 4H9z"}], ["path", {"d": "M10 7h4l-.6 13h-2.8z"}], ["path", {"d": "M10.2 11h3.6M10.4 14.5h3.2M10.6 18h2.8"}]] as El[],
  bar: [["path", {"d": "M3 8c3-2 6-3 9-3s6 1 9 3"}], ["path", {"d": "M3 8v3c3-2 6-3 9-3s6 1 9 3V8"}], ["path", {"d": "M5.5 11v8M9.5 9.5V20M14.5 9.5V20M18.5 11v8"}]] as El[],
  scan_body: [["rect", {"x": "8.5", "y": "3", "width": "7", "height": "9", "rx": "1.5"}], ["path", {"d": "M8.5 7h7"}], ["path", {"d": "M10 12h4l-.5 9h-3z"}]] as El[],
  guard: [["path", {"d": "M4 6c0 7 3.5 13 8 13s8-6 8-13"}], ["path", {"d": "M7.5 6c0 5 2 9 4.5 9s4.5-4 4.5-9"}]] as El[],
  denture_full: [["path", {"d": "M3 15c2-6 5-9 9-9s7 3 9 9"}], ["path", {"d": "M5 14.5c2 1.5 4.3 2.3 7 2.3s5-.8 7-2.3"}], ["path", {"d": "M7 10.5v3.4M10 8.5v6.6M14 8.5v6.6M17 10.5v3.4"}]] as El[],
  denture_partial: [["path", {"d": "M3 15c2-6 5-9 9-9s7 3 9 9"}], ["path", {"d": "M7 10.5v3.4M17 10.5v3.4"}], ["path", {"d": "M5 14.5c2 1.5 4.3 2.3 7 2.3s5-.8 7-2.3", "strokeDasharray": "2 2"}]] as El[],
  surgical_guide: [["path", {"d": "M4 7c0 6 3.5 11 8 11s8-5 8-11"}], ["circle", {"cx": "9", "cy": "11", "r": "1.6"}], ["circle", {"cx": "15", "cy": "11", "r": "1.6"}], ["path", {"d": "M9 3v4.5M15 3v4.5"}]] as El[],
  wax_up: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z"}], ["path", {"d": "M15.5 2.5l3 3-2 2"}]] as El[],
  tray: [["path", {"d": "M3 9h18v3c0 4-4 7-9 7s-9-3-9-7z"}], ["path", {"d": "M12 9V4h3"}]] as El[],
  temporary: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z"}], ["path", {"d": "M17 3.5l3 0M18.5 2v3"}]] as El[],
  scan: [["path", {"d": "M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3"}], ["path", {"d": "M4 12h16"}]] as El[],
  model: [["path", {"d": "M4 13h16v5H4z"}], ["path", {"d": "M6 13c0-3 1-5 2.5-5S11 10 11 13M13 13c0-3 1-5 2.5-5S18 10 18 13"}]] as El[],
  design: [["path", {"d": "M4 20l4-1 11-11-3-3L5 16z"}], ["path", {"d": "M14 7l3 3"}]] as El[],
  printing: [["path", {"d": "M5 3h14v5H5z"}], ["path", {"d": "M12 8v4"}], ["path", {"d": "M9 12h6l-1 2h-4z"}], ["path", {"d": "M4 20h16"}], ["path", {"d": "M8 20v-3h8v3"}]] as El[],
  milling: [["circle", {"cx": "12", "cy": "12", "r": "8"}], ["path", {"d": "M12 4v4M12 16v4M4 12h4M16 12h4"}], ["circle", {"cx": "12", "cy": "12", "r": "2"}]] as El[],
  sintering: [["path", {"d": "M5 20h14"}], ["path", {"d": "M6 20V10a6 6 0 0112 0v10"}], ["path", {"d": "M12 17c-1.5 0-2.5-1-2.5-2.3 0-1.6 2.5-3.7 2.5-3.7s2.5 2.1 2.5 3.7c0 1.3-1 2.3-2.5 2.3z"}]] as El[],
  cleaning: [["path", {"d": "M7 21l2-9h6l2 9z"}], ["path", {"d": "M10 12V5a2 2 0 014 0v7"}], ["path", {"d": "M4 6l2 1M3 10h2M20 6l-2 1M21 10h-2"}]] as El[],
  polishing: [["circle", {"cx": "9", "cy": "15", "r": "5"}], ["path", {"d": "M12.5 11.5L19 5"}], ["path", {"d": "M17 3l4 4"}], ["path", {"d": "M7 13l2 2"}]] as El[],
  staining: [["path", {"d": "M14 4l6 6-8 8H6v-6z"}], ["path", {"d": "M4 21c0-1.5 1-3 2-3s2 1.5 2 3"}]] as El[],
  layering: [["path", {"d": "M12 3l9 5-9 5-9-5z"}], ["path", {"d": "M3 12l9 5 9-5"}], ["path", {"d": "M3 16l9 5 9-5"}]] as El[],
  glazing: [["path", {"d": "M6 9c0-3 2.7-5 6-5s6 2 6 5c0 3-.8 5-1.6 11h-2.6l-.8-5h-2l-.8 5H7.6C6.8 14 6 12 6 9z"}], ["path", {"d": "M9 7.5c.7-1 1.7-1.5 3-1.5"}], ["path", {"d": "M19 2.5v3M17.5 4h3"}]] as El[],
  tryin: [["path", {"d": "M3 11l9-7 9 7"}], ["path", {"d": "M5 9.5V20h14V9.5"}], ["path", {"d": "M12 13c0-1.2 1-2 2.2-2s2 .8 2 2c0 1.5-1 2.5-2 3.5"}]] as El[],
  quality: [["circle", {"cx": "11", "cy": "11", "r": "7"}], ["path", {"d": "M16 16l5 5"}], ["path", {"d": "M8 11l2 2 4-4"}]] as El[],
  delivery: [["path", {"d": "M3 7h11v9H3z"}], ["path", {"d": "M14 10h4l3 3v3h-7"}], ["circle", {"cx": "7", "cy": "18", "r": "1.8"}], ["circle", {"cx": "17", "cy": "18", "r": "1.8"}]] as El[],
  done: [["circle", {"cx": "12", "cy": "12", "r": "9"}], ["path", {"d": "M7.5 12.5l3 3 6-6.5"}]] as El[],
  milled: [["path", {"d": "M12 3v7"}], ["path", {"d": "M9 6h6"}], ["path", {"d": "M10 10h4l-1 3h-2z"}], ["path", {"d": "M4 16h16v4H4z"}], ["path", {"d": "M8 16v-2h8v2"}]] as El[],
  printed: [["path", {"d": "M4 20h16"}], ["path", {"d": "M6 17h12M7 14h10M8 11h8M9 8h6"}], ["path", {"d": "M12 3v3"}]] as El[],
  pressed: [["path", {"d": "M12 3v8"}], ["path", {"d": "M8 7l4 4 4-4"}], ["path", {"d": "M5 14h14v6H5z"}]] as El[],
  layered: [["path", {"d": "M5 18c0-6 3-11 7-11s7 5 7 11"}], ["path", {"d": "M8 18c0-4 1.8-8 4-8s4 4 4 8"}], ["path", {"d": "M4 18h16"}]] as El[],
  cast: [["path", {"d": "M6 4h12l-2 6H8z"}], ["path", {"d": "M12 10v4"}], ["path", {"d": "M7 16h10v4H7z"}]] as El[],
} as const

export type IconKey = keyof typeof ICONS
export const ICON_KEYS = Object.keys(ICONS) as IconKey[]
export const isIconKey = (v: unknown): v is IconKey => typeof v === 'string' && v in ICONS

/** One icon. Decorative by default (aria-hidden); pass `title` to name it. */
export function WivoIcon({ name, size = 20, title, ...rest }: { name: IconKey; size?: number; title?: string } & SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8}
      strokeLinecap="round" strokeLinejoin="round" role={title ? 'img' : undefined} aria-label={title}
      aria-hidden={title ? undefined : true} focusable="false" {...rest}>
      {ICONS[name].map(([tag, attrs], i) => {
        const Tag = tag
        return <Tag key={i} {...attrs} />
      })}
    </svg>
  )
}

/** The icons a step can carry (the step library's picker). */
export const STEP_ICON_KEYS: readonly IconKey[] = [
  'scan', 'design', 'model', 'printing', 'milling', 'sintering', 'cleaning', 'polishing', 'staining',
  'layering', 'glazing', 'tryin', 'quality', 'delivery', 'done', 'wax_up', 'surgical_guide', 'implant_crown', 'crown',
]

/** The closest icon for a step by its name or key, in et / en / ru / lv. Null: none fits. */
export function stepIconFor(text: string): IconKey | null {
  const s = text.toLowerCase()
  const rules: [RegExp, IconKey][] = [
    [/skann|scan|скан|skenē/, 'scan'],
    [/disain|design|дизайн|dizain|modelleer|\bcad\b/, 'design'],
    [/mudel|model|модел/, 'model'],
    [/print|печат|druk/, 'printing'],
    [/frees|mill|фрез|frēz/, 'milling'],
    [/paagut|sinter|спека|sintr/, 'sintering'],
    [/puhast|clean|очист|tīrī/, 'cleaning'],
    [/poleer|polish|полир|pulē/, 'polishing'],
    [/värvi|stain|colou?r|окрас|krāso/, 'staining'],
    [/kiht|layer|нанесен|слой|slāņ/, 'layering'],
    [/glasuur|glaz|глазур|glazē/, 'glazing'],
    [/proov|try|примерк|pielaik/, 'tryin'],
    [/kvaliteet|quality|контрол|\bqc\b|kvalit/, 'quality'],
    [/üle ?and|saat|deliver|sent|ship|достав|отправ|piegād/, 'delivery'],
    [/valmis|done|ready|finish|готов|gatav/, 'done'],
    [/vaha|wax|воск/, 'wax_up'],
    [/juhik|guide|шаблон/, 'surgical_guide'],
  ]
  for (const [re, key] of rules) if (re.test(s)) return key
  return null
}

const ICON_NAME: Record<IconKey, MessageKey> = {
  crown: 'case.r.crown', partial_crown: 'case.r.partial_crown', inlay: 'case.r.inlay', onlay: 'case.r.onlay',
  veneer: 'case.r.veneer', bridge: 'case.r.bridge', pontic: 'icon.pontic', missing: 'case.r.missing',
  implant_crown: 'case.r.implant_crown', abutment_crown: 'icon.abutment_crown', ti_base: 'icon.ti_base',
  multi_unit: 'icon.multi_unit', bar: 'case.r.bar', scan_body: 'icon.scan_body', guard: 'icon.guard',
  denture_full: 'case.r.denture_full', denture_partial: 'case.r.denture_partial', surgical_guide: 'case.r.surgical_guide',
  wax_up: 'case.r.wax_up', tray: 'case.r.tray', temporary: 'case.r.temporary', scan: 'icon.scan', model: 'icon.model',
  design: 'icon.design', printing: 'icon.printing', milling: 'icon.milling', sintering: 'icon.sintering',
  cleaning: 'icon.cleaning', polishing: 'icon.polishing', staining: 'icon.staining', layering: 'icon.layering',
  glazing: 'icon.glazing', tryin: 'icon.tryin', quality: 'icon.quality', delivery: 'icon.delivery', done: 'icon.done',
  milled: 'case.m.milled', printed: 'case.m.printed', pressed: 'case.m.pressed', layered: 'case.m.layered', cast: 'case.m.cast',
}

/** An icon's name in the reader's language (the picker's labels). */
export const iconName = (k: IconKey): string => t(ICON_NAME[k])

/**
 * A step's icon: the one chosen in Settings → Job stages, else the closest by
 * its name (Disain → design, Printimine → printing …), else by its key. `''`
 * chosen means "no icon".
 */
export function stageIconOf(stage: { key: string; label: string; icon?: string | null }): IconKey | null {
  if (stage.icon === '') return null
  if (isIconKey(stage.icon)) return stage.icon
  return stepIconFor(stage.label) ?? stepIconFor(stage.key)
}
