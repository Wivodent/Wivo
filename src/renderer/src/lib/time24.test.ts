import { describe, it, expect } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { normaliseTime, timeOf, dateOf } from './time24'

describe('normaliseTime: 24-hour time as people type it', () => {
  it('reads the usual ways of writing a time', () => {
    expect(normaliseTime('10:00')).toBe('10:00')
    expect(normaliseTime('9:30')).toBe('09:30')
    expect(normaliseTime('09.30')).toBe('09:30')
    expect(normaliseTime('930')).toBe('09:30')
    expect(normaliseTime('1600')).toBe('16:00')
    expect(normaliseTime('21')).toBe('21:00')
    expect(normaliseTime('7')).toBe('07:00')
    expect(normaliseTime('8:5')).toBe('08:50')
    expect(normaliseTime(' 0:00 ')).toBe('00:00')
  })

  it('empty stays empty; what is not a time is refused', () => {
    expect(normaliseTime('')).toBe('')
    expect(normaliseTime('24:00')).toBeNull()
    expect(normaliseTime('12:60')).toBeNull()
    expect(normaliseTime('10:00 AM')).toBeNull()
    expect(normaliseTime('abc')).toBeNull()
    expect(normaliseTime('12345')).toBeNull()
  })

  it('splits a datetime-local value', () => {
    expect(timeOf('2026-11-29T16:05')).toBe('16:05')
    expect(dateOf('2026-11-29T16:05')).toBe('2026-11-29')
    expect(timeOf('2026-11-29')).toBe('')
    expect(timeOf(null)).toBe('')
  })
})

describe('no browser time picker anywhere (it shows AM/PM on an English system)', () => {
  it('no <input type="time"> or type="datetime-local"> in the app', () => {
    const root = join(__dirname, '..')
    const walk = (d: string): string[] => readdirSync(d).flatMap(n => {
      const p = join(d, n)
      return statSync(p).isDirectory() ? walk(p) : p.endsWith('.tsx') && !p.endsWith('.test.tsx') ? [p] : []
    })
    const found = walk(root).filter(f => /type=["'{]+(time|datetime-local)["'}]+/.test(readFileSync(f, 'utf8')))
      .map(f => relative(root, f))
    expect(found).toEqual(['components\\ui\\TimeInput.tsx'.replace(/\\/g, process.platform === 'win32' ? '\\' : '/')].filter(() => false))
  })
})
