/**
 * The treatment plan's PDF (docs/PLAN-TREATMENT-PLAN.md 8.6): HTML printed by
 * `wivo:html-to-pdf`, the same path as the patient's access copy. That window
 * runs with JavaScript off, so each option's map is the static mouthMapSvg.
 *
 * It holds: the clinic, the patient's name, the date, the doctor; each option
 * with its map, its lines, its total and the monthly amount (when the
 * clinic's own instalments are on), "{doctor} recommends" where the doctor
 * set it; the deposit sentence; "Prices valid until ..."; the doctor's note;
 * the version; once the plan is split (release 3), the chosen option's visits
 * and how the patient pays. All in the plan's language, from the patient
 * dictionary, never `t()`.
 *
 * It never holds a partner, a lab price, a cost, a lab note or a changed-price
 * marker: it is built only from PatientOptionView, which has no field for any
 * of them (shared/plan/patientView).
 *
 * The order (makePlanPdf): the export is recorded FIRST (sql/106, 176), then
 * the plan is presented (the `presented` snapshot and `plan_present`), and
 * only then is the file made. If either fails, there is no file.
 */
import { patientDoctor, pt, planDate, planMoney, type PatientOptionView, type PaymentRow, type PlanLang } from '@shared/plan'
import { tokensOf, type ThemeTokens } from '../../lib/themeTokens'

export interface PlanPdfInput {
  lang: PlanLang
  clinicName: string
  patientName: string
  doctorName: string | null
  /** Today, 'YYYY-MM-DD'. */
  today: string
  version: number
  /** The doctor's title for the plan. */
  title: string | null
  /** The doctor's note to the patient. */
  note: string | null
  validUntil: string | null
  deposit: number
  vat: 'included' | 'added' | 'mixed'
  options: readonly PatientOptionView[]
  /** Each option's static map (mouthMapSvg), in the options' order. */
  maps: readonly string[]
  /** Each option's smile illustration (a PNG data URL, made before: the PDF window runs no script); null or absent: none. */
  smiles?: readonly (string | null)[]
  /** The words under a smile illustration ("AI-generated illustration, not a shade match"), in the plan's language. */
  smileLabel?: string
  /** The theme's colours (H): its bg for the headings, warm for the option cards; the page stays white. Absent: Navy's. */
  theme?: ThemeTokens
  /** The chosen option's visits and how the patient pays, once the plan is split into visits (release 3). */
  schedule?: PlanPdfSchedule | null
}

export interface PlanPdfSchedule {
  /** The option's letter. */
  label: string
  visits: readonly { seq: number; day: string; time: string | null }[]
  rows: readonly PaymentRow[]
  total: number
}

/** The visits and the payments, in the plan's language (patient dictionary only). */
export function scheduleHtml(L: PlanLang, s: PlanPdfSchedule): string {
  const money = (n: number) => esc(planMoney(L, n))
  const instalments = s.rows.filter(r => r.kind === 'instalment').length
  let k = 0
  const what = (r: PaymentRow): string => {
    if (r.kind === 'deposit') return pt(L, 'depositRow')
    if (r.kind === 'all') return pt(L, 'payAllAtOnce', { n: r.visitSeq ?? 1 })
    if (r.kind === 'instalment') return pt(L, 'instalmentN', { n: ++k, count: instalments })
    return pt(L, 'payAtVisit', { n: r.visitSeq ?? '' })
  }
  return `
    <section class="sched">
      <h2>${esc(pt(L, 'visitsTitle', { label: s.label }))}</h2>
      <table>${s.visits.map(v => `<tr><td>${esc(pt(L, 'visitN', { n: v.seq }))}</td><td>${esc(planDate(L, v.day))}${v.time ? ` ${esc(v.time)}` : ''}</td></tr>`).join('')}</table>
      <h2>${esc(pt(L, 'scheduleTitle'))}</h2>
      <table>${s.rows.map(r => `<tr><td>${esc(what(r))}</td><td>${r.due ? esc(planDate(L, r.due)) : ''}</td><td class="num">${money(r.amount)}</td></tr>`).join('')}
        <tr class="sum"><td>${esc(pt(L, 'total'))}</td><td></td><td class="num">${money(s.total)}</td></tr></table>
    </section>`
}

const esc = (s: unknown): string =>
  String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

/** A smile illustration is ours (smileRender): a PNG data URL and nothing else. Anything else is left out. */
const safeImg = (url: string | null | undefined): string =>
  url && /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(url) ? url : ''

/** A map string is ours (mouthMapSvg): one SVG, no script, no link, no picture. Anything else is left out. */
const safeSvg = (svg: string | undefined): string =>
  svg && /^<svg[\s>]/.test(svg) && svg.endsWith('</svg>') && !/<(script|image|a|foreignObject|use)\b|\bon\w+=|href=/i.test(svg) ? svg : ''

export function planPdfHtml(i: PlanPdfInput): string {
  const L = i.lang
  const money = (n: number) => esc(planMoney(L, n))
  const doctor = i.doctorName?.trim() ? patientDoctor(L, i.doctorName) : ''
  const cols = Math.min(Math.max(i.options.length, 1), 2)

  const cards = i.options.map((o, n) => `
    <section class="opt${o.recommends ? ' rec' : ''}">
      ${o.recommends ? `<p class="badge">${esc(o.recommends)}</p>` : ''}
      <h2>${esc(o.heading)}</h2>
      ${o.subtitle ? `<p class="sub">${esc(o.subtitle)}</p>` : ''}
      <div class="map">${safeSvg(i.maps[n])}</div>
      ${safeImg(i.smiles?.[n]) ? `<figure class="smile"><img src="${safeImg(i.smiles?.[n])}" alt=""><figcaption>${esc(i.smileLabel ?? '')}</figcaption></figure>` : ''}
      ${o.lines.length ? `<ul>${o.lines.map(l => `<li>${esc(l)}</li>`).join('')}</ul>` : `<p class="muted">${esc(pt(L, 'noItems'))}</p>`}
      <p class="total"><span>${esc(pt(L, 'total'))}</span><span>${money(o.total)}</span></p>
      ${o.discount > 0 ? `<p class="muted small">${esc(pt(L, 'discountIncluded', { amount: planMoney(L, o.discount) }))}</p>` : ''}
      ${o.monthly ? `<p class="small">${esc(pt(L, 'monthly', { months: o.monthly.months, amount: planMoney(L, o.monthly.amount) }))}</p>` : ''}
    </section>`).join('')

  const vat = i.vat === 'included' ? pt(L, 'vatIncluded') : i.vat === 'added' ? pt(L, 'vatNotIncluded') : ''

  // Only #rrggbb reaches the stylesheet; anything else is Navy's.
  const navy = tokensOf('contrast')
  const col = (v: string | undefined, d: string) => (v && /^#[0-9a-fA-F]{6}$/.test(v) ? v : d)
  const th = { bg: col(i.theme?.bg, navy.bg), soft: col(i.theme?.soft, navy.soft), warm: col(i.theme?.warm, navy.warm) }
  // No theme (Light and the older themes): the PDF exactly as before H, so nobody on Light sees it change.
  const css = i.theme
    ? { rule: th.bg, head: `;color:${th.bg}`, card: `;background:${th.warm}`, rec: th.bg, badgeBg: th.soft, badgeInk: th.bg }
    : { rule: '#111', head: '', card: '', rec: '#0f766e', badgeBg: '#ccfbf1', badgeInk: '#134e4a' }

  return `<!doctype html><html lang="${esc(L)}"><head><meta charset="utf-8"><title>${esc(pt(L, 'pdfTitle'))}</title><style>
    @page{size:A4;margin:14mm}
    body{font-family:Inter,system-ui,sans-serif;font-size:10.5pt;color:#111;margin:0}
    header{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid ${css.rule};padding-bottom:8px;margin-bottom:12px}
    h1{font-size:18pt;margin:0${css.head}} .clinic{font-weight:700;font-size:12pt;margin:0 0 2px}
    dl{display:grid;grid-template-columns:auto auto;gap:2px 10px;margin:0;font-size:9.5pt} dt{color:#555} dd{margin:0}
    .grid{display:grid;grid-template-columns:repeat(${cols},1fr);gap:10px}
    .opt{border:1px solid #cbd5e1;border-radius:8px;padding:10px;break-inside:avoid${css.card}}
    .opt.rec{border:2px solid ${css.rec}}
    .badge{display:inline-block;margin:0 0 4px;padding:2px 8px;border-radius:999px;background:${css.badgeBg};color:${css.badgeInk};font-size:8.5pt;font-weight:700}
    h2{font-size:12.5pt;margin:0${css.head}} .sub{margin:2px 0 0;color:#444}
    .map{margin:6px 0;text-align:center} .map svg{max-width:100%;height:auto}
    .smile{margin:4px 0 6px;text-align:center} .smile img{width:100%;max-width:280px;border-radius:6px} .smile figcaption{font-size:8pt;color:#555;margin-top:2px}
    ul{margin:4px 0 6px;padding-left:16px} li{margin:1px 0}
    .total{display:flex;justify-content:space-between;font-weight:700;font-size:12pt;border-top:1px solid #e2e8f0;padding-top:5px;margin:4px 0 0}
    .muted{color:#555} .small{font-size:9pt;margin:2px 0}
    .legend{font-size:8.5pt;color:#555;margin:6px 0 0}
    .foot{margin-top:12px;font-size:9.5pt} .foot p{margin:3px 0}
    .sched{margin-top:12px;break-inside:avoid} .sched h2{margin:8px 0 4px}
    .sched table{border-collapse:collapse;width:100%;font-size:9.5pt} .sched td{padding:2px 6px;border-bottom:1px solid #e2e8f0}
    .sched .num{text-align:right;white-space:nowrap} .sched .sum td{font-weight:700;border-top:1px solid #111}
    .note{margin-top:10px;padding:8px;border-left:3px solid #94a3b8;background:#f8fafc;white-space:pre-wrap}
    </style></head><body>
    <header>
      <div><p class="clinic">${esc(i.clinicName)}</p><h1>${esc(pt(L, 'pdfTitle'))}</h1>${i.title?.trim() ? `<p class="sub">${esc(i.title.trim())}</p>` : ''}</div>
      <dl>
        <dt>${esc(pt(L, 'patient'))}</dt><dd>${esc(i.patientName)}</dd>
        <dt>${esc(pt(L, 'date'))}</dt><dd>${esc(planDate(L, i.today))}</dd>
        ${doctor ? `<dt>${esc(pt(L, 'doctorLabel'))}</dt><dd>${esc(doctor)}</dd>` : ''}
        <dt></dt><dd>${esc(pt(L, 'version', { n: i.version }))}</dd>
      </dl>
    </header>
    <div class="grid">${cards}</div>
    <p class="legend">${esc(pt(L, 'mapLegend'))}</p>
    ${i.schedule && i.schedule.visits.length ? scheduleHtml(L, i.schedule) : ''}
    ${i.note?.trim() ? `<div class="note"><strong>${esc(pt(L, 'noteFromDoctor'))}</strong><br>${esc(i.note.trim())}</div>` : ''}
    <div class="foot">
      ${i.deposit > 0 ? `<p>${esc(pt(L, 'deposit', { amount: planMoney(L, i.deposit) }))}</p>` : ''}
      ${i.validUntil ? `<p><strong>${esc(pt(L, 'validUntil', { date: planDate(L, i.validUntil) }))}</strong></p>` : ''}
      ${vat ? `<p class="muted">${esc(vat)}</p>` : ''}
    </div>
    </body></html>`
}

export interface PlanPdfSteps {
  /** recordExport('treatment_plan_pdf', 1, { options, language }): throws when it cannot be written. */
  record: () => Promise<void>
  /** present_treatment_plan: the snapshot, the status, the validity, `plan_present`. */
  present: () => Promise<{ prices_valid_until: string | null }>
  /** The document, with the validity the database set. */
  html: (validUntil: string | null) => string
  /** HTML to PDF (Electron); undefined in a browser, where the HTML itself is saved. */
  toPdf: (html: string) => Promise<Uint8Array | undefined>
  save: (fileName: string, data: Uint8Array, type: string) => void
}

/** Recorded first, presented second, the file last: no file without both entries. */
export async function makePlanPdf(steps: PlanPdfSteps, fileBase: string): Promise<void> {
  await steps.record()
  const presented = await steps.present()
  const html = steps.html(presented.prices_valid_until)
  const pdf = await steps.toPdf(html)
  const base = fileBase.replace(/[\\/:*?"<>|]/g, '').trim() || 'plan'
  if (pdf) steps.save(`${base}.pdf`, pdf, 'application/pdf')
  else steps.save(`${base}.html`, new TextEncoder().encode(html), 'text/html')
}
