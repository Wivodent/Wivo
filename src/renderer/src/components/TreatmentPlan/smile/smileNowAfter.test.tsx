/**
 * S3 (Kevin, 2026-12-04): Now / After changed nothing. The panel asks for a
 * different picture After than Now whenever an item has a shade: Now is the
 * natural shade with the missing teeth as gaps, After the items' shades and
 * the rest natural. The picture itself (WebGL) is not drawn here: what the
 * panel asks for is.
 */
import { describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { renderToStaticMarkup } from 'react-dom/server'
import { smileTeeth, smileTeethKey, type SmileTooth } from '@shared/smile'
import { smileItemsOf } from './smileItems'

const asked: (readonly SmileTooth[])[] = []
vi.mock('./useSmile', () => ({
  useSmileImages: (asks: ({ teeth: readonly SmileTooth[] } | null)[]) => {
    for (const a of asks) if (a) asked.push(a.teeth)
    return asks.map(() => ({ status: 'loading' }))
  },
}))
const { SmilePanel } = await import('./SmilePanel')

const service = { id: 's1', raviplaan: { marks: 'restoration', kind: 'tooth' } } as never
const option = { id: 'o', label: 'A', items: [{ service_id: 's1', teeth: [11, 21], arch: null, case_item: null, shade: 'A4', shade_later: false }] } as never

describe('S3: Now and After', () => {
  it('an item set to A4 on a service with no kind of restoration: After draws 11 and 21 in A4, the rest natural', () => {
    const items = smileItemsOf(option, new Map([['s1', service]]))
    expect(items[0]).toMatchObject({ teeth: [11, 21], shade: 'A4', restoration: null, mark: 'restoration' })
    asked.length = 0
    renderToStaticMarkup(<SmilePanel patient={{ sex: 'female', synniaeg: '1960-01-01', natural_shade: 'A2' }} missingToday={[46]} items={items}
      lang="en" today="2026-12-04" smile={{ face: {}, show: true }} onSmile={() => {}} canWrite optionLabel="A" />)
    expect(asked).toHaveLength(1)
    const after = asked[0]
    expect(after.find(t => t.fdi === 11)).toMatchObject({ shade: 'A4', planned: true })
    expect(after.find(t => t.fdi === 12)).toMatchObject({ shade: 'A2', planned: false })
    expect(after.find(t => t.fdi === 46)?.shown).toBe(false)
    const now = smileTeeth({ view: 'now', missingToday: [46], natural: 'A2', items })
    expect(smileTeethKey(now)).not.toBe(smileTeethKey(after))
    expect(now.every(t => t.fdi === 46 ? !t.shown : t.shade === 'A2')).toBe(true)
  })

  it('the panel draws the view the doctor pressed', () => {
    const src = readFileSync(join(__dirname, 'SmilePanel.tsx'), 'utf8')
    expect(src).toContain('smileTeeth({ view, missingToday: p.missingToday, natural: p.patient.natural_shade ?? null, items: p.items })')
    expect(src).toContain('onClick={() => setView(v)}')
  })
})
