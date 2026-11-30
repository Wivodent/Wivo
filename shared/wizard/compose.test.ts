/**
 * kirjeldus is the only place four wizard fields can be stored, so the exact
 * text it produces is a contract with the Edit page — that is what the user
 * reads back later.
 */
import { describe, expect, it } from 'vitest'
import { composeKirjeldus } from './compose'
import type { NewJobState } from './types'
import { createEmptyNewJobState } from './types'

const state = (over: Partial<NewJobState> = {}): NewJobState => ({
  ...createEmptyNewJobState(),
  ...over,
})

describe('composeKirjeldus', () => {
  it('is null when there is nothing to say', () => {
    expect(composeKirjeldus(state())).toBeNull()
    expect(composeKirjeldus(state({ description: '   ', notes: '\n' }))).toBeNull()
  })

  it('keeps the fixed line order', () => {
    const out = composeKirjeldus(state({
      description: 'Ülemine esihammas',
      jobTypes: ['Kroon', 'Sild'],
      materialByType: { Kroon: 'Crown HT', Sild: 'Ceramic Crown' },
      glaze: 'Matt',
      texture: 'Kerge',
      notes: 'Patsient tuleb reedel',
    }))
    expect(out).toBe([
      'Ülemine esihammas',
      'Materjalid: Kroon — Crown HT, Sild — Ceramic Crown',
      'Glasuur: Matt',
      'Tekstuur: Kerge',
      'Märkus: Patsient tuleb reedel',
    ].join('\n'))
  })

  it('omits every empty line rather than leaving blanks', () => {
    expect(composeKirjeldus(state({ glaze: 'Matt' }))).toBe('Glasuur: Matt')
  })

  it('says nothing when the whole job is one material', () => {
    expect(composeKirjeldus(state({
      jobTypes: ['Kroon', 'Sild'],
      materialByType: { Kroon: 'Crown HT', Sild: 'Crown HT' },
    }))).toBeNull()
  })

  it('trims what the user typed', () => {
    expect(composeKirjeldus(state({ description: '  Sild 14-16  ' }))).toBe('Sild 14-16')
  })
})

describe('composeKirjeldus in the clinic language', () => {
  it('uses the labels and finish words it is given (an English clinic reads no Estonian)', () => {
    const en = {
      materials: 'Materials', glaze: 'Glaze', texture: 'Texture', note: 'Note',
      finish: (v: string) => ({ Matt: 'Matte', Sile: 'Smooth' } as Record<string, string>)[v] ?? v,
    }
    expect(composeKirjeldus(state({ glaze: 'Matt', texture: 'Sile', notes: 'Friday' }), en))
      .toBe('Glaze: Matte\nTexture: Smooth\nNote: Friday')
  })
})

describe('composeKirjeldus: an item\'s own stump shade, glaze and texture', () => {
  const kase = {
    missing: [],
    items: [
      { id: 'a', too: 'Kroon', hambad: '11,21', restoration: 'crown' as const, finish: { dieShade: 'ND3', glaze: 'Läikiv', texture: 'Loomulik' } },
      { id: 'b', too: 'Laminaat', hambad: '13,12', restoration: 'veneer' as const },
      { id: 'c', too: 'Kroon', hambad: '36', restoration: 'crown' as const, finish: {} },
    ],
  }

  it('one line per item that has its own, naming its work and teeth; the job\'s lines unchanged', () => {
    expect(composeKirjeldus(state({ glaze: 'Matt', notes: 'Reedel', case: kase }))).toBe([
      'Glasuur: Matt',
      'Kroon 11, 21 — Köndivärv: ND3, Glasuur: Läikiv, Tekstuur: Loomulik',
      'Märkus: Reedel',
    ].join('\n'))
  })

  it('in the clinic language', () => {
    const en = {
      materials: 'Materials', glaze: 'Glaze', texture: 'Texture', note: 'Note', stump: 'Stump shade',
      finish: (v: string) => ({ Läikiv: 'Glossy', Loomulik: 'Natural' } as Record<string, string>)[v] ?? v,
    }
    expect(composeKirjeldus(state({ case: kase }), en)).toBe('Kroon 11, 21 — Stump shade: ND3, Glaze: Glossy, Texture: Natural')
  })
})
