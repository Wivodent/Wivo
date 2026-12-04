/**
 * Smile preview v1 (Kevin, 2026-12-04) on the screens: the builder's panel,
 * the option cards, the PDF and the presented snapshot. The picture itself
 * is drawn by WebGL and a canvas (smileRender), which these tests do not
 * have: they check what is shown around it, and the rules in the source.
 */
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { shownForSnapshot } from '@shared/plan'
import { SMILE_TEXT } from '@shared/smile'
import { t } from '@/lib/i18n'
import { planPdfHtml } from '../planPdf'
import { SmilePanel, type SmilePanelProps } from './SmilePanel'
import { smileItemsOf } from './smileItems'
import { FACE_MOUTHS } from './faces.gen'

const src = (f: string) => readFileSync(join(__dirname, f), 'utf8')
const PNG = 'data:image/png;base64,iVBORw0KGgo='

const panel = (more: Partial<SmilePanelProps>) => renderToStaticMarkup(<SmilePanel patient={{ sex: 'female', synniaeg: '1960-01-01' }}
  missingToday={[]} items={[]} lang="en" today="2026-12-04" smile={{ face: {}, show: true }} onSmile={() => {}} canWrite optionLabel="A" {...more} />)

describe('the builder\'s smile panel', () => {
  it('with sex and age known it draws (the default face); the label, Now / After, six tones, the face kept off the patient', () => {
    const html = panel({})
    expect(html).not.toContain('data-smile-choose')
    expect(html).toContain(SMILE_TEXT.en.label)
    expect(html).toContain('data-smile-view="now"')
    expect(html).toContain('data-smile-view="after"')
    expect((html.match(/data-smile-tone=/g) ?? []).length).toBe(6)
    expect(html).toContain(t('smile.faceNotStored'))
    expect(html).not.toContain('data-smile-beard')
  })
  it('no sex recorded (or "other"): the doctor chooses the face first', () => {
    expect(panel({ patient: { sex: 'other', synniaeg: '1960-01-01' } })).toContain('data-smile-choose')
    expect(panel({ patient: { sex: null, synniaeg: null } })).toContain('data-smile-choose')
  })
  it('a man: the beard is one click', () => {
    expect(panel({ patient: { sex: 'male', synniaeg: '1990-01-01' } })).toContain('data-smile-beard')
  })
})

describe('the patient sees it on the cards and in the PDF, with the label', () => {
  const base = {
    lang: 'lv' as const, clinicName: '', patientName: 'Anna', doctorName: null, today: '2026-12-11', version: 1, title: null, note: null,
    validUntil: null, deposit: 0, vat: 'included' as const,
    options: [{ id: 'a', label: 'A', heading: 'A', subtitle: null, lines: [], treatment: 1, discount: 0, total: 1, monthly: null, recommends: null }],
    maps: [''],
  }
  it('the PDF: the picture and the label under it, in the plan\'s language', () => {
    const html = planPdfHtml({ ...base, smiles: [PNG], smileLabel: SMILE_TEXT.lv.label } as Parameters<typeof planPdfHtml>[0])
    expect(html).toContain(`<img src="${PNG}"`)
    expect(html).toContain(SMILE_TEXT.lv.label)
  })
  it('the PDF takes only a PNG data URL: anything else is left out', () => {
    for (const bad of ['https://example.com/x.png', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,x" onerror="alert(1)']) {
      const html = planPdfHtml({ ...base, smiles: [bad], smileLabel: 'x' } as Parameters<typeof planPdfHtml>[0])
      expect(html, bad).not.toContain('class="smile"')
      expect(html).not.toMatch(/onerror|https:\/\/example/)
    }
    expect(planPdfHtml(base as Parameters<typeof planPdfHtml>[0])).not.toContain('class="smile"')
  })
  it('the option card shows the picture with the label; the builder passes the pictures only when "show" is on', () => {
    const options = src('../PlanOptions.tsx')
    expect(options).toContain('data-plan-smile-card')
    expect(options).toContain('{smileText(L).label}')
    const builder = src('../PlanBuilder.tsx')
    expect(builder).toContain('smile.show && smileFace')
    expect(builder).toContain('smiles, smileLabel: smileText(lang).label')
  })
  it('the presented snapshot records which face was shown, and nothing when none was', () => {
    expect(shownForSnapshot([], 'en', 'pdf', 0, { face: 'female-65-tone3' })).toMatchObject({ illustration: { face: 'female-65-tone3' } })
    expect(shownForSnapshot([], 'en', 'pdf', 0, null)).not.toHaveProperty('illustration')
    expect(shownForSnapshot([], 'en', 'pdf', 0)).not.toHaveProperty('illustration')
  })
})

describe('the rules in the source', () => {
  it('the one function that makes the picture always stamps the label in it', () => {
    const r = src('smileRender.ts')
    expect(r).toContain('ctx.fillText(r.stamp')
    expect(r.match(/toDataURL\(/g)).toHaveLength(1)
  })
  it('the face is the plan\'s presentation setting: kept under the plan\'s id on this computer, never written to the patient', () => {
    expect(src('planSmile.ts')).toContain('`wivo.planSmile.${planId}`')
    for (const f of ['../PlanBuilder.tsx', 'SmilePanel.tsx', 'planSmile.ts']) {
      expect(src(f), f).not.toMatch(/from\('patients'\)|useUpdatePatient|tone:\s*face.*patients/)
    }
  })
  it('every face has its mouth, and every mouth its picture', () => {
    const faces = Object.keys(FACE_MOUTHS)
    expect(faces).toHaveLength(36)
    for (const f of faces) {
      readFileSync(join(__dirname, '..', '..', '..', 'assets', 'smile', 'faces', `${f}.webp`))
      const m = FACE_MOUTHS[f]
      expect(m.right - m.left, f).toBeGreaterThan(150)
      expect(m.bottom - m.top, f).toBeGreaterThan(20)
    }
  })
  it('an item\'s shade is drawn unless it is "Decide later"; whitening comes from the price list\'s tick', () => {
    const svc = (id: string, raviplaan: object) => ({ id, raviplaan }) as never
    const items = smileItemsOf({
      id: 'o', label: 'A', title: null, subtitle: null, doctor_recommends: false, discount_pct: null, discount_amount: null, sort: 0,
      items: [
        { id: 'i1', service_id: 'crown', teeth: [11], arch: null, shade: 'A1', shade_later: true, case_item: null } as never,
        { id: 'i2', service_id: 'white', teeth: [], arch: null, shade: 'BL2', shade_later: false, case_item: null } as never,
      ],
    }, [svc('crown', { marks: 'restoration', restoration: 'crown' }), svc('white', { marks: 'none', valgendus: true })])
    expect(items[0]).toMatchObject({ shade: null, restoration: 'crown', whitening: false })
    expect(items[1]).toMatchObject({ shade: 'BL2', whitening: true, restoration: null })
  })
})
