import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { possibleFirst } from './FlowNodeEditor'
import { describeError } from '../Patients/errors'
import { t } from '@/lib/i18n'

const src = (p: string) => readFileSync(join(__dirname, p), 'utf8')

describe('a step has one doer (sql/212)', () => {
  it("lists the step's possible people first, each list in its own order", () => {
    const team = [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }]
    expect(possibleFirst(team, ['d', 'b']).map(p => p.id)).toEqual(['b', 'd', 'a', 'c'])
    expect(possibleFirst(team, undefined).map(p => p.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it("the step editor chooses one person: a click replaces the doer, a second click clears it", () => {
    const editor = src('FlowNodeEditor.tsx')
    expect(editor).toContain('setNodePeople(steps, node, on ? [] : [p.id])')
    expect(editor).not.toContain('[...node.people, p.id]')
  })
  it('a second person refused by the database (WV004) reads as a plain sentence', () => {
    expect(describeError({ code: 'WV004', message: 'A step has one doer' })).toBe(t('flow.oneDoerOnly'))
  })
})
