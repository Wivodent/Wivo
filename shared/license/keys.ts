/**
 * The licence keys every Wivo checks a licence against: the raw 32-byte
 * Ed25519 public keys, hex.
 *
 * In `shared/` because two programs verify a licence: the desktop's main
 * process (src/main/license.ts, Node's crypto) and the web app, which reads
 * its connection from `/connection` and checks it in the browser with
 * WebCrypto (shared/license/webVerify.ts; docs/PLAN-SELF-SERVE-ONBOARDING.md
 * §4.4). Public keys are public: being in a bundle costs nothing.
 *
 * TWO of them, not one, and on purpose: YubiKey C signs licences, D is its
 * spare (docs/YUBIKEYS.md). If C is lost, every clinic still has to be able to
 * get a NEW licence. Either key verifies; neither can sign an update, because
 * an update's signature covers different bytes (LICENCE_SIGNING_DOMAIN in
 * shared/license/token.ts).
 *
 * scripts/makeLicense.test.ts checks that the signing tool's keys are these.
 */
// From the YubiKey setup of 2026-11-19 (docs/YUBIKEYS.md): PIV slot 83 on each.
// The file key this replaces (`license-private.pem`) is no longer trusted.
export const LICENCE_PUBLIC_KEYS: readonly string[] = [
  '2238a030d6895e917a01e56228a2dc65e2e5a3e9b4a12fc16b66784edf48f5ca', // licence-C-217c4193 (YubiKey C, 38272295)
  'a9cf05454e01cbea598901624c7f8ad2770c8cc54c09ec131facf659ec1539f0', // licence-D-b61d3095 (YubiKey D, 38272284)
]
