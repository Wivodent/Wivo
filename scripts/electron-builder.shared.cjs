/**
 * electron-builder's configuration for the shared installer, build `wivo`
 * (scripts/build-shared.mjs, docs/UPDATES-CHANNEL.md). package.json's `build`
 * block, with these changes:
 *
 *  - no `.env` resource (nothing reads it at run time; shipping it would ship
 *    whatever the root .env holds);
 *  - the output goes to dist-wivo/, the installer is Wivo-Setup-<version>.exe
 *    (docs/PLAN-SELF-SERVE-ONBOARDING.md §5.1);
 *  - updates come from the shared channel, `https://updates.wivodent.com/stable`,
 *    never main's GitHub releases. The app moves the feed to its licence's
 *    channel (stable or beta) at run time (src/main/updater.ts pointFeed).
 *
 * The app's identity (appId, productName) stays main's, so an installed Wivo
 * is updated in place, never installed twice.
 */
const { build } = require('../package.json')

/** scripts/shared-build.mjs SHARED_SOURCE (a CommonJS file cannot import it; scripts/sharedBuild.test.ts compares). */
const FEED = 'https://updates.wivodent.com/stable'

module.exports = {
  ...build,
  directories: { ...build.directories, output: 'dist-wivo' },
  extraResources: build.extraResources.filter(r => r.from !== '.env'),
  artifactName: 'Wivo-Setup-${version}.${ext}',
  publish: [{ provider: 'generic', url: FEED }],
}
