# 2.6.0 for Dentiks: the 2026 look (app only)

For Kevin. 2.6.0 is a visual release from `testing`, and it is frozen:
nothing new goes in. The 2026 look (docs/design/2026-look) with Wivo Glass
as the default, everyone's theme reset once to Wivo Glass, the menu in
groups that opens on hover when folded, Overview with the production steps,
Table and Done as views of Jobs, one rule for "due today" and "overdue", the
Danger zone for removing a person, and Payroll in three tabs (Earnings, Pay
rates as the one place to set pay, Payouts). What's new:
`release-notes/2.6.0/` (en, et, ru, lv; the Latvian and Russian are drafts,
docs/TRANSLATIONS-TO-REVIEW.md 4.0000000 to 4.00).

**Still no migration and no Edge Function.** Dentiks stays on schema
`214_start_takes_step.sql`; no file in `sql/` or `supabase/functions/` changed
since 2.5.0. Nothing is run on Dentiks's database. The theme reset needs no
database change either: the new look's marker rides in the settings each
person already has. Payroll's three tabs read and save the same pay rules as
before (the Earnings figures are checked against the old page:
src/renderer/src/dev/payrollEarnings.browser.test.ts).

## The order

| # | Step | Rough minutes |
|---|---|---|
| 1 | `testing` clean, `npm test` passing, **the version bump to 2.6.0 the last commit**. Not pushed. | 5 |
| 2 | **Build:** `npm run release -- --clinic dentiks`. It must report schema `214_start_takes_step.sql` and **no new migration**, and print the `riga` command (write it down). | 20 |
| 3 | **Sign** (YubiKey): `npm run release:sign -- --clinic dentiks`, no `--min-version` (2.5.0 and 2.6.0 run side by side on the same database). | 10 |
| 4 | **Publish:** `npm run release:publish -- --clinic dentiks`. | 5 |
| 5 | **Push `testing`** (app.wivodent.com and the test site build from it) and **`riga`** with the printed command, `git push origin <commit>:refs/heads/riga`, never forced (wivo.dentiks.lv builds from it). Cloudflare builds both in a few minutes. | 5 |
| 6 | **Desktop check in Wivo Glass** (one Dentiks computer, below). | 15 |
| 7 | **Phone check:** wivo.dentiks.lv shows What's new 2.6 once; Home lists the jobs and free steps; a job opens with its steps. | 5 |
| 8 | Tell Gary it is done; each person's theme is Wivo Glass now. The calmer Wivo and the others are in Settings → Language & look → Theme, and a slow computer can turn on Reduce transparency there (below). | – |

Nothing is pushed before the build and the signature are done (steps 2 to 4):
a failed build changes nothing anywhere.

## The desktop check (step 6), in Wivo Glass

On one Dentiks computer: Settings → Updates → Check now, install, restart,
sign in. Then:

1. **What's new 2.6** opens by itself, in the person's language.
2. **The theme is Wivo Glass** (the wave background, frosted cards), even
   for someone who had another theme: the one-time reset.
3. **The menu** is in groups (Work, People, Money, Lab). **Collapse menu**
   folds it to icons; pointing at it opens the full menu over the page, and
   it slides back without a flash.
4. **Overview:** the Production card lists the steps with their open jobs;
   a step opens the board filtered to it. The Due today tile, Today's plan
   and the Due today list agree.
5. **Jobs** shows Board, Table, Free steps, Done.
6. **Payroll** has Earnings, Pay rates, Payouts. On Earnings, a person's
   "How X is paid" only shows, with **Edit pay rates →**, which opens Pay
   rates with that person: all their rules, Edit, Remove, **Add rule**. Pay
   again on redo is a switch per step ("Paid again" / "Not paid"). Nothing
   is saved in this check.
7. **Statistics:** no tile's text runs past its edge ("Profit per job",
   "Done on time").
8. **Team:** a person's page ends with the Danger zone (open it, do not
   confirm).
9. Scrolling and opening a job feel smooth.

### If the computer is slow in Wivo Glass

Glass draws a frosted blur; an older or busy computer can feel slow with it.
Either is per person or per computer, and nothing else changes:

- **Reduce transparency** (this computer only): Settings → Language & look →
  Reduce transparency. Wivo Glass stays, without the blur and with more
  solid surfaces. Wivo turns it on by itself when a computer draws Glass
  slowly, and says so once ("Wivo Glass, lighter on this computer"); with
  graphics acceleration off it is always on.
- **The calmer Wivo** (this person): Settings → Language & look → Theme →
  Wivo. The navy menu and a warm page, no glass at all.

If several computers are slow, tell Gary before step 8 so the staff hear it
from him: the switch is theirs to turn.

## Why `riga` is now a fast-forward

`riga` (what wivo.dentiks.lv builds) is never committed to: it only points at
a commit already on `testing`, moved by a push that is never forced.

For 2.5.0 that could not be done as a plain move. `origin/riga`'s tip,
`9af5b03`, is a **merge commit**: it joined the 2.4.x hotfix line
(`3127eb2`, which held the 2.4.1 and 2.4.2 fixes) with `014e5e2` (2.5.0), and
its files are exactly 2.5.0's (its tree is `014e5e2`'s). `testing` has
`014e5e2` but not that merge, so a later `testing` commit was not a
descendant of `riga`, and pushing it to `riga` would have needed a force.

`testing` now contains riga's history: commit `f28eab5` is
`git merge -s ours origin/riga`. The `ours` strategy keeps `testing`'s files
exactly as they were (the tree before and after is the same, `ff622ca`); it
only records `9af5b03` as a parent. So every `testing` commit from here on
descends from `riga`'s tip, and step 5's push is an ordinary fast-forward.

If `riga` is ever moved again by a merge that `testing` lacks (a hotfix
released from its own branch), do the same once more after that release:
`git fetch`, then `git merge -s ours origin/riga` on `testing`, and check that
`git diff HEAD^1 HEAD` is empty.

## If something goes wrong

- **The build or the signature fails:** nothing was published or pushed;
  fix and run it again.
- **The desktop update misbehaves:** the clinic's computers stay on 2.5.0
  until they install; the database is unchanged, so 2.5.0 keeps working.
  Publish a 2.6.1 from `testing` with the fix. A slow computer is not a
  fault: Reduce transparency or the Wivo theme (above).
- **The phone misbehaves:** moving `riga` back would need a force push, so
  instead push a fixed `testing` commit to `riga` (a fast-forward).
