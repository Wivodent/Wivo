import { describe, it, expect } from 'vitest'
import { mentionQuery, mentionMatches, insertMention, mentionedIds, mentionParts } from './mentions'

const TEAM = [
  { id: 'ml', name: 'Mari-Liis Tamm' }, { id: 'ma', name: 'Mari Kask' }, { id: 'te', name: 'Tehnik' }, { id: 'dl', name: 'Dr. Meeme Luks' },
]

describe('mentions', () => {
  it('finds the "@…" being typed: at the start or after a space, not in an e-mail address', () => {
    expect(mentionQuery('Hi @Ma', 6)).toEqual({ start: 3, query: 'Ma' })
    expect(mentionQuery('@', 1)).toEqual({ start: 0, query: '' })
    expect(mentionQuery('mail a@b.ee', 11)).toBeNull()
    expect(mentionQuery('@Mari\nnext', 10)).toBeNull()
    expect(mentionQuery('no at here', 5)).toBeNull()
  })

  it('matches a word of the name; inserts "@Name " and moves the caret after it', () => {
    expect(mentionMatches(TEAM, 'mar').map(p => p.id)).toEqual(['ml', 'ma'])
    expect(mentionMatches(TEAM, 'liis').map(p => p.id)).toEqual(['ml'])
    expect(mentionMatches(TEAM, 'luks').map(p => p.id)).toEqual(['dl'])
    expect(mentionMatches(TEAM, '').length).toBe(4)
    expect(insertMention('Hi @Ma thanks', 3, 6, 'Mari-Liis Tamm')).toEqual({ text: 'Hi @Mari-Liis Tamm  thanks', caret: 19 })
  })

  it('the people still named in the text; one deleted from it is not mentioned', () => {
    expect(mentionedIds('@Mari-Liis Tamm margin is thin, @Tehnik', TEAM)).toEqual(['ml', 'te'])
    expect(mentionedIds('margin is thin', TEAM)).toEqual([])
    expect(mentionedIds('@Mari Kask, see this', TEAM)).toEqual(['ma'])
  })

  it('highlights the mentions of the message, the longest name first', () => {
    expect(mentionParts('@Dr. Meeme Luks glaze glossy?', [TEAM[3]])).toEqual([
      { text: '@Dr. Meeme Luks', mention: 'dl' }, { text: ' glaze glossy?' },
    ])
    expect(mentionParts('Done. @Mari-Liis Tamm print it slow', [TEAM[0], TEAM[1]])).toEqual([
      { text: 'Done. ' }, { text: '@Mari-Liis Tamm', mention: 'ml' }, { text: ' print it slow' },
    ])
    expect(mentionParts('plain', [])).toEqual([{ text: 'plain' }])
  })
})
