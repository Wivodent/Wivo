/** The question for a crown on a missing tooth (2.4.2). */
import { describe, expect, it } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { MissingToothDialog } from './MissingToothDialog'
import { t } from '@/lib/i18n'

describe('MissingToothDialog', () => {
  it('asks implant crown or bridge pontic, and names the bridge', () => {
    const html = renderToStaticMarkup(<MissingToothDialog ask={{ teeth: [15], restoration: 'crown', missing: [15], bridge: [14, 15, 16] }} onAnswer={() => {}} />)
    expect(html).toContain(t('caseMissing.askOne', { teeth: '15' }))
    expect(html).toContain(t('caseMissing.implant'))
    expect(html).toContain('role="alertdialog"')
    expect(html).not.toContain(t('caseMissing.noBridge'))
  })

  it('no tooth on both sides: the bridge is offered disabled, with the reason', () => {
    const html = renderToStaticMarkup(<MissingToothDialog ask={{ teeth: [18], restoration: 'crown', missing: [18], bridge: null }} onAnswer={() => {}} />)
    expect(html).toContain(t('caseMissing.noBridge'))
    expect(html).toMatch(/disabled=""/)
  })

  it('nothing to ask: nothing drawn', () => {
    expect(renderToStaticMarkup(<MissingToothDialog ask={null} onAnswer={() => {}} />)).toBe('')
  })
})
