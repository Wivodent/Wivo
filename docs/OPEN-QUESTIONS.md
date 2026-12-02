# Open questions

Questions from the work queue (docs/BUILD-LOG.md) that touch a locked or
approved decision. Each has its context and the conservative default that was
built until Kevin answers. Nothing here was changed in CLAUDE.md, docs/VISION.md,
wivo-2.0-spec.md or an approved plan.

---

1. **A build with its own address: when does RIGA-GO-LIVE.md B1.1 apply?**
   (step 1, part B)
   - **Context.** B1.1 (approved 2026-11-19) says a packaged build ignores
     `VITE_SUPABASE_*` even if something baked them in. Dentiks's installer is
     built with its address in (`npm run dist:clinic -- --clinic dentiks`),
     and Dentiks's installed licence has `api` and `org` but no connection. If
     B1.1 applied to it, Dentiks's next release would open on "Connect Wivo to
     your clinic" on every machine. docs/PLAN-SELF-SERVE-ONBOARDING.md §5.6 M2
     (2026-12-02) plans the bridge release instead: "takes its connection from
     the licence, refusing if it differs from the baked one".
   - **Built (conservative default).** A build with its own address keeps
     using it, and its licence restricts it through `api` as before. A licence
     that names a connection must name the same address, or the app refuses to
     connect (`licence-conn`, the M2 rule). Only a build without an address
     (main's, once CI writes none; the shared build) takes the licence's
     connection, and connects nowhere without one.
   - **To decide.** Whether B1.1 is read as "a build without an address of its
     own" until Dentiks has moved (M7), which is what is built, or whether the
     bridge release should already ignore the built-in address once Dentiks's
     M1 licence (with `conn`) is installed everywhere.

2. **Two licences on one day for Dentiks's desktops of 2.4.0** (step 1)
   - **Context.** Plan §8.4 says: "desktops with this plan's code take a
     licence with the same `iat` and a higher `seq`. Older desktops keep the
     day rule and take it the next day." The second sentence does not hold: a
     2.4.0 desktop compares the published licence's `iat` with its own, and a
     licence issued today is never "a later day" than one issued today, so it
     is never taken, not even tomorrow, until a licence of a later day is
     published.
   - **Built (conservative default).** The app accepts the same day with a
     higher `seq`. `make-license.mjs --publish --clinic <id>` keeps refusing a
     second licence of the same day (`not_newer`), because the per-clinic feed
     is read by 2.4.0 desktops. Pasting in Settings → Licence stays the way to
     fix a licence on the same day.
   - **To decide.** Whether the shared channel's publisher (`--publish-shared`,
     build step 4) may use `seq` from the start (its readers are all new
     builds), which is what the plan intends; and whether §8.4's sentence about
     older desktops should be corrected.
