# 2.6.1 for Dentiks and Wivo Network (app only)

For Kevin. 2.6.1 is frozen: nothing new goes in. In it: the start logo and one
loading screen on the desktop, the new phone app, the Jobs cards, and Wivo
Network's new look. What's new: `release-notes/2.6.1/` for staff (opens by
itself) and `release-notes/network/2.6.1/` for Network users (a text to send
them; the app does not show it). The Latvian and Russian are drafts,
docs/TRANSLATIONS-TO-REVIEW.md 4.000000 and 4.0000001.

**No migration and no Edge Function.** Dentiks stays on schema
`214_start_takes_step.sql`; no file in `sql/` or `supabase/functions/` changed
since 2.6.0. Nothing is run on Dentiks's database or on the Network's.

## What each step changes

| Step | What changes for people |
|---|---|
| Build, install here, sign | nothing |
| Publish | Dentiks's desktops update |
| Push `testing` | **Wivo Network** (app.wivodent.com) changes, and the test site |
| Push `riga` | Dentiks's phones (wivo.dentiks.lv) change |

## The order

| # | Step | Rough minutes |
|---|---|---|
| 1 | On `testing`, nothing uncommitted, `git log -1` says **2.6.1**. `npm test` passes. Not pushed. | 5 |
| 2 | **Build:** `npm run release -- --clinic dentiks`. It must report 2.6.1, schema `214_start_takes_step.sql` and **no new migration**. Write down the `riga` command it prints. | 20 |
| 3 | **Install the build on this computer** and check the start logo (below). If it is wrong, stop here: nothing has left this computer. | 5 |
| 4 | **Sign** (YubiKey): `npm run release:sign -- --clinic dentiks`, no `--min-version` (2.6.0 and 2.6.1 run side by side on the same database). | 10 |
| 5 | **Publish:** `npm run release:publish -- --clinic dentiks`. | 5 |
| 6 | **Push `testing`:** `git push origin testing`. This also ships Wivo Network. | 5 |
| 7 | **Push `riga`** with the command from step 2, `git push origin <commit>:refs/heads/riga`. The commit is the one `git rev-parse testing` shows. Never forced: it is a plain fast-forward from 2.6.0. | 5 |
| 8 | **The four checks** below. | 20 |
| 9 | Tell Gary it is done. Send Network users the text in `release-notes/network/2.6.1/`, if you want to tell them. | – |

## Step 3: the start logo, on this computer

Before anything is signed, because it only shows in an installed app
(`npm run dev` does not prove it).

1. Quit Wivo. Run `releases\dentiks\2.6.1\Wivo-dentiks-Setup-2.6.1.exe`.
2. Open Wivo from the Start menu and watch the start:
   - the Wivo logo draws itself, in **one** window;
   - it stays until a finished screen is there (your first page, or the
     sign-in screen), which then fades in;
   - **no** white or empty window, and **no** second spinner or loading screen
     after the logo.
3. Quit and open it once more: the same.

You do not have to sign in for this.

## Step 8: the four checks

Look only. Do not start or finish a real step, and do not send a real lab an
order or a file.

### 1. One desktop (a Dentiks computer)

1. Settings → Updates → Check now, install, restart. One loading screen with
   the logo, then the first page.
2. **What's new 2.6.1** opens by itself, in the person's language, with "On
   the computer" and "On the phone".
3. **Jobs → Board:** a card has at most one warning line, and a step with no
   jobs is a short column.

### 2. One clinic phone (https://wivo.dentiks.lv)

1. Cloudflare → `wivo-dentiks` → Deployments: the newest is green, from the
   pushed commit. On the phone, close the app fully and open it again.
2. It opens on **Today**, with **Your steps today**.
3. The round button at the top left opens the menu: **My jobs** is there and
   opens.
4. Open any job: its steps, and **one big button** at the bottom. Do not press
   it on a real job.

### 3. One Network desktop (https://app.wivodent.com, a window of at least 1024 px)

1. Cloudflare → `wivo` → Deployments: the newest is green, from the pushed
   commit.
2. The navy menu on the left. **My orders**: an order opens beside the list,
   with its price next to its status.
3. **Profile**: the line at the bottom says `Wivo Network · 2.6.1 · <commit>`.

### 4. One Network phone (https://app.wivodent.com)

1. Tabs at the bottom, with the round **+** in the middle.
2. Tap **+**: the tabs are gone and Back / Next is at the bottom. Leave the
   order: the tabs are back.
3. Open a sent order → **Add file** → pick any file: a sheet shows the file
   and the lab. Press **Cancel**. Nothing appears in the order's messages.

## If something goes wrong

- **The build, the start logo or the signature:** nothing was published or
  pushed. Fix and run it again. To put this computer back, run the 2.6.0
  installer from `releases\dentiks\2.6.0\`.
- **The desktop update misbehaves:** the computers that have not installed it
  stay on 2.6.0, and the database is unchanged, so 2.6.0 keeps working.
  Publish a 2.6.2 with the fix.
- **Wivo Network misbehaves:** Cloudflare → `wivo` → Deployments → the previous
  deployment → **Rollback to this deployment**. Nothing else is touched.
- **The clinic's phone misbehaves:** Cloudflare → `wivo-dentiks` → Deployments →
  the previous deployment → **Rollback to this deployment**. Do not move `riga`
  back: that would need a force push. The fix goes to `riga` as a later commit.
