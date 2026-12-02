/**
 * A `.wivolicence` file opened from Explorer or the welcome e-mail
 * (docs/PLAN-SELF-SERVE-ONBOARDING.md §4.2, §7.7). The installer registers
 * the extension (package.json build.fileAssociations), so Windows starts Wivo
 * with the file's path in its arguments, or hands the arguments to the Wivo
 * already running ('second-instance').
 *
 * Only the token is taken from the file, and nothing is installed here: the
 * first-start screen (or Settings -> Licence) shows the clinic's name and
 * asks first. No Electron here, so licenceFile.test.ts runs it as it is.
 */
import { MAX_LICENCE_TEXT_BYTES, extractLicenceToken } from '../../shared/license/token'

export const LICENCE_FILE_EXTENSION = '.wivolicence'

/** The last argument that names a `.wivolicence` file, or null. */
export function licenceFileArg(argv: readonly string[]): string | null {
  for (let i = argv.length - 1; i >= 0; i--) {
    const a = (argv[i] ?? '').trim().replace(/^"(.*)"$/, '$1')
    if (a.toLowerCase().endsWith(LICENCE_FILE_EXTENSION) && !a.startsWith('-')) return a
  }
  return null
}

/**
 * The token in a licence file, or null: a missing file, one too large to be
 * a licence, or one without a token.
 */
export function licenceTokenFromFile(
  path: string,
  fs: { size: (p: string) => number; read: (p: string) => string },
): string | null {
  try {
    if (fs.size(path) > MAX_LICENCE_TEXT_BYTES) return null
    return extractLicenceToken(fs.read(path))
  } catch {
    return null
  }
}
