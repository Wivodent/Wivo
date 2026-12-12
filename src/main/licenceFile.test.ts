import { describe, expect, it } from 'vitest'
import { licenceFileArg, licenceTokenFromFile } from './licenceFile'

const TOKEN = 'WIVO1.eyJ2IjoyfQ.c2ln'

describe('a .wivolicence file Wivo was opened with', () => {
  it('finds the file among the arguments Windows passes', () => {
    expect(licenceFileArg(['C:\\Program Files\\Wivo\\Wivo.exe', 'C:\\Users\\a\\Downloads\\Dentiks.wivolicence'])).toBe('C:\\Users\\a\\Downloads\\Dentiks.wivolicence')
    expect(licenceFileArg(['Wivo.exe', '"C:\\x\\Clinic.WIVOLICENCE"'])).toBe('C:\\x\\Clinic.WIVOLICENCE')
    expect(licenceFileArg(['electron', '.', '--allow-file-access-from-files'])).toBeNull()
    expect(licenceFileArg([])).toBeNull()
  })
  it('takes only the token, from a bare token or a licence.json, and nothing from a large or unreadable file', () => {
    const fs = (text: string, size = text.length) => ({ size: () => size, read: () => text })
    expect(licenceTokenFromFile('a.wivolicence', fs(`${TOKEN}\r\n`))).toBe(TOKEN)
    expect(licenceTokenFromFile('a.wivolicence', fs(JSON.stringify({ v: 1, clinic: 'dentiks', token: TOKEN })))).toBe(TOKEN)
    expect(licenceTokenFromFile('a.wivolicence', fs('no token here'))).toBeNull()
    expect(licenceTokenFromFile('a.wivolicence', fs(TOKEN, 10_000_000))).toBeNull()
    expect(licenceTokenFromFile('a.wivolicence', { size: () => { throw new Error('gone') }, read: () => TOKEN })).toBeNull()
  })
})
