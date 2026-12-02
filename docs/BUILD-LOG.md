# Build log

One entry per step of the work queue (Kevin, 2026-12-02). Each entry says
what was built, which migrations it added (written, **never applied**), and
what Kevin must test. Questions that would change a locked rule are in
docs/OPEN-QUESTIONS.md.

The baseline before step 0 (`testing` at `425abc2`): 347 test files, 4 119
tests green (`npx vitest run --mode unit`); both typechecks clean
(`npx tsc --noEmit -p tsconfig.node.json`, `-p tsconfig.web.json`).

---

## Step 0: can the release tool build 2.4.1 from `hotfix-2.4.1`?

**Yes, once the branch says 2.4.1. No change to the tool was needed.**

- `hotfix-2.4.1` (local and `origin`) is at `425abc2`: the Devices commit
  `350c40d` plus the two docs-only treatment plan commits.
- `releaseBranchProblem` (scripts/release-lib.mjs), run with the branch's real
  values:
  - **as it is now:** refused, because package.json on the branch says `2.4.0`
    and a hotfix branch is named after the version it releases;
  - **after the version bump to 2.4.1 on that branch:** accepted. The branch
    contains `4b32bf4`, the commit Dentiks's published 2.4.0 was built from
    (releases/dentiks/2.4.0/release.json), and 2.4.1 is above 2.4.0.
- **Kevin, on `hotfix-2.4.1`:**
  1. bump package.json to 2.4.1, add What's new;
  2. commit; the tree must be clean;
  3. run `npm run release -- --clinic dentiks`.
- **Note: the branch carries a migration,** sql/169 (`app_device_seen`).
  CLAUDE.md's hotfix rule says "no migration". The self-serve plan wants
  Devices released to Dentiks (§5.6, build step 1), so this is a deliberate
  exception. The tool does not check for migrations, and the release lists
  `169_app_devices.sql` as its new migration. Dentiks's owner must apply it
  before the Devices page shows anything. Until then the page shows the
  neutral "not available yet".
