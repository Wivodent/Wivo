/**
 * The job page's flow drawing uses a wide card (Kevin, 2026-12-14): its step
 * boxes grow from NODE_W up to MAX_NODE_W when there is room, instead of
 * leaving two thirds of the card empty at 1920. Where the drawing does not
 * fit at NODE_W, nothing changes (it scales down, then scrolls, as before),
 * and Add Job's flow keeps NODE_W.
 */
import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { nodeWidthFor, placeFlow, NODE_W, MAX_NODE_W } from './FlowGraph'

const read = (p: string) => readFileSync(join(__dirname, '..', p), 'utf8')

describe('the flow\'s step boxes on a wide card', () => {
  it('not measured yet, or no room: NODE_W, as before', () => {
    expect(nodeWidthFor(3, null)).toBe(NODE_W)
    expect(nodeWidthFor(3, 500)).toBe(NODE_W)    // 3 columns need 616 px: scaled, as before
    expect(nodeWidthFor(5, 1000)).toBe(NODE_W)
  })

  it('room to spare: wider, filling the card, never past MAX_NODE_W', () => {
    expect(nodeWidthFor(3, 700)).toBe(204)       // (700 − 28 + 30) / 3 − 30
    expect(nodeWidthFor(3, 1800)).toBe(MAX_NODE_W)
    expect(nodeWidthFor(1, 1800)).toBe(MAX_NODE_W)
    // At that width the drawing still fits: no scaling, no scroll.
    for (const [cols, avail] of [[3, 700], [4, 1100], [6, 1700]] as const) {
      const w = nodeWidthFor(cols, avail)
      expect(cols * (w + 30) - 30 + 28).toBeLessThanOrEqual(avail)
    }
  })

  it('placeFlow sets boxes at the width it is given', () => {
    const at = new Map([['a', { col: 0, row: 0 }], ['b', { col: 1, row: 0 }]])
    const { boxes } = placeFlow(at, () => 100, 240)
    expect(boxes.get('a')).toMatchObject({ x: 14, w: 240 })
    expect(boxes.get('b')).toMatchObject({ x: 14 + 240 + 30, w: 240 })
    expect(placeFlow(at, () => 100).boxes.get('b')).toMatchObject({ x: 14 + NODE_W + 30, w: NODE_W })
  })

  it('only the job page grows; Add Job\'s flow keeps its layout', () => {
    expect(read('JobDetail/JobSteps.tsx')).toContain('<FlowGraph grow ')
    expect(read('NewJobWizard/case/CaseFlow.tsx')).not.toMatch(/<FlowGraph[^>]*\bgrow\b/)
  })
})
