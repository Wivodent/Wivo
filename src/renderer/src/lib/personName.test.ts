import { describe, it, expect } from 'vitest'
import { personName } from './personName'

describe('a member on pay screens: name, else sign-in, else role; never "Unnamed"', () => {
  it('in that order', () => {
    expect(personName({ full_name: 'Anna', role: 'worker' }, 'a@x.lv')).toBe('Anna')
    expect(personName({ full_name: '  ', role: 'worker' }, 'tehnik@tal')).toBe('tehnik@tal')
    expect(personName({ full_name: null, role: 'worker', org_role: 'technician' })).toMatch(/tehnik|technician/i)
    expect(personName({ full_name: '', role: 'owner' })).toMatch(/omanik|owner/i)
    expect(personName({ full_name: '', role: 'worker', org_role: null })).not.toMatch(/nimeta|unnamed/i)
  })
})
