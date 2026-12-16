# Translations to review: Latvian and Russian (2.5)

For a native speaker of Latvian or Russian who works in or with a dental
clinic or lab. Written 2026-12-05 on `testing`.

Every text below was **drafted by machine, without a native speaker**, to
make Wivo complete in both languages for the Dentiks 2.5 release:

| | Before | Drafted now | After |
|---|---|---|---|
| Latvian (`shared/i18n/lv.ts`) | 776 texts, Wivo Network only | **6 158** | every key |
| Russian (`shared/i18n/ru.ts`) | 4 267 | **2 665** | every key |

Already in all four languages before this round and **not** listed here: the
patient's own words for a plan (`shared/plan/patientText.ts`: the options on
the screen, the second screen, the PDF), the smile preview's label
(`shared/smile/text.ts`), the invoice e-mail (`shared/billing/mailTemplate.ts`)
and the Network client e-mails (`shared/network/clientMail.ts`). Their Latvian
is checked with docs/i18n/PLAN-LATVIAN.md, sections 4 and 5.

## 1. How to check

- **Where:** Russian shows in the app when a person's language is Russian
  (Settings → language). **Latvian is not offered in the app yet** (it needs a
  database change, docs/ROADMAP-2.5.md L2): until then, read Latvian here, or
  on Wivo Network's pages, which do offer it.
- **Order:** section 4 starts with What's new in 2.6.0 (4.00) and 2.5.0
  (4.0), which every Dentiks user reads on the update, then what a patient sees (the treatment plan,
  Present mode, the smile preview, the kiosk), then the rest of the app by
  screen. Section 2 lists the few words used across many screens: deciding
  them first saves correcting the same word in fifty places.
- **What may not change:** anything in `{curly braces}` (the app fills it
  in), the `${...}` parts of a formula, product names (Wivo, Wivo Network,
  Supabase), codes (A2, 0M1, FDI, PIN, QR), file formats (PDF, CSV).
- **The plan's words** (keys starting `plan.`, `planPrice.`, `smile.`) may
  never say "generate", "AI", "suggest", "best" or "recommended by Wivo" in
  any language: Wivo never recommends or ranks a treatment. "{doctor}
  recommends" is the one allowed form. A test fails otherwise.
- **How to send corrections:** write the key and the new text (a list or a
  spreadsheet is fine); Kevin or Claude changes the file. A key's English is
  in `shared/i18n/en.ts`.
- Each text is marked in its file: the lines after the comment
  "machine-drafted (2026-12-05)" in lv.ts and ru.ts. When a section is
  checked, say so, and the marker moves.

## 2. Decide first: words used on many screens

The drafts were written in parallel batches, so a few words differ between
screens. One choice each, then they are made the same everywhere:

| # | Language | English | Drafted as | Decide |
|---|---|---|---|---|
| 1 | lv | revision / remake (a job made again) | **Pārtaisījums** almost everywhere; **Labojums** in the workflow's pay | one word; "korekcija" is used for an *adjustment* after delivery |
| 2 | lv | bar (a framework on implants) | **sija** (treatment plan), **stienis** (tooth chart, Settings → Options), **karkass** (frameworks, Edit job) | one word for the bar; "karkass" for the framework itself? |
| 3 | lv | second factor (the authenticator code) | **Otrais solis** (Network), **otrais faktors** / **Divpakāpju pieteikšanās** (app) | one wording |
| 4 | lv | addressing the reader | **jūs** in every new text; older chat lines (`chat.*`, `jobTabs.*`) say **tu** | jūs everywhere? |
| 5 | lv | quotation marks | new texts „…"; older lines "…" | one style |
| 6 | lv | contractor / employment type | Pakalpojumu sniedzējs, Līgumdarbinieks, Sadarbības veids, Nodarbinātība | one word for "contractor", one for "engagement" |
| 7 | lv | the job board | tāfele, dēlis, pārskats | one word |
| 8 | lv | outstanding (money still to pay) | atlikums (invoices), Nesamaksāts (overview), Jāmaksā (patient export) | one word |
| 9 | lv | jaw joint (TMJ) | Žokļa locītava (TML) / (TMJ) | which abbreviation, if any |
| 10 | lv | pay (staff) | atalgojums, algas, apmaksa | "apmaksa" was kept for a client's payment |
| 11 | lv | option (a paid add-on of a work type) | **Opcijas** (kept apart from a plan's **variants**) | OK? |
| 12 | ru | Combined (calendar view) | the button **Вместе**; Settings' help text says «Комбинированном виде» | one name |
| 13 | ru | reference (payment reference) | «Номер платежа» (invoices), «Ссылка» (the invoice document) | one word |
| 14 | ru | cancelled (an invoice) | «Аннулирован» (the document), «Отменён» (status lists) | one word |
| 15 | ru | Outstanding | «Остаток» / «Остаток к оплате» | one word |
| 16 | lv, ru | dates written as patterns (`d MMM yyyy`, `d. MMMM yyyy`) | partly adapted | check once Latvian is an app language: the month names come from the date library |

The words decided for the Network earlier (abatments, starpposms, tonis,
Pieteikties / Iziet, …) are in docs/i18n/NETWORK-TERMS-REVIEW.md; the new
drafts follow them.

## 3. The translators' doubts, term by term

What each batch was least sure of. The draft is what the file says now.

### Latvian

| Key | English | Draft | Question |
|---|---|---|---|
| plan.stepFit, plan.jobDue, plan.jobNoFit, planPrice.labBufferDays | Fit (fit visit) | Uzstādīšana / uzstādīšanas vizīte | or "fiksācija", "nostiprināšana" |
| plan.framework | Framework (bar) | Karkass (sija) | "sija" or "balka" (settings uses "stienis": pick one) |
| plan.frameworkPerSpan, serviceEditor.unitSpan, perSpan, planPrice.unitBridge | span / bridge unit | tilta vienība | "posms" avoided (it means stage) |
| plan.acceptNote, plan.acceptedHash, planPrice.acceptHelp | fingerprint (SHA-256) | nospiedums | or "kontrolsumma", "digitālais nospiedums" |
| plan.cancelExplain | credit note | kredītrēķins | must match invoices |
| plan.labCostOwn | margin | marža | or "uzcenojums" |
| plan.payInstalmentsShort, errInstalmentsOff, planPrice.instalments | instalments | nomaksa; one instalment "iemaksa" \| |  |
| plan.bookingFeeCredit | online booking fee | tiešsaistes pieraksta maksa | "booking" = "pieraksts" throughout |
| plan.labHintStepsWhy, labHintPartnerWhy | middle value (median) | Vidus vērtība | "vidējā vērtība" (average) avoided on purpose |
| plan.labHintStepsWhy | (Reports, Step times) | (Atskaites, Soļu laiki) | screen names with no Latvian yet |
| plan.makeJobsNote, openInAddJob, shadeDecideInAddJob, planPrice.restoration | Add Job | „Pievienot darbu" | screen name |
| Settings paths in plan.* / planPrice.* | Settings → Patient price list, … | Iestatījumi → Pacientu cenrādis / Darba veidi un cenas / Tiešsaistes pieraksts; Rēķini → Maksājumu grafiki | must match the screens' own names |
| plan.mouth | The mouth | Mute | the patient map title in patientText is "Zobi" |
| plan.gapPerson | a person | izpildītājs \| |  |
| plan.inHouse | In-house | Pašu laboratorija \| |  |
| plan.thatDay | Already in the calendar on {day} | Kalendārā {day} jau ir \| |  |
| plan.jobsNotMade | visits board | vizīšu pārskatā \| |  |
| plan.rescheduleReason | Why (optional, …) | Kāpēc (nav obligāti, tiek saglabāts tikai tas, vai iemesls norādīts) | English unclear |
| planPrice.idlePinMin | Ask for a PIN on Accept after idle minutes | Prasīt PIN, pieņemot plānu, pēc tik minūšu dīkstāves (0: nekad) | reads with the number field beside it |
| smile.under50 | Under 50 | Līdz 50 \| |  |
| common.weekdayShort* | Mon…Sun | Pr, Ot, Tr, Ce, Pk, Se, Sv | letters P, O, T, C, P, S, S |
| serviceEditor.visitsHelp | Wivo never suggests one | Wivo tos nekad nepiedāvā \| |  |
| board.revision, calendarView.revision, every revision key | Revision | Pārtaisījums / pārtaisījumi | read as a remake; same word as "remake" |
| dashboard.revisionRate | Revision rate | Pārtaisījumu īpatsvars \| |  |
| dashboard.r | {revisions}r | {revisions}p | one-letter abbreviation |
| billing.thereMustBeAtLeast1 | instalment | iemaksa | or "maksājuma daļa" |
| dashboard.labour, labour2 | Labour | Darbaspēks | or "Darba samaksa" |
| dashboard.overheads | Overheads | Pieskaitāmās (izmaksas) \| |  |
| dashboard.contractor | Contractor | Līgumdarbinieks | or "Uzņēmuma līguma izpildītājs" (payExport uses "Pakalpojumu sniedzējs": pick one) |
| dashboard.onPayroll | On payroll | Štatā \| |  |
| dashboard.turnaround | Turnaround | Izpildes laiks \| |  |
| dashboard.workItem, workItems | work item | darba pozīcija / Pozīcijas \| |  |
| dashboard.gauge, gauges | Gauge | Mērītājs | or "Rādītājs" |
| dashboard.throughputAsALine | Throughput | Caurlaidspēja kā līkne \| |  |
| dashboard.isTheBenchKeepingUp | the bench | darbnīca | idiom |
| dashboard.allTimeRemakesIncludedAndHow | mouthfuls | cik pilnu muti | playful idiom |
| dashboard.profitMargin | Profit margin | Peļņas norma | "Marža" for the other margin keys |
| dashboard.debtorsTotal | Debtors | Debitori \| |  |
| dashboard.w, dashboard.h | W / H | P / A | platums / augstums |
| board.dMMM, calendarView.dMMM, dMMMMYyyy, dMMMYyyy | date patterns | "d. MMM", "d. MMMM yyyy" | date-fns patterns: check month forms once Latvian is an app language |
| dashboard.daysShort, customers.d | d | d. | day abbreviation |
| calendarView.edgeStage, fillJob | Edge = stage / Fill = job | Apmale = posms / Fons = darbs | legend wording |
| calendarView.slideSmoothly | Slide smoothly | Plūdena ritināšana \| |  |
| calendarView.book | Book | Pierakstīt | booking a visit request |
| dashboard.countsPayments + received3 + inThePeriodNotInvoicesIssued | one sentence in three pieces | "Uzskaita maksājumus" + "saņemtus" + " periodā, nevis…" | check it reads as one sentence on screen |
| customers.pricesHint | wins over | ir svarīgāka par | "takes precedence" |
| (general) | quotes | „…" | lv.ts's earlier lines use "…": pick one |
| jobDetail.revision, revisions | Revision | Pārtaisījums / Pārtaisījumi | or "korekcija", "labojums" |
| jobDetail.designerPay, technicianPay, payProjectionNote | pay (staff) | atalgojums | "apmaksa" kept for a client's payment |
| invoices.instalmentInstalments, splitIntoInstalments | instalment | iemaksa \| |  |
| invoices.paymentPlans | Payment plans | Nomaksas plāni \| |  |
| invoices.cancelInvoice | Cancel invoice | Anulēt rēķinu | legal word; payment plans use "atcelt" |
| invoices.createCreditNote | Credit note | kredītrēķins | accounting term |
| invoices.billTo | Bill to | Maksātājs | or "Saņēmējs", "Pircējs" |
| invoices.net | Net | Bez PVN | or "Neto" |
| invoices.buyerField_reg | registry code | reģistrācijas numurs \| |  |
| invoices.outstanding | Outstanding | atlikums \| |  |
| invoices.next, cancelled, paid3 | next / cancelled / paid | nākamā / atcelta / apmaksāta | feminine, for an instalment |
| dashboard.contributions | contributions | sociālās iemaksas | the employer's VSAOI |
| jobDetail.labour | labour {labour} | darba izmaksas {labour} \| |  |
| jobDetail.newConsumables | consumables | palīgmateriāli | or "izejmateriāli" |
| jobDetail.margin | Margin | Peļņas marža \| |  |
| jobDetail.theShadeOfThePreparedStump | ingot | sagatave | for press ceramics maybe "tablete" |
| wizard.options | Options | Opcijas | paid add-ons, not plan options |
| overview.dMMMMYyyy | d MMMM yyyy | unchanged | date pattern |
| wizard.allTeethAreIncludedByDefault (+ two pieces) | sentence in three pieces | "…uz katra zoba, kas" + "nav" + "šī darba daļa — …" | check on screen |
| jobDetail.partPaymentTheJobStays … isStillOwed | sentence in pieces | "Darbs paliek " + "neapmaksāts" + ", un atlikums" + amount + "vēl jāsamaksā." | check on screen |
| wizard.addedSkippedBecauseToAnotherWork, wizard.added | added / skipped | "pievienoti — {n}" | dash avoids agreement |
| importCSVButton.noJobsFoundMakeSureThere | "Patsient" column | kept „Patsient" | the CSV column name |
| patients.revision | Revision | Pārtaisījums | or "Labojums" |
| patients.kindInlay | Inlay / onlay | Ieliktnis / uzliktnis | some say "inlejs / onlejs" |
| patients.kindVeneer | Veneer | Venīrs | or "finieris" |
| patients.jawJointTMJ, tMJComplaints… | Jaw joint (TMJ) | Žokļa locītava (TMJ) | TMJ kept; patientExport uses "TML": pick one |
| patients.gDPRArt9… | GDPR Art. 9 | VDAR 9. panta īpašā kategorija \| |  |
| patients.fileCleaningNote | CT | DT \| |  |
| patients.y, patients.age | y / {age} y | g. / {age} g. \| |  |
| patients.rPatientSRightSide | R = patient's right side | R = pacienta labā puse | R kept: the chart draws that letter |
| patients.mouthOnHint | …Today shows the mouth now. | „Šodien" rāda muti tagad. \| |  |
| patients.toothEntryPrecision, precisionDay/Month/Year | Date known to the / Day / Month / Year only | Datuma precizitāte / Diena / Mēnesis / Tikai gads | reworded |
| overview.outstanding | Outstanding | Nesamaksāts | (invoices use "atlikums": pick one) |
| overview.eEEEDMMMMYyyy | date format | "EEEE, d. MMMM yyyy" | date-fns pattern |
| overview.overdueJobIsJobsAre | N jobs are overdue | N darbiem pārsniegts termiņš \| |  |
| settings.modulePayroll | Pay | Atalgojums \| |  |
| settings.expiredOfGraceLeftDayDays | grace days left | pagarinājuma laiks: vēl N dienas \| |  |
| settings.toothTeeth, volumePriceFromToothTeeth | from N tooth/teeth | zoba / zobiem \| |  |
| settings.itGoesStraightIntoSupabaseSecrets | Supabase secrets | Supabase noslēpumos (secrets) \| |  |
| settings.previewRecipient | Jane Smith | Anna Bērziņa | sample name |
| settings.noticeDays | Notice (days) | Iepriekš (dienas) \| |  |
| settings.revisionsNew | Revisions new | Pārtaisījumi pēc izmaiņām \| |  |
| settings.notAvailableN | {n} not available on this database yet | Šajā datubāzē vēl nav pieejams: {n} \| |  |
| settings.theMeasureIsTheWCAGContrast | 4.5 : 1 | 4,5 : 1 | decimal comma |
| tableView.revisions (and the other revision keys) | Revision(s) | Pārtaisījums / Pārtaisījumi | a redo of a job |
| settingsPage.options, optionsLibrary | Options / Option library | Opcijas / Opciju bibliotēka | a work type's paid add-on, kept apart from a plan's "variants" |
| settingsPage.newOptionPlaceholder | Metal bar | Metāla stienis | "stienis" as in case.r.bar (the plan uses "sija" for bar: pick one) |
| settingsPage.optionsLibraryInfo | titanium mesh | titāna sietiņš | dental term |
| settingsPage.takenOffTheMargin | margin | marža | or "peļņas norma" |
| settingsPage.overheads | Overheads | Pieskaitāmās izmaksas | or "Pastāvīgās izmaksas" |
| sidebar.payroll, workers.payroll | Payroll | Algas | or "Darba samaksa" |
| workers.payRules | Pay rules | Samaksas noteikumi \| |  |
| workers.takeHome | take-home | uz rokas \| |  |
| workers.engagement | Engagement | Sadarbības veids | employee or invoicing contractor (payExport has "Nodarbinātība": pick one) |
| workers.totalToClaim | Total to claim | Kopā pieprasāms | who claims from whom? |
| settingsPage.taxFreeAllowance | Tax-free allowance | Neapliekamais minimums \| |  |
| settingsPage.fundedPensionIIPillar | Funded pension (II pillar) | Fondētā pensija (2. līmenis) | Latvia says "level" |
| settingsPage.lvTaxRules | booklet / dependent | algas nodokļa grāmatiņa / apgādājamais \| |  |
| settingsPage.registryCode | Registry code | Reģistrācijas numurs \| |  |
| settingsPage.labJobsBoardClientsInvoices | board | dēlis | kanban board ("tāfele" elsewhere: pick one) |
| settingsPage.isTheOneTheCalendarUses | examples "Implantkroon" / "Kroon" | „Kronītis uz implanta" / „Kronītis" | Estonian examples replaced; the substring point still holds |
| settingsPage.eGKevinTreial, infoClinicCom | e.g. Kevin Treial / info@clinic.com | piem., Jānis Bērziņš / info@klinika.lv | localized placeholders |
| updateBanner.updatePulled, pulling | Update pulled / Pulling… | Atjauninājums lejupielādēts / Lejupielādē… | developer "git pull" banner |
| workers.m … workers.s2 | M T W T F S S | P O T C Pk S Sv \| |  |
| sidebar.stockNeedsAttention | {n} stock items need attention | Noliktavā jāpārbauda pozīcijas: {n} | reworded for any number |
| settingsPage.daysSuffix | days | dienām | dative; fits only its sentence |
| workers.underpaid | underpaid | nepietiekami samaksāts | long for a label |
| earnings.revisionRemake (all revision keys) | Revision (remake) | Pārtaisījums | no fixed term in lv.ts yet; or "korekcija", "atkārtota izgatavošana" |
| workers.lvTaxBooklet | Tax booklet with us | Algas nodokļa grāmatiņa pie mums | now the electronic booklet in the VID system: check the wording |
| workers.lvSocialEmployee | Social tax {pct}% | Sociālās iemaksas {pct}% | officially VSAOI, not a tax; short form used |
| workers.lvIncomeTax | Income tax | Iedzīvotāju ienākuma nodoklis | official IIN name, long for a label |
| payExport.contractor | Contractor (invoices) | Pakalpojumu sniedzējs (rēķini) | or "Uzņēmuma līguma izpildītājs" |
| payExport.engagement | Engagement | Nodarbinātība | "Nodarbinātības veids" clearer but longer |
| payExport.zipName, peopleFile, linesFile, payDownload.fileBase | pay-… | alga-…, -personas.csv, -rindas.csv | file names translated, kept ASCII |
| exports.regCode, partners.invitedBy | Registry code | Reģistrācijas numurs | Latvia says "numurs", not "kods" |
| dieShades.greyEGNonVitalTooth | non-vital tooth | devitāls zobs | clinical; plain "nedzīvs zobs" |
| dieShades.darkGreyEGMetalPost | metal post | metāla tapa | "metāla štifts" also common |
| jobCosts.consumables | Consumables | Palīgmateriāli | or "Izlietojamie materiāli" |
| payLine.stepRedo | redo {n} | atkārtojums {n} | the same idea as revision? |
| payLine.shared | shared by {n} | dalīts ar {n} | pay split between n people; maybe "dalīts starp {n}" |
| partners.shareStock | consignment goods in each other's stores | konsignācijas preces vienam otra noliktavās | warehouses or shops? |
| partners.statusSuspended, partners.pause | Paused / Pause | Apturēta / Apturēt | "Pauzēt" more colloquial |
| partners.referral | Referral | Nosūtījums | a patient referral to the partner |
| usePermissions.seesAllJobsOnTheBoard | board | tāfelē | the kanban board; or "pārskata panelī" |
| customTheme.insetSurface | Inset surface | Iegremdēta virsma | theming term, no settled Latvian |
| customTheme.accentColourHover | (hover) | (norādot) | or "(uzvirzot kursoru)" |
| customTheme.softText, mutedText | Soft / Muted text | Maigs / Blāvs teksts | hard to tell apart |
| mfa.keyApple, scanApple, keyMicrosoft, keyGoogle | the authenticator apps' menu names | Paroles, Kodi, Ievadīt iestatīšanas atslēgu, Cits konts, … | guesses: check against the apps' real Latvian menus |
| mfa.*, workers.mfaReset*, partners.needMfa | Two-factor sign-in, second factor | Divpakāpju pieteikšanās, otrais faktors | lv.ts's Network uses "Otrais solis" |
| files.sharedWarnXray | X-ray and CT | Rentgens un DT | DT = datortomogrāfija |
| (general) | — | formal "jūs" used everywhere | parts of lv.ts (chat.*, jobTabs.*) use informal "tu": pick one |
| files.typeCt, files.sharedWarnXray | CT scan | DT skenējums | DT = datortomogrāfija |
| patientExport.healthNote | Special category data (GDPR Art. 9) | Īpašu kategoriju dati (VDAR 9. pants) | VDAR = the Latvian name for GDPR |
| patientExport.tmj | Jaw joint (TMJ) | Žokļa locītava (TML) | is TML the usual abbreviation? |
| patientExport.treatmentNotes | Treatment notes | Ārstēšanas piezīmes | Russian has "Медицинская карта" |
| patientExport.occlusion | Occlusion | Sakodiens | or "Oklūzija" |
| patientExport.open | Open (invoice amount) | Jāmaksā | "still to pay" |
| patientExport.shadeStump, auditField.stumpShade | stump shade | celms / Celma tonis | the prepared tooth stump |
| audit.remake, audit.fRevisions, auditField.remake* | Remake | Pārtaisījums | no fixed noun yet; workflow.payMuudatus "Revision" = "Labojums": pick one |
| audit.claim | Owner claim / claim code | Īpašnieka konta izveide / īpašnieka kods | follows the Russian |
| audit.pinUnlockAccept | accept screen | pieņemšanas ekrāns | the screen where the plan is accepted |
| audit.passwordSetDetail, notifications.mfaRemovedLast, mobile.sessionNote, workflow.iStarted | signed out / I started | izrakstīts / Esmu sācis | masculine forms |
| stock.lot | Lot | Partija | a batch of goods |
| stock consignment / buy out | Consignment / Buy out | Konsignācija / Izpirkt \| |  |
| stock.count, tabInventory, startCount | Count / Inventory | Inventarizācija, Skaitīt tagad \| |  |
| stock.correct, kindAdjust | Correct / Correction | Koriģēt / Korekcija \| |  |
| stock.at | At (partner column) | Atrodas pie \| |  |
| testCopy.production, devProduction, devLabel | production / DEVELOPMENT BUILD | RAŽOŠANAS VIDI / IZSTRĀDES VERSIJA | IT usage |
| workflow.payToo | Piecework | Gabaldarbs \| |  |
| workflow.impressionConventional | Conventional impression | Tradicionāls nospiedums \| |  |
| notifications.pushMe | Push to my phones | Sūtīt uz maniem tālruņiem \| |  |
| audit.toothTreatment | under treatment | ārstēšanā \| |  |
| orders.statInProgressSub | on the board | uz dēļa | the job board |
| workflow.problemStageTwice etc. | template | veidne | "šablons" is taken by "Ķirurģiskais šablons" |
| delivery.addRemake, feedback.* | remake | pārtaisījums | or "atkārtota izgatavošana" |
| feedback.adjustAsked, clientAdjust, nAdjustments | adjustment | korekcija | fits "Vajag koriģēt" |
| feedback.fittedOn | Fitted on {date} | Uzstādīts {date} | as network.progressFitted |
| feedback.rateInput | the input (scan, information) | saņemtos datus | loose |
| autoInvoice.triggerReceived, triggerFitted | confirms Received / Fitted | apstiprina, ka darbs saņemts / der \| |  |
| invoiceSettings.regCode | Registry code | Reģistrācijas numurs \| |  |
| framework.invoicedDown | credit note | kredītrēķins | the menu path must match the Invoices screen |
| framework.doneRemoveBody | leaves the work done on it behind | paveiktais darbs paliek neizmantots | English unclear |
| framework.unitSpan | Per unit of its span | Par katru tā garuma vienību \| |  |
| orders.options, optionDoers.title | Options | Opcijas \| |  |
| orders.template | Make the job with | Izveidot darbu ar \| |  |
| orders.refShort | Ref | Atsauce \| |  |
| settingsHome.sectionMoney, setup.pay | pay | algas \| |  |
| team.roleSecretary | Secretary | Sekretārs | or "Reģistratore", "Administrators" |
| team.login | Login | Pieteikšanās \| |  |
| team.errorMfa | second factor | otrais faktors | Network says "Otrais solis" |
| authConfirm.deadLink, team.emailAccountPassword | "Forgot password?" | „Aizmirsāt paroli?" | must match the sign-in screen |
| authConfirm.inviteIntro | sign-in code app | pieteikšanās kodu lietotne \| |  |
| orders.markSentTextOrder | Your order is on its way | „Jūsu pasūtījums ir ceļā" | matches network.noticeSent |
| catalogue.kindGuard | Guards and appliances | Kapes un aparāti \| |  |
| picturePicker.iconLaminate | Laminate | Lamināte | may overlap with "Venīrs" |
| picturePicker.iconRetainer | Retainer | Retainers | or "fiksators" |
| conflict.fRevisions, payWords.forRemakes | Revisions / remakes | Pārtaisījumi / par pārtaisījumiem \| |  |
| workflow / flow keys | workflow / flow | darbplūsma / plūsma | no settled term |
| payrollTabs.payouts | Payouts | Izmaksas | same word as "costs" (conflict.fCosts) |
| payrollTabs.rates | Pay rates | Likmes | elsewhere "apmaksas likmes" |
| payRules.onWork, payRules.forStep | on / for | darbiem / par | one-word labels inside a row |
| payRules.howPaid | How {name} is paid | Kā tiek maksāts darbiniekam {name} \| |  |
| payRules.doublePayHere | both pay | tiek maksāts pēc abiem \| |  |
| payRates.makeClinicRateFor | Make it the clinic rate for | Padarīt par klīnikas likmi: \| |  |
| payBulk.copyAll, copyTicked | Copy … to: | Kopēt … darbiniekiem: \| |  |
| caseHistory.anEarlierJob | an earlier job | iepriekšēja darba | genitive, for "no {job}" |
| jobEdit.barNotInFlow | bar | Karkasa | (bar is "sija", "stienis" or "karkass" in places: pick one) |
| claim.code | Claim code | Īpašnieka kods \| |  |
| stepTimes.lead, stepTimes.wait | Lead time / Wait | Kopējais laiks / Gaidīšana \| |  |
| devices.build | Build | Būvējums \| |  |
| caseSetup.title | Case setup | Darbu iestatīšana | "case" as jobs |
| payRules.modelHelp | the M toggle | pārslēgs M \| |  |
| conflict.reloadHint | Reload shows … | „Pārlādēt" parāda … \| |  |

### Russian

| Key | English | Draft | Question |
|---|---|---|---|
| calendarView.jobs2, calendarView.visits3 | jobs / visits (after a count?) | работы / визиты | after 5 or more it should be «работ» / «визитов»: check on screen |
| calendarView.late | late | с опозданием | or «опоздание» |
| calendarView.combined | Combined | Вместе | or «Совмещённый» |
| calendarView.edgeStage, fillJob | Edge = stage / Fill = job | Рамка = этап / Заливка = работа | colour legend |
| calendarView.arrivedHandedOver | Arrived / handed over | Пришёл / передано \| |  |
| calendarView.handledBy | · handled by {value} | · обработал(а) {value} \| |  |
| calendarView.notSuitableKeptOnRecordDeleted | Not suitable — kept on record… | Не подходит — сохраняется, удаляется через 90 дней | shortened |
| calendarView.dentist | Dentist | Врач | ru.ts also uses «стоматолог» |
| customers.billing | Billing | Расчёты | or «Оплата» |
| dashboard.original, original2 | original (vs revisions) | первичные \| |  |
| dashboard.workItem, workItems | work item | позиция работы / Позиции \| |  |
| dashboard.labour, labour2 | Labour | Оплата труда \| |  |
| dashboard.in, out | In / Out | Приход / Расход \| |  |
| dashboard.charged | Charged | Выставлено \| |  |
| dashboard.r | {revisions}r | {revisions}п \| |  |
| dashboard.debtorsTotal | Debtors total | Задолженность всего \| |  |
| dashboard.dormantClients, newDormant | dormant | Неактивные | or «спящие» |
| dashboard.profitMargin | Profit margin | Рентабельность | kept apart from «Маржа» |
| dashboard.isTheBenchKeepingUp | Is the bench keeping up | Успевает ли производство \| |  |
| dashboard.fullTeethPerJobMouthMouths | full mouths | полных комплектов зубов | a joke metric |
| dashboard.favourites | Favourites | Чаще всего \| |  |
| dashboard.contributions | contributions | отчисления \| |  |
| dashboard.employment | Employment | Занятость | or «Тип занятости» |
| invoices.billTo | Bill to | Плательщик \| |  |
| invoices.reference | Reference | Номер платежа | or «Назначение платежа» |
| invoices.d | d | дн. \| |  |
| invoices.due | due | срок оплаты | lone label |
| invoices.invoicesOneAMonthEach | {instalments} invoices… | Счетов: {instalments}, … | reworded to avoid a plural |
| invoices.soOutstandingGoesDownWithEvery, overview.outstanding | Outstanding | Остаток / Остаток к оплате | must match the column name |
| patients.y | y (age) | г. | or «лет» |
| patients.indentRevisionTotal | indent = revision · total | отступ = переделка · итог | legend meaning unclear |
| patients.teethWorkedOn | Teeth worked on | Зубов с работами \| |  |
| patients.clickAToothTreatedMissingHealthy | Treated → Missing → Healthy | Лечён → Отсутствует → Здоров | must match the tooth-state labels |
| patients.angleClassContactsOcclusion | Angle class | Класс по Энглю \| |  |
| patients.jawJointTMJ | Jaw joint (TMJ) | Височно-нижнечелюстной сустав (ВНЧС) | long for a label |
| settings.modulePayroll | Pay | Оплата | or «Зарплата» |
| settings.plan, licenceUpdated.plan | Plan (licence tier) | Тариф \| |  |
| settings.withNobodyCheckingItOffThe | “Requests” / “Book” | «Заявки» / «Записать» | page and button names not settled |
| settings.volumePrices, addTier | Volume prices / tier | Цены за объём / ступень \| |  |
| settings.toothTeeth, volumePriceFromToothTeeth | tooth/teeth after "from" | зуба/зубов | genitive for «от N зуба» |
| settings.basis | Basis | Основа | or «Основание» |
| settings.breakCoversItAll | break covers it all | перерыв занимает весь день | free rendering |
| settings.isSet, thisBuildDoesNotCheckThe | split sentence | «когда» + «будет задан.» | gender agreement guessed |
| settings.notAvailableN | {n} not available… | Пока недоступно в этой базе данных: {n} \| |  |
| settingsPage.priceSmall | Price small | Цена (малая) | English ambiguous |
| overview.machines, settingsPage.machines | Machines | Машины | «Станки» alternative |
| settingsPage.noMaterialsAddThemUnderSettings, optionsWorkTypes | Settings → Options | Настройки → Опции | the tab's own name must match |
| settingsPage.isTheOneTheCalendarUses | “Implantkroon” above “Kroon” | «Коронка на импланте» выше «Коронка» | Estonian examples replaced |
| settingsPage.fillsTheVisitCardInThe (+ pieces) | sentence around a bold word | "…Край карточки окрашивает" + "статус" + "визита (…)" | check on screen |
| settingsPage.notJustTheTeethAboveIt | , not just the teeth above it. | , а не только к зубам сверх этого числа. | a piece of a sentence |
| settingsPage.servicesThatCanBeAddedTo | build-up, wax-up | восстановление культи, восковое моделирование \| |  |
| settingsPage.fundedPensionIIPillar | II pillar | II ступень | or «II пенсионный столп» |
| settingsPage.name | Name | Название | name of a thing, not a person |
| settingsPage.theHorizontalTrackInOverviewAnd | Overview and the Combined view | Обзоре и в Комбинированном виде | ru-01 has calendarView.combined = «Вместе»: make them match |
| visit.handedOver, visit.arrived2 | Handed over / Arrived (buttons) | Завершить / Пришёл \| |  |
| exports.billing | Billing | Выставление счёта | column content unclear |
| exports.outstanding, invoiceDoc.outstanding | Outstanding | Остаток к оплате \| |  |
| invoiceDoc.reference | Reference: {reference} | Ссылка: {reference} | a payment reference: maybe «Номер платежа» as invoices.reference |
| invoiceDoc.cancelled | Cancelled | Аннулирован | status lists use «Отменён» |
| invoiceDoc.vatExempt | VAT exempt | Освобождено от НДС \| |  |
| usePaymentPlans.*, paymentPlan.* | payment plan | график платежей \| |  |
| usePermissions.networkOrders | Network orders | Заказы Network \| |  |
| partners.dpaReference | Signed data processing agreement (reference) | Подписанный договор об обработке данных (номер) | legal wording |
| partners.shareStock | consignment goods | консигнационные товары \| |  |
| partners.sharedWithUs | Shared with us | Переданные нам | mobile.sharedWithUs «Общие» |
| settingsPage.theShareWithheldFromGrossPay | 1.6% / 0.8% | 1,6% / 0,8% | decimal comma |
| partners.referral | Referral | Направление | the patient sent to a partner clinic (medical sense) |
| partners.caseType | Case type | Тип случая | «случай» as ru.ts uses for "case" |
| partners.roleSurgery | Surgery | Хирургия | a partner role, not a room |
| partners.referralHelp | "Export for the patient" | «Экспорт для пациента» | must match patients.exportForPatient |
| audit.stageMove | Stage moved | Переход на этап \| |  |
| audit.share, audit.unshare | Shared / Sharing ended | Общий доступ предоставлен / прекращён | longer than English |
| audit.chartChanges | Tooth chart | Зубная карта | or «зубная формула» |
| auditField.costOverrides | Cost overrides | Изменённые затраты | meaning unclear |
| auditField.extras | Extras | Дополнительно | or «Доп. позиции» |
| auditField.clientReference | Client's reference | Номер клиента | the client's own case number; could read as a client ID |
| auditField.billable | Billable (remake) | Платная | or «За счёт клиента» |
| auditField.jawJoint | Jaw joint | ВНЧС | standard abbreviation |
| auditField.machine | Machine | Машина | as wizard.machine; «Станок» more natural? |
| auditField.newParts | New parts | Новые детали | meaning unclear |
| stock.lot | Lot | Партия \| |  |
| stock consignment | Consignment | Консигнация \| |  |
| stock.kindBuy, stock.buyOut | Bought out / Buy out | Выкуплено / Выкупить \| |  |
| stock.at | At | У кого | which partner holds the goods |
| stock.correct | Correct | Скорректировать \| |  |
| stock.count, startCount | Count | Пересчёт | tab «Инвентаризация» |
| workflow.sectionTitle | Workflow | Процесс \| |  |
| workflow.payToo | Piecework | Сдельная \| |  |
| workflow.impressionConventional | Conventional impression | Обычный оттиск | or «традиционный оттиск» |
| workflow.unskip | Take back | Вернуть | undoing a skip |
| workflow.myTurnIn | Your stage comes after {n} more. | До вашего этапа осталось этапов: {n}. | reworded to avoid a plural |

## 4. Every machine-drafted text, by screen

6160 Latvian and 2667 Russian texts. A Russian cell that is empty had Russian before this round (not drafted now; it is in ru.ts). A text in backticks is a small formula: only the words in quotes are text, the rest stays as it is.

### 4.00000000. Counts that say their word right for every number (2.6.0; added 2026-12-16)

A count is now a function of the number in each language. Russian: 1 / 2-4 /
5+ (`ruPlural`); Latvian: 1, 21, 31 take the singular, 11 does not (`count`,
`one`). Only the forms below are new; the rest of the sentence is unchanged.
Estonian (76 texts) now says 1 töö / 2 tööd, 1 hammas / 2 hammast and so on.

| Key | Russian (1 · 3 · 5) | Latvian (1 · 2) |
|---|---|---|
| workers.confirmMovesLines | строку · строки · строк | |
| network.implantCountWarning | имплантат · имплантата · имплантатов | implants · implanti |
| convertStep.rules | в 1 правиле · в 3 правилах · в 5 правилах | |
| app.someNotMoved | из 1 работы не перемещена · из 3 работ не перемещены | no 1 darba netika pārvietots · no 2 darbiem netika pārvietoti |
| jobDelete.someNotDeleted | | no 1 darba netika dzēsts · no 2 darbiem netika dzēsti |
| invoices.invoicesOneAMonthEach | | rēķins · rēķini |
| settings.daysAgo, plan.afterDays | | pirms/pēc 1 dienas · 2 dienām |
| plan.afterLabDays | | pēc 1 darba dienas · 2 darba dienām |
| plan.afterWeeks, plan.afterMonths | | pēc 1 nedēļas · 2 nedēļām; 1 mēneša · 2 mēnešiem |
| jobCard.stepsTitle, flow.stepsDone | | no 1 posma · no 2 posmiem |
| periodMetrics.originalRevisions | | sākotnējais · sākotnējie; pārtaisījums · pārtaisījumi |
| stock.existingProduct, stock.productTotalLine | | 1 partijā · 2 partijās |
| framework.span | | vienība · vienības |
| chat.openThread | | ziņa · ziņas |
| plan.labHintSteps | | darba diena · darba dienas |
| plan.labHintPartner | | 1 darba dienā · 2 darba dienās |
| serviceEditor.aboutDays, aboutWeeks, aboutMonths | | diena · dienas; nedēļa · nedēļas; mēnesis · mēneši |

### 4.0000000. Latvian for the new Overview, the board's step filter and the bell (34; added 2026-12-16, 2.6.0)

These came with the 2026 Overview in English, Estonian and Russian but not
in Latvian, so Latvian showed them in English. "Procesā" is a job not done
yet; "jānodod" is due.

| Key | English | Latvian (draft) | Russian |
|---|---|---|---|
| overview.allClear | All clear | Viss kārtībā | (in ru.ts) |
| overview.production | Production | Ražošana | (in ru.ts) |
| overview.productionSub | {n} open jobs by step · a step opens its jobs on the board | {n} darbs/darbi procesā pa posmiem · posms atver savus darbus uz dēļa | (in ru.ts) |
| overview.stepOpen | {label}: {n} open | {label}: procesā {n} | (in ru.ts) |
| overview.overdueCount | {n} overdue | nokavēti: {n} | (in ru.ts) |
| overview.jobsPerWeek | Jobs that came in per week, the last {n} weeks | Saņemtie darbi pa nedēļām, pēdējās {n} nedēļas | (in ru.ts) |
| overview.owedPerWeek | Still owed, by the week the job came in, the last {n} weeks | Vēl nesamaksāts, pēc darba saņemšanas nedēļas, pēdējās {n} nedēļas | (in ru.ts) |
| overview.enjoyYourDay | Enjoy your day! | Jauku dienu! | (in ru.ts) |
| overview.noneDueTodayOverdue | Nothing due today · {n} jobs are overdue | Šodien nekas nav jānodod · nokavēti: {n} | (in ru.ts) |
| overview.overdueEarlier | {n} more jobs overdue from earlier days | Vēl nokavēti no iepriekšējām dienām: {n} | (in ru.ts) |
| overview.inProgressVsDone | {a} in progress, {b} done | {a} procesā, {b} gatavi | (in ru.ts) |
| overview.planScale | Plan for | Plāns | (in ru.ts) |
| overview.planDay | Day | Diena | (in ru.ts) |
| overview.planWeek | Week | Nedēļa | (in ru.ts) |
| overview.planMonth | Month | Mēnesis | (in ru.ts) |
| overview.weekPlanTitle | Week plan — {from} – {to} | Nedēļas plāns — {from} – {to} | (in ru.ts) |
| overview.monthPlanTitle | Month plan — {month} | Mēneša plāns — {month} | (in ru.ts) |
| overview.nothingThisWeek | Nothing this week. | Šonedēļ nekā. | (in ru.ts) |
| overview.nothingThisMonth | Nothing this month. | Šomēnes nekā. | (in ru.ts) |
| overview.planDue | {n} due | jānodod: {n} | (in ru.ts) |
| overview.planLegend | What the dots are | Ko nozīmē punkti | (in ru.ts) |
| overview.planLegendVisit | Visit | Vizīte | (in ru.ts) |
| overview.planLegendDue | Due | Termiņš | (in ru.ts) |
| overview.planLegendOverdue | Overdue | Nokavēts | (in ru.ts) |
| overview.planLegendDone | Done | Gatavs | (in ru.ts) |
| overview.planMore | +{n} more | vēl {n} | (in ru.ts) |
| overview.planOpenDay | Click to see this day | Noklikšķiniet, lai atvērtu šo dienu | (in ru.ts) |
| overview.previousWeek | Previous week | Iepriekšējā nedēļa | (in ru.ts) |
| overview.nextWeek | Next week | Nākamā nedēļa | (in ru.ts) |
| overview.previousMonth | Previous month | Iepriekšējais mēnesis | (in ru.ts) |
| overview.nextMonth | Next month | Nākamais mēnesis | (in ru.ts) |
| notifications.withUnread | Notifications, {n} unread | Paziņojumi, nelasīti: {n} | (in ru.ts) |
| board.stageFilter | Step: {label} | Posms: {label} | (in ru.ts) |
| board.stageFilterOff | All steps | Visi posmi | (in ru.ts) |

### 4.000000. Payroll in three tabs: Earnings, Pay rates, Payouts (17 new, 4 reworded, 15 removed; added 2026-12-16, 2.6.0)

Payroll's first tab is now **Earnings** (was People): what each person
earned, read only. Pay is set in one place, **Pay rates**: choose a person on
the left to see all their pay rules (step rates, per tooth, per job, % of the
job price, hourly, monthly) with Edit and Remove, and **Add rule** for any
kind. "How X is paid" on Earnings is a short summary with **Edit pay rates →**.
`payV2.noneFor` and `payRates.periodNote` are reworded: they no longer send
people to People. "Pay again on redo" is a switch per step now, its state
beside it: `payRates.redoOn` "Paid again", `payRates.redoOff` "Not paid"
(was "free", which read as if ticking made the step free). `payRates.openPerson`, `payRates.allOfTheirPay` and the
old person page's 13 `payRules.*` form texts are removed. "Rule" (noteikums, правило) is a pay rule; "rate" (likme, ставка) an
amount per step. Estonian: Earnings is "Teenistus".

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payrollTabs.earnings | Earnings | Izpeļņa | Заработок |
| payV2.editPayRates | Edit pay rates | Mainīt likmes | Изменить ставки |
| payV2.summaryHelp | Every rule that pays this person. Pay is set in Pay rates. | Visi noteikumi, pēc kuriem maksā šai personai. Samaksu nosaka sadaļā „Likmes”. | Все правила, по которым платят этому сотруднику. Оплата задаётся в разделе «Ставки». |
| payV2.rulesOf | Pay rules of {name} | Samaksas noteikumi: {name} | Правила оплаты: {name} |
| payV2.addRule | Add rule | Pievienot noteikumu | Добавить правило |
| payV2.clinicAlso | Wherever {name} has no own rate, the clinic pay rates pay them. | Kur personai {name} nav savas likmes, maksā pēc klīnikas likmēm. | Где у сотрудника {name} нет своей ставки, оплата идёт по ставкам клиники. |
| payV2.kindOfPay | Kind of pay | Samaksas veids | Вид оплаты |
| payV2.kindStep | Per production step | Par ražošanas posmu | За этап производства |
| payV2.kindStepHint | A rate for one step, such as design or milling, instead of the clinic rate. | Likme par vienu posmu, piemēram, dizainu vai frēzēšanu, klīnikas likmes vietā. | Ставка за один этап, например дизайн или фрезеровку, вместо ставки клиники. |
| payV2.addRuleFor | Add a pay rule for {name} | Pievienot samaksas noteikumu: {name} | Добавить правило оплаты: {name} |
| payV2.editRuleOf | Change {name}'s pay rule | Mainīt samaksas noteikumu: {name} | Изменить правило оплаты: {name} |
| payV2.ruleSub | Applies to this person only. | Attiecas tikai uz šo personu. | Действует только для этого сотрудника. |
| payV2.ruleUnpaid | Applies to all work not yet paid out. Paid periods never change. | Attiecas uz visu vēl neizmaksāto darbu. Apmaksātie periodi nekad nemainās. | Действует для всей ещё не выплаченной работы. Оплаченные периоды не меняются. |
| payV2.ruleSaved | Pay rule saved. | Samaksas noteikums saglabāts. | Правило оплаты сохранено. |
| payV2.ruleAdded | Pay rule added. | Samaksas noteikums pievienots. | Правило оплаты добавлено. |
| payV2.removeRuleTitle | Remove this pay rule? | Noņemt šo samaksas noteikumu? | Удалить это правило оплаты? |
| payV2.removeRuleMessage | Work not yet paid out is counted without it. Paid periods never change. | Vēl neizmaksātais darbs tiks aprēķināts bez tā. Apmaksātie periodi nekad nemainās. | Ещё не выплаченная работа будет рассчитана без него. Оплаченные периоды не меняются. |
| payV2.noneFor | {name} has no pay rules of their own yet. | Personai {name} vēl nav savu samaksas noteikumu. | У сотрудника {name} пока нет своих правил оплаты. |
| payRates.periodNote | Hourly pay, monthly salary and percentage deals: choose the person on the left, then Add rule. | Stundu apmaksa, mēnešalga un procentu vienošanās: izvēlieties personu kreisajā pusē, tad „Pievienot noteikumu”. | Почасовая оплата, оклад и процентные договорённости: выберите сотрудника слева, затем «Добавить правило». |
| payRates.redoOn | Paid again | Maksā vēlreiz | Оплачивается снова |
| payRates.redoOff | Not paid | Nemaksā | Не оплачивается |

### 4.000000. What's new in 2.6.1 (`release-notes/2.6.1/lv.md`, `ru.md`; check these first)

Added 2026-12-16. Every Dentiks user sees this once, right after the update.
The names of the phone's screens and its Undo are the app's own labels
(`phone.menu.*`, `phone.today.yourSteps`, `phone.action.undo`). One row per
heading or list item; corrections as for any key, naming the row.

| # | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| 1 | What's new in Wivo 2.6.1 | Kas jauns Wivo 2.6.1 | Что нового в Wivo 2.6.1 |
| 2 | On the computer | Datorā | На компьютере |
| 3 | **Wivo opens with one loading screen.** The logo draws itself and stays until your first page is ready. | **Wivo atveras ar vienu ielādes ekrānu.** Logotips uzzīmējas un paliek, līdz pirmā lapa ir gatava. | **Wivo открывается с одним экраном загрузки.** Логотип рисуется и остаётся, пока первая страница не готова. |
| 4 | **One warning on a job card:** overdue, a late step, or probably ready late. | **Viens brīdinājums uz darba kartītes:** nokavēts, nokavēts posms vai, visticamāk, būs gatavs ar nokavēšanos. | **Одно предупреждение на карточке работы:** просрочена, просрочен этап или вероятно будет готова с опозданием. |
| 5 | **A step with no jobs takes less room** on the Jobs board. | **Posms bez darbiem aizņem mazāk vietas** darbu dēlī. | **Этап без работ занимает меньше места** на доске работ. |
| 6 | On the phone | Tālrunī | В телефоне |
| 7 | **A new menu:** the round button at the top left. Today, My jobs, Free steps and Jobs are all there. | **Jauna izvēlne:** apaļā poga augšā pa kreisi. Šodien, Mani darbi, Brīvie posmi un Darbi ir tur. | **Новое меню:** круглая кнопка вверху слева. Сегодня, Мои работы, Свободные этапы и Работы — всё там. |
| 8 | **Today** shows **your steps today** first. | **Šodien** vispirms rāda **jūsu šodienas posmus**. | **Сегодня** показывает сначала **ваши этапы на сегодня**. |
| 9 | **A job has one big button** at the bottom for what you do next: start the step, then mark it done. Pressed by mistake? **Undo**. | **Darbam ir viena liela poga** apakšā tam, ko darāt nākamo: sākt posmu, tad atzīmēt to kā pabeigtu. Nospiedāt kļūdas pēc? **Atsaukt**. | **У работы одна большая кнопка** внизу для следующего действия: начать этап, затем отметить его готовым. Нажали по ошибке? **Отменить**. |
| 10 | **My jobs** shows what you are on now, what comes next and what you finished today. | **Mani darbi** rāda, ko darāt tagad, kas būs nākamais un ko šodien pabeidzāt. | **Мои работы** показывают, что у вас в работе сейчас, что дальше и что вы закончили сегодня. |

### 4.0000001. What's new in Wivo Network, with 2.6.1 (`release-notes/network/2.6.1/lv.md`, `ru.md`)

Added 2026-12-16. For the people who send orders through Wivo Network. Not
shown by the app: a text to send them. The words in bold are the app's own
labels (`network.saveDraft`, `network.tabDrafts`).

| # | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| 1 | What's new in Wivo Network | Kas jauns Wivo Network | Что нового в Wivo Network |
| 2 | **A new look, on your computer and your phone.** On a computer your orders, the order you opened and its messages are side by side. On a phone the tabs are at the bottom, and **+** starts a new order. | **Jauns izskats, datorā un tālrunī.** Datorā jūsu pasūtījumi, atvērtais pasūtījums un tā ziņas ir blakus. Tālrunī cilnes ir apakšā, un **+** sāk jaunu pasūtījumu. | **Новое оформление, на компьютере и в телефоне.** На компьютере ваши заказы, открытый заказ и сообщения по нему находятся рядом. В телефоне вкладки внизу, а **+** начинает новый заказ. |
| 3 | **Drafts.** Not finished with an order? Press **Save draft** and carry on later from **Drafts**. A draft stays on this device, and files are added again before you send. | **Melnraksti.** Nepaspējāt pabeigt pasūtījumu? Nospiediet **Saglabāt melnrakstu** un turpiniet vēlāk sadaļā **Melnraksti**. Melnraksts paliek šajā ierīcē, un faili pirms nosūtīšanas jāpievieno vēlreiz. | **Черновики.** Не успели закончить заказ? Нажмите **Сохранить черновик** и продолжите позже из раздела **Черновики**. Черновик остаётся на этом устройстве, а файлы нужно добавить заново перед отправкой. |
| 4 | **Add file asks before it sends.** You see the files and the lab they go to, and nothing leaves until you press **Send**. | **Pievienot failu pajautā pirms nosūtīšanas.** Jūs redzat failus un laboratoriju, uz kuru tie aizies, un nekas netiek nosūtīts, kamēr nenospiežat **Nosūtīt**. | **«Добавить файл» спрашивает перед отправкой.** Вы видите файлы и лабораторию, в которую они уйдут, и ничего не отправляется, пока вы не нажмёте **Отправить**. |

### 4.00000. Payroll → Pay rates in cards (`payV2.*`, 26; added 2026-12-16, 2.6.1)

Payroll → Pay rates: a people list, an amber **Needs review** card, the
**Clinic pay rates** table (steps as columns, work types as rows, the work
types without step pay folded at the bottom), **Individual rates** with an
**Add individual rate** form, and **How pay is counted** until "Got it".
"Rate" is the money amount; "Payment unit" is per tooth or per job. The
form's line "Applies to steps done from now on" replaces a start date the
data does not have. (`payV2.noneFor` is reworded in 4.000000.)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payV2.needsReview | Needs review | Jāpārskata | Требует проверки |
| payV2.reviewRule | Review rule | Pārskatīt noteikumu | Проверить правило |
| payV2.clinicRatesSub | Default payment by production step and work type | Noklusējuma samaksa pēc ražošanas posma un darba veida | Базовая оплата по этапу производства и типу работы |
| payV2.workType | Work type | Darba veids | Тип работы |
| payV2.individualRates | Individual rates | Individuālās likmes | Индивидуальные ставки |
| payV2.addRate | Add individual rate | Pievienot individuālu likmi | Добавить индивидуальную ставку |
| payV2.changeRate | Change individual rate | Mainīt individuālo likmi | Изменить индивидуальную ставку |
| payV2.addSub | Set a personal pay rate that overrides the clinic defaults. | Personīga likme, kas aizstāj klīnikas noklusējuma likmes. | Личная ставка, которая заменяет ставки клиники по умолчанию. |
| payV2.person | Person | Persona | Сотрудник |
| payV2.rate | Rate | Likme | Ставка |
| payV2.unit | Payment unit | Samaksas vienība | Единица оплаты |
| payV2.appliesTo | Applies to | Attiecas uz | Применяется к |
| payV2.selectedTypes | Selected work types | Izvēlētie darba veidi | Выбранные типы работ |
| payV2.productionSteps | Production steps | Ražošanas posmi | Этапы производства |
| payV2.allSteps | All steps | Visi posmi | Все этапы |
| payV2.selectedSteps | Selected steps | Izvēlētie posmi | Выбранные этапы |
| payV2.fromNow | Applies to steps done from now on. Paid periods never change. | Attiecas uz posmiem, kas paveikti no šī brīža. Apmaksātie periodi nekad nemainās. | Действует для этапов, выполненных с этого момента. Оплаченные периоды не меняются. |
| payV2.addRateButton | Add rate | Pievienot likmi | Добавить ставку |
| payV2.edit | Edit | Rediģēt | Изменить |
| payV2.removeTitle | Remove this individual rate? | Noņemt šo individuālo likmi? | Удалить эту индивидуальную ставку? |
| payV2.removeMessage | Steps done from now on are paid by the other rates. Paid periods never change. | Posmi, kas paveikti no šī brīža, tiek apmaksāti pēc pārējām likmēm. Apmaksātie periodi nekad nemainās. | Этапы, выполненные с этого момента, оплачиваются по остальным ставкам. Оплаченные периоды не меняются. |
| payV2.gotIt | Got it | Skaidrs | Понятно |
| payV2.pickSome | Choose at least one step and one work type. | Izvēlieties vismaz vienu posmu un vienu darba veidu. | Выберите хотя бы один этап и один тип работы. |
| payV2.typesWithoutPay (plural) | 1 work type without step pay · 13 work types without step pay | 1 darba veids bez posmu samaksas · 13 darba veidi bez posmu samaksas · 21 darba veids … | 1 тип работы без оплаты за этапы · 3 типа работ … · 13 типов работ … |
| payV2.noTeethTypes (plural) | 1 work type without teeth is not offered per tooth: it would always pay nothing. · {n} work types without teeth are not offered per tooth: they would always pay nothing. | {n} darba veids bez zobiem netiek piedāvāts par zobu: tas vienmēr maksātu nulli. · {n} darba veidi bez zobiem netiek piedāvāti par zobu: tie vienmēr maksātu nulli. | {n} тип работы без зубов не предлагается / типа работ … не предлагаются / типов работ … не предлагаются с оплатой за зуб: оплата всегда была бы нулевой. |

### 4.0000. Wivo Glass, the default, and Reduce transparency (`glassLight.*`, `useSettings.*Hint`, `settingsPage.clinicThemeWivo`; added 2026-12-16, 2.6.0)

Wivo Glass is now the default look and Wivo is "the calmer Wivo". "Reduce
transparency" is a per-computer switch; the notice shows once, only on a
computer that drew Wivo Glass slowly. The notice's Settings path uses the
app's own labels (`sidebar.settings` → `settingsHome.interface`).

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| useSettings.glassHint | Wivo's own look: a soft blue wave, frosted cards | Wivo izskats: maigs zils vilnis, matēta stikla kartītes | Собственный вид Wivo: мягкая голубая волна, матовые карточки |
| useSettings.wivoHint | The calmer Wivo: navy menu, warm page | Mierīgākais Wivo: tumši zila izvēlne, silts fons | Более спокойный Wivo: тёмно-синее меню, тёплый фон |
| settingsPage.clinicThemeWivo | Not set: Wivo Glass, unless a person chose their own | Nav iestatīta: Wivo Glass, ja cilvēks nav izvēlējies savu | Не задана: Wivo Glass, если человек не выбрал свою |
| glassLight.reduceTransparency | Reduce transparency | Samazināt caurspīdīgumu | Уменьшить прозрачность |
| glassLight.reduceHelp | On this computer only: Wivo Glass without the frosted blur, with more solid surfaces. Quicker on a slower computer. | Tikai šajā datorā: Wivo Glass bez matētā stikla izplūduma, ar blīvākām virsmām. Ātrāk lēnākā datorā. | Только на этом компьютере: Wivo Glass без матового размытия, с более плотными поверхностями. Быстрее на медленном компьютере. |
| glassLight.autoOn | Turned on automatically: this computer drew Wivo Glass slowly. You can turn it off. | Ieslēgts automātiski: šis dators Wivo Glass zīmēja lēni. To var izslēgt. | Включено автоматически: этот компьютер медленно отрисовывал Wivo Glass. Можно выключить. |
| glassLight.gpuOff | Always on here: graphics acceleration is off on this computer, and the frosted blur needs it. | Šeit vienmēr ieslēgts: šajā datorā grafikas paātrinājums ir izslēgts, un matētajam izplūdumam tas ir vajadzīgs. | Здесь всегда включено: на этом компьютере выключено графическое ускорение, а матовому размытию оно нужно. |
| glassLight.noticeTitle | Wivo Glass, lighter on this computer | Wivo Glass, šajā datorā vieglāks | Wivo Glass, облегчённый на этом компьютере |
| glassLight.noticeBody | This computer drew the frosted glass slowly, so Wivo now shows it with more solid surfaces. To change it: Settings → Language & look → Reduce transparency. | Šis dators matēto stiklu zīmēja lēni, tāpēc Wivo to tagad rāda ar blīvākām virsmām. Mainīt: Iestatījumi → Valoda un izskats → Samazināt caurspīdīgumu. | Этот компьютер медленно отрисовывал матовое стекло, поэтому Wivo теперь показывает его с более плотными поверхностями. Изменить: Настройки → Язык и оформление → Уменьшить прозрачность. |
| glassLight.ok | OK | Labi | Понятно |
| payRates.ownRules (plural, Payroll → Pay rates) | 1 own rule · 3 own rules | 1 savs noteikums · 2 savi noteikumi · 21 savs noteikums | 1 своё правило · 3 своих правила · 5 своих правил |

### 4.000. Team: the Danger zone (`team.*`, 17; added 2026-12-15, 2.6.0)

Team → a person: at the bottom of their page, a **Danger zone** card with
**Remove from team** and **Delete account permanently**, each with one line
saying what it does; each asks first in a dialog. The same two are in the
**⋯** menu of each row of the team list. The button labels themselves were
already translated (`workers.removeFromTeam`, `workers.deleteAccountPermanently`)
and the new lines use the same verbs: Russian «Удалить из команды» for
removing, «Удалить … навсегда» for deleting; Latvian «Noņemt» and «Dzēst».
Please check that the two stay clearly different in each language.

| # | Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|---|
| 1 | `team.dangerZone` | Danger zone | Bīstamā zona | Опасная зона |
| 2 | `team.dangerRemoveHelp` | Their access ends at once. Completed jobs keep their name, and you can add them back. | Piekļuve beidzas uzreiz. Pabeigtajiem darbiem paliek viņa vārds, un viņu var pievienot atpakaļ. | Доступ прекращается сразу. На выполненных работах остаётся его имя, и его можно добавить обратно. |
| 3 | `team.dangerDeleteHelp` | Deletes the account for good. Only for an account made by mistake: refused if they have any work, hours or payouts. | Neatgriezeniski dzēš kontu. Tikai kļūdaini izveidotam kontam: tiek atteikts, ja personai ir darbi, stundas vai izmaksas. | Удаляет учётную запись навсегда. Только для учётной записи, созданной по ошибке: будет отказано, если у сотрудника есть работы, часы или выплаты. |
| 4 | `team.blockedSelf` | This is your own account: you can't remove or delete yourself. | Šis ir jūsu konts: sevi nevar noņemt vai dzēst. | Это ваша собственная учётная запись: себя нельзя удалить. |
| 5 | `team.blockedOwner` | An owner can't be removed or deleted here. | Īpašnieku šeit nevar noņemt vai dzēst. | Владельца здесь нельзя удалить из команды или удалить. |
| 6 | `team.removeTitle` | Remove {name} from the team? | Noņemt {name} no komandas? | Удалить {name} из команды? |
| 7 | `team.removeAccessEnds` | Their access to the clinic ends at once. | Piekļuve klīnikai beidzas uzreiz. | Доступ к клинике прекращается сразу. |
| 8 | `team.removeJobsKeepName` | Jobs they completed keep their name. | Viņa pabeigtajiem darbiem paliek viņa vārds. | На выполненных им работах остаётся его имя. |
| 9 | `team.removeCanAddBack` | You can add them back later, under Removed from clinic on this page. | Vēlāk viņu var pievienot atpakaļ: šajā lapā, sadaļā “Noņemti no klīnikas”. | Позже его можно добавить обратно: на этой странице, в разделе «Удалены из клиники». |
| 10 | `team.removeConfirm` | Remove {name} | Noņemt {name} | Удалить {name} из команды |
| 11 | `team.deleteTitle` | Delete {name}'s account permanently? | Neatgriezeniski dzēst kontu {name}? | Удалить учётную запись {name} навсегда? |
| 12 | `team.deleteCannotUndo` | This can't be undone. | To nevar atsaukt. | Это нельзя отменить. |
| 13 | `team.deleteRefused` | The account is deleted for good and its username becomes available again. It is refused if they have any work, hours or payouts: remove them from the team instead. | Konts tiek dzēsts uz visiem laikiem, un tā lietotājvārds atkal kļūst brīvs. Ja personai ir darbi, stundas vai izmaksas, tas tiek atteikts: tad noņemiet viņu no komandas. | Учётная запись удаляется навсегда, а её имя пользователя снова становится свободным. Если у сотрудника есть работы, часы или выплаты, будет отказано: тогда удалите его из команды. |
| 14 | `team.deleteTypeName` | Type {name} to confirm: | Lai apstiprinātu, ierakstiet {name}: | Для подтверждения введите {name}: |
| 15 | `team.deleteConfirm` | Delete permanently | Dzēst neatgriezeniski | Удалить навсегда |
| 16 | `team.rowMenu` | More for {name} | Vairāk: {name} | Ещё: {name} |
| 17 | `team.open` | Open | Atvērt | Открыть |

### 4.00. What's new in 2.6.0 (`release-notes/2.6.0/lv.md`, `ru.md`; check these first)

Added 2026-12-14: the 2026 look, a visual release. Every Dentiks user sees
this once, right after the update. Its words in bold are the app's own
labels (`topBar.newJob`, `topBar.newVisit`, `invoices.newInvoice`,
`whatsNew.menu`, `topBar.signOut`, `flow.done`, the Settings path
`sidebar.settings` → `settingsHome.interface` → `settingsPage.theme`), and
so are the menu's groups (4.153), the Jobs page's views (`jobsView.board`,
`sidebar.table`, `freeSteps.title`, `jobsView.done`) and the Overview's
names (`sidebar.overview`, `overview.todaySPlan`, `overviewPage.dueToday`):
a correction there changes the app's label too, so that both still match. Russian uses "оформление" for the look (`settingsHome.interface` "Язык и оформление", Kevin 2026-12-14) and "вид" only for a view, so the two never meet in one sentence.
One row per heading or list item; corrections as for any key, naming the
row.

| # | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| 1 | What's new in Wivo 2.6 | Kas jauns Wivo 2.6 | Что нового в Wivo 2.6 |
| 2 | A new look | Jauns izskats | Новое оформление |
| 3 | **Wivo has a new look.** Each page has its views beside its title, and its main button (**New job**, **New visit**, **New invoice**) at the top right. Everything works as before. | **Wivo ir jauns izskats.** Katrā lapā skati ir blakus virsrakstam, un lapas galvenā poga (**Jauns darbs**, **Jauna vizīte**, **Jauns rēķins**) ir augšā pa labi. Viss darbojas kā agrāk. | **У Wivo новое оформление.** На каждой странице виды стоят рядом с заголовком, а главная кнопка страницы (**Новая работа**, **Новый визит**, **Новый счёт**) находится вверху справа. Всё работает как раньше. |
| 4 | **The menu in groups:** Work, People, Money and Lab. Settings and your own menu (**What's new**, **Sign out**) are at the bottom. In a narrow window the menu shows its icons only. | **Izvēlne grupās:** Darbs, Cilvēki, Nauda un Laboratorija. Iestatījumi un jūsu personīgā izvēlne (**Kas jauns**, **Iziet**) ir apakšā. Šaurā logā izvēlne rāda tikai ikonas. | **Меню по группам:** Работа, Люди, Деньги и Лаборатория. Настройки и ваше собственное меню (**Что нового**, **Выйти**) находятся внизу. В узком окне меню показывает только значки. |
| 5 | **Your theme was reset once to Wivo Glass**, the new look. The calmer **Wivo** and the other themes are in the same list, **Settings → Language & look → Theme**: choose yours again if you liked it. | **Jūsu tēma vienreiz atiestatīta uz Wivo Glass**, jauno izskatu. Mierīgākais **Wivo** un citas tēmas ir tajā pašā sarakstā, **Iestatījumi → Valoda un izskats → Tēma**: izvēlieties savu atkal, ja tā jums patika. | **Ваша тема один раз сброшена на Wivo Glass**, новое оформление. Более спокойный **Wivo** и другие темы в том же списке, **Настройки → Язык и оформление → Тема**: выберите свою снова, если она вам нравилась. |
| 6 | Jobs | Darbi | Работы |
| 7 | **Table is now a view in Jobs:** Board, Table, Free steps and Done are at the top of the Jobs page. | **Tabula tagad ir skats sadaļā Darbi:** Dēlis, Tabula, Brīvie posmi un Gatavs ir lapas Darbi augšā. | **Таблица теперь вид в Работах:** Доска, Таблица, Свободные этапы и Готово находятся вверху страницы Работы. |
| 8 | **Done is a view of its own**, no longer a column on the board. A job is finished with **Mark done** on its last step. | **Gatavs ir atsevišķs skats**, vairs ne kolonna uz dēļa. Darbu pabeidz ar pogu **Atzīmēt kā pabeigtu** tā pēdējā posmā. | **Готово теперь отдельный вид**, а не колонка на доске. Работа завершается кнопкой **Отметить выполненным** на её последнем этапе. |
| 9 | Due today and overdue | Termiņš šodien un nokavētie | Срок сегодня и просроченные |
| 10 | **Due today and Overdue count the same everywhere:** on the Overview tile, in Today's plan and in the Due today list. Due today is a job not done whose due date is today. Overdue is a job not done whose due time has passed: a job due at 09:00 is overdue from 09:00. | **Termiņš šodien un nokavētie tiek skaitīti visur vienādi:** Pārskata flīzē, Šodienas plānā un sarakstā Termiņš šodien. Termiņš šodien ir nepabeigts darbs, kura termiņš ir šodien. Nokavēts ir nepabeigts darbs, kura termiņa laiks jau pagājis: darbs ar termiņu 09:00 ir nokavēts no 09:00. | **Срок сегодня и просроченные считаются везде одинаково:** на плитке Обзора, в Плане на сегодня и в списке Срок сегодня. Срок сегодня: работа не выполнена, и её срок сегодня. Просрочена: работа не выполнена, и время её срока уже прошло. Работа со сроком в 09:00 просрочена с 09:00. |

### 4.0. What's new in 2.5.0 (`release-notes/2.5.0/lv.md`, `ru.md`; check these first)

Every Dentiks user sees this once, right after the update (Russian in the
app; Latvian once it is an app language). Rewritten 2026-12-08 to lead with
what Dentiks gets in 2.5.0: treatment plans are only "coming later" (the
licence module stays off). One row per heading or list item; corrections as
for any key, naming the row.

Rows 19–24 (added 2026-12-12): the section "Your work and pay", between "In the lab" and "Also" (free steps, one person per step, remakes, pay on each job, saved accounts). Its words in bold are the app's own labels (`freeSteps.take`, `jobDetail.revisionStartFrom`, `revisionEditor.labCost`, `jobDetail.revisionChargeClient`, the remake editor's three steps): a correction there changes the app's label too.

| # | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| 1 | What's new in Wivo 2.5 | Kas jauns Wivo 2.5 | Что нового в Wivo 2.5 |
| 2 | The patient card | Pacienta kartīte | Карточка пациента |
| 3 | **Health notes are for doctors.** Treatment notes, allergies, preferences, occlusion and jaw joint are seen only by doctors, the owner and admins, or whoever has **Health notes** in Team. If you no longer see them and need them, ask the owner. | **Veselības piezīmes ir ārstiem.** Ārstēšanas piezīmes, alerģijas, vēlmes, sakodienu un žokļa locītavu redz tikai ārsti, īpašnieks un administratori vai tas, kam Komandā ir **Veselības piezīmes**. Ja jūs tās vairs neredzat, bet tās jums vajadzīgas, jautājiet īpašniekam. | **Данные о здоровье — только для врачей.** Записи о лечении, аллергии, предпочтения, прикус и ВНЧС видят только врачи, владелец и администраторы или тот, у кого в Команде есть **Данные о здоровье**. Если вы их больше не видите, но они вам нужны, обратитесь к владельцу. |
| 4 | **Consents** (data processing, SMS reminders, recording) with their history: who recorded what, and when. | **Piekrišanas** (datu apstrāde, SMS atgādinājumi, ierakstīšana) ar vēsturi: kurš, ko un kad atzīmēja. | **Согласия** (обработка данных, SMS-напоминания, запись) с историей: кто, что и когда отметил. |
| 5 | **More fields:** sex, language, preferred doctor, blood thinners, smoker. | **Jauni lauki:** dzimums, valoda, vēlamais ārsts, asins šķidrinātāji, smēķēšana. | **Новые поля:** пол, язык, предпочитаемый врач, антикоагулянты, курение. |
| 6 | **The patient's own files**, apart from any job. | **Pacienta paša faili**, atsevišķi no darbiem. | **Собственные файлы пациента**, отдельно от работ. |
| 7 | **Each tooth's history**, dated and never overwritten; in a new job, **Show history** shows earlier work under the case. | **Katra zoba vēsture**, ar datumiem un nekad nepārrakstīta; jaunā darbā **Rādīt vēsturi** parāda iepriekšējos darbus. | **История каждого зуба**, с датами и без перезаписи; в новой работе **Показать историю** показывает прежние работы. |
| 8 | In the lab | Laboratorijā | В лаборатории |
| 9 | **A due date per step**, proposed backwards from the job's due date. A step past its date is told to its people once. | **Katram posmam savs termiņš**, aprēķināts atpakaļ no darba termiņa. Par posmu, kura termiņš pagājis, tā izpildītājiem paziņo vienu reizi. | **Свой срок у каждого этапа**, рассчитанный назад от срока работы. Об этапе, срок которого прошёл, его исполнителям сообщается один раз. |
| 10 | **Statistics → Step times:** how long each step usually takes. The owner and admins also see when a job is likely to be ready. | **Statistika → Posmu laiki:** cik ilgi katrs posms parasti aizņem. Īpašnieks un administratori redz arī, kad darbs, visticamāk, būs gatavs. | **Статистика → Время этапов:** сколько обычно длится каждый этап. Владелец и администраторы видят также, когда работа, скорее всего, будет готова. |
| 11 | **Your own case lists** in Settings → Case setup: materials, implant systems, connections, Ti bases and scan bodies. | **Jūsu pašu saraksti** sadaļā Iestatījumi → Darbu iestatīšana: materiāli, implantu sistēmas, savienojumi, Ti bāzes un skenēšanas ķermeņi. | **Ваши собственные списки** в Настройки → Настройка работ: материалы, системы имплантов, соединения, Ti-основания и скан-боди. |
| 12 | **One bar for several items** (a framework), priced per bar, span or implant, also in Wivo Network orders. | **Viens karkass vairākiem darbiem**, ar cenu par karkasu, laidumu vai implantu, arī Wivo Network pasūtījumos. | **Одна балка на несколько работ** (каркас), с ценой за балку, пролёт или имплант, также в заказах Wivo Network. |
| 13 | **Pay rates in the audit log:** every rate added, changed or removed. | **Apmaksas likmes audita žurnālā:** katra pievienotā, mainītā vai noņemtā likme. | **Ставки оплаты в журнале аудита:** каждая добавленная, изменённая или удалённая ставка. |
| 14 | Also | Vēl | Также |
| 15 | **Themes:** Navy, Foam and Lagoon in Settings → Theme. Nothing changes for you unless you pick one. | **Tēmas:** Navy, Foam un Lagoon sadaļā Iestatījumi → Tēma. Jums nekas nemainās, ja paši neizvēlaties kādu. | **Темы:** Navy, Foam и Lagoon в Настройки → Тема. Для вас ничего не меняется, пока вы сами не выберете тему. |
| 16 | **Russian** now covers the whole app. Tell us any word that reads wrong. | **Krievu valoda** tagad aptver visu lietotni. Pastāstiet mums, ja kāds vārds izklausās nepareizi. | **Русский язык** теперь охватывает всё приложение. Сообщите нам, если какое-то слово звучит неправильно. |
| 17 | **Treatment plans** come later: your clinic gets them after a short demo. | **Ārstēšanas plāni** būs vēlāk: klīnika tos saņems pēc īsas demonstrācijas. | **Планы лечения** появятся позже: клиника получит их после короткой демонстрации. |
| 18 | **Done column:** choose how finished jobs look (Full, Compact or Custom, with the fields you tick), and search them by patient, client, job number or work type. | **Gatavo darbu kolonna:** izvēlieties, kā izskatās pabeigtie darbi (Pilns, Kompakts vai Pielāgots, ar jūsu atzīmētajiem laukiem), un meklējiet tos pēc pacienta, klienta, darba numura vai darba veida. | **Колонка готовых работ:** выберите, как выглядят готовые работы (Полный, Компактный или Свой, с отмеченными вами полями), и ищите их по пациенту, клиенту, номеру работы или виду работы. |
| 19 | Your work and pay | Jūsu darbs un atalgojums | Ваша работа и оплата |
| 20 | **Free steps:** a step with nobody on it can be yours. Take it yourself with **Take this step**, and see your pay for it before you do. | **Brīvie posmi:** posmu, kuram neviena nav, varat uzņemties paši ar pogu **Uzņemties šo posmu**; savu atalgojumu par to redzat jau iepriekš. | **Свободные этапы:** этап, на котором никого нет, может стать вашим. Возьмите его сами кнопкой **Взять этот этап**; свою оплату за него вы видите заранее. |
| 21 | **One person per step:** each step of a job has one person, and that person is paid for it. | **Viens cilvēks uz posmu:** katram darba posmam ir viens izpildītājs, un atalgojumu par to saņem viņš. | **Один человек на этап:** у каждого этапа работы один исполнитель, и оплату за него получает он. |
| 22 | **Remakes:** start again from the step that went wrong (**Start again from**); the steps before it are kept. Choose who pays: **Lab's cost** or **Charge the client**. The remake editor has three steps: Remake, Teeth & work, Review. | **Pārtaisījumi:** sāciet no jauna no posma, kurā kaut kas nogāja greizi (**Sākt no jauna no**); posmi pirms tā paliek. Izvēlieties, kas maksā: **Laboratorijas izmaksas** vai **Iekļaut klienta rēķinā**. Pārtaisījuma redaktoram ir trīs soļi: Pārtaisījums, Zobi un darbs, Pārskats. | **Переделки:** начните заново с того этапа, где что-то пошло не так (**Начать заново с**); этапы до него сохраняются. Выберите, кто платит: **Расход лаборатории** или **Выставить клиенту**. Редактор переделки состоит из трёх шагов: Переделка, Зубы и работа, Проверка. |
| 23 | **Pay on each job**, step by step: what is earned and what is expected. | **Atalgojums par katru darbu**, pa posmiem: kas nopelnīts un kas gaidāms. | **Оплата по каждой работе**, по этапам: что заработано и что ожидается. |
| 24 | **Saved accounts on the login screen:** the accounts used on this computer are listed. Click yours and type your password. | **Saglabātie konti pieteikšanās ekrānā:** redzami konti, kas pieslēgušies šajā datorā. Noklikšķiniet uz sava un ievadiet paroli. | **Сохранённые учётные записи на экране входа:** показаны учётные записи, которые входили на этом компьютере. Нажмите на свою и введите пароль. |

### 4.1. Treatment plan: builder, Present mode, visits, accept, jobs (`plan.*`, 338)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| plan.title | Treatment plan | Ārstēšanas plāns |  |
| plan.footer | The doctor decides the treatment. Wivo only adds up prices and times. | Par ārstēšanu lemj ārsts. Wivo tikai saskaita cenas un laikus. |  |
| plan.loading | Loading the treatment plan… | Ielādē ārstēšanas plānu… |  |
| plan.loadFailed | The treatment plans could not be loaded. Try again. | Ārstēšanas plānus neizdevās ielādēt. Mēģiniet vēlreiz. |  |
| plan.byDoctor | Dr. {doctor} | Dr. {doctor} |  |
| plan.version | version {n} | versija {n} |  |
| plan.planTitle | Plan title | Plāna nosaukums |  |
| plan.planTitlePlaceholder | Title, e.g. Lower left and front | Nosaukums, piem., Apakšā pa kreisi un priekšā |  |
| plan.patientLanguage | The patient's language for this plan | Pacienta valoda šim plānam |  |
| plan.clinicLanguage | The clinic's language | Klīnikas valoda |  |
| plan.saveDraft | Save draft | Saglabāt melnrakstu |  |
| plan.saved | Saved | Saglabāts |  |
| plan.saveFailed | The plan could not be saved. Check the connection and try again. | Plānu neizdevās saglabāt. Pārbaudiet savienojumu un mēģiniet vēlreiz. |  |
| plan.tapTeethFirst | Tap the teeth for these first: {items} | Vispirms pieskarieties zobiem šīm pozīcijām: {items} |  |
| plan.leaveUnsaved | The plan has changes that are not saved. Leave without saving? | Plānā ir nesaglabātas izmaiņas. Iziet bez saglabāšanas? |  |
| plan.leave | Leave | Iziet |  |
| plan.keepEditing | Keep editing | Turpināt labot |  |
| plan.close | Close | Aizvērt |  |
| plan.whatToDo | What to do | Kas jādara |  |
| plan.noTreatments | No treatment is offered in plans yet. The owner adds them in Settings → Patient price list. | Plānos vēl netiek piedāvāta neviena ārstēšana. Īpašnieks tās pievieno sadaļā Iestatījumi → Pacientu cenrādis. |  |
| plan.pickThenTap | Pick a treatment, then tap teeth. Prices from the patient price list. | Izvēlieties ārstēšanu, tad pieskarieties zobiem. Cenas no pacientu cenrāža. |  |
| plan.mouth | The mouth | Mute |  |
| plan.mapView | What the map shows | Ko rāda karte |  |
| plan.viewToday | Today | Šodien |  |
| plan.viewPlanOnTop | Plan on top | Plāns virsū |  |
| plan.viewOnlyPlan | Only plan | Tikai plāns |  |
| plan.mapLegend | Map legend | Kartes apzīmējumi |  |
| plan.legendThere | Solid: already there | Pilns: jau ir |  |
| plan.legendPlanned | Dashed: planned | Raustīta līnija: plānots |  |
| plan.legendExtraction | Extraction | Ekstrakcija |  |
| plan.options | Options | Varianti |  |
| plan.optionLabel | Plan {label} | Plāns {label} |  |
| plan.addOption | Option {label} | Variants {label} |  |
| plan.removeOption | Remove plan {label} | Noņemt plānu {label} |  |
| plan.removeOptionConfirm | Remove this option and its items? | Noņemt šo variantu un tā pozīcijas? |  |
| plan.optionTitle | The option's title | Varianta nosaukums |  |
| plan.optionTitlePlaceholder | Title (your words), e.g. Bridge | Nosaukums (jūsu vārdiem), piem., Tilts |  |
| plan.optionSubtitle | The option's sub-line | Varianta apakšvirsraksts |  |
| plan.optionSubtitlePlaceholder | Sub-line (your words) | Apakšvirsraksts (jūsu vārdiem) |  |
| plan.doctorRecommends | {doctor} recommends this option | {doctor} iesaka šo variantu |  |
| plan.theDoctor | The doctor | Ārsts |  |
| plan.items | Items | Pozīcijas |  |
| plan.noItems | No items yet. Pick a treatment on the left, then tap teeth. | Pozīciju vēl nav. Izvēlieties ārstēšanu kreisajā pusē, tad pieskarieties zobiem. |  |
| plan.done | Done | Gatavs |  |
| plan.notInPriceList | This treatment is no longer in the patient price list. Its price stays as it was. | Šīs ārstēšanas vairs nav pacientu cenrādī. Tās cena paliek tāda pati kā iepriekš. |  |
| plan.material | Material | Materiāls |  |
| plan.inHouse | In-house | Pašu laboratorija |  |
| plan.partnerNamed | Partner: {name} | Partneris: {name} |  |
| plan.partnerNotConnected | Partner not connected | Partneris nav savienots |  |
| plan.plusDays | `({ n }: Params) => `+${n} ${n === 1 ? 'day' : 'days'}`` | `({ n }: Params) => `+${count(n, 'diena', 'dienas')}`` |  |
| plan.perUnit | {price} / {unit} | {price} / {unit} |  |
| plan.shadeLater | Decide later | Izlemt vēlāk |  |
| plan.price | Price | Cena |  |
| plan.tapTeeth | Tap teeth on the map | Pieskarieties zobiem kartē |  |
| plan.changePrice | Change price | Mainīt cenu |  |
| plan.priceByHand | The price, changed by hand | Cena, mainīta manuāli |  |
| plan.priceChanged | Price changed | Cena mainīta |  |
| plan.useListPrice | Use the list price | Izmantot cenrāža cenu |  |
| plan.labNote | Note for the lab | Piezīme laboratorijai |  |
| plan.labNotePlaceholder | What the lab should know about the work | Kas laboratorijai jāzina par darbu |  |
| plan.labNoteHelp | Goes with the job when it is made. Never write the patient's name here: a partner may read it. | Tiek pievienota darbam, kad tas tiek izveidots. Nekad nerakstiet šeit pacienta vārdu: to var lasīt partneris. |  |
| plan.removeItem | Remove from this option | Noņemt no šī varianta |  |
| plan.treatmentTotal | Treatment total | Ārstēšana kopā |  |
| plan.packageDiscount | Package discount | Paketes atlaide |  |
| plan.packageDiscountPct | Package discount, % | Paketes atlaide, % |  |
| plan.total | Total | Kopā |  |
| plan.estimate | `({ visits, months, date }: Params) => `≈ ${visits} ${visits === 1 ? 'visit' : 'visits'}${months > 0 ? ` · about ${months} ${months === 1 ? 'month' : 'months'}` : ''} · ready earliest ${date}`` | `({ visits, months, date }: Params) => `≈ ${count(visits, 'vizīte', 'vizītes')}${months > 0 ? ` · aptuveni ${count(months, 'mēnesis', 'mēneši')}` : ''} · gatavs ne agrāk kā ${date}`` |  |
| plan.bothJaws | Both jaws | Abi žokļi |  |
| plan.statusDraft | Draft | Melnraksts |  |
| plan.statusPresented | Given to the patient | Izsniegts pacientam |  |
| plan.statusAccepted | Accepted | Pieņemts |  |
| plan.statusReplaced | Replaced by a new version | Aizstāts ar jaunu versiju |  |
| plan.statusDeclined | Declined | Noraidīts |  |
| plan.statusCancelled | Cancelled | Atcelts |  |
| plan.stepTreatment | Treatment | Ārstēšana |  |
| plan.stepSurgery | Surgery | Ķirurģija |  |
| plan.stepScan | Scan | Skenēšana |  |
| plan.stepFit | Fit | Uzstādīšana |  |
| plan.stepCheck | Check | Kontrole |  |
| plan.stepOther | Other | Cits |  |
| plan.plansPanel | Treatment plans | Ārstēšanas plāni |  |
| plan.newPlan | New plan | Jauns plāns |  |
| plan.noPlans | No treatment plans yet. | Ārstēšanas plānu vēl nav. |  |
| plan.chosen | chosen | izvēlēts |  |
| plan.deposit | Deposit {amount} | Avanss {amount} |  |
| plan.compareOptions | Next · compare options | Tālāk · salīdzināt variantus |  |
| plan.showToPatient | Show to patient | Rādīt pacientam |  |
| plan.compareTitle | Compare options | Variantu salīdzinājums |  |
| plan.patientSees | What the patient sees, in the plan's language. Nothing is given to the patient until you show it or make the PDF. | Ko redz pacients, plāna valodā. Pacientam nekas netiek nodots, kamēr jūs to neparādāt vai neizveidojat PDF. |  |
| plan.backToPlan | Back to the plan | Atpakaļ uz plānu |  |
| plan.makePdf | Make PDF | Izveidot PDF |  |
| plan.addTreatmentFirst | Add a treatment to the plan first. | Vispirms pievienojiet plānam ārstēšanu. |  |
| plan.missingNamesTitle | Names missing in {language} | Trūkst nosaukumu valodā: {language} |  |
| plan.missingNames | These have no name in {language}: {names}. The clinic's own name is shown instead. The names can be added in Settings → Patient price list. | Šiem nav nosaukuma valodā {language}: {names}. To vietā tiek rādīts klīnikas nosaukums. Nosaukumus var pievienot sadaļā Iestatījumi → Pacientu cenrādis. |  |
| plan.showAnyway | Show the clinic's names | Rādīt klīnikas nosaukumus |  |
| plan.addNamesFirst | Not now | Ne tagad |  |
| plan.presentFailed | The plan could not be shown to the patient: {reason} | Plānu neizdevās parādīt pacientam: {reason} |  |
| plan.pdfFailed | No PDF was made: {reason} | PDF netika izveidots: {reason} |  |
| plan.chooseFailed | The choice could not be saved. Try again. | Izvēli neizdevās saglabāt. Mēģiniet vēlreiz. |  |
| plan.visitsStep | Visits & payment | Vizītes un apmaksa |  |
| plan.acceptStep | Accept | Pieņemšana |  |
| plan.nextVisits | Next · visits & payment | Tālāk · vizītes un apmaksa |  |
| plan.nextAccept | Next · accept | Tālāk · pieņemšana |  |
| plan.whichOption | Which option | Kurš variants |  |
| plan.visitsTitle | Plan {label} · split into visits | Plāns {label} · sadalīts vizītēs |  |
| plan.autoSplit | Auto-split | Sadalīt automātiski |  |
| plan.addVisit | + Visit | + Vizīte |  |
| plan.visitsNote | Drag a piece of work to another visit, or pick it and choose “Move here”. Jobs are made at the scan visit. | Velciet darba daļu uz citu vizīti vai atlasiet to un izvēlieties „Pārvietot šeit“. Darbi tiek izveidoti skenēšanas vizītē. |  |
| plan.noVisits | No visits yet: Auto-split or + Visit. | Vizīšu vēl nav: Sadalīt automātiski vai + Vizīte. |  |
| plan.visitN | Visit {n} | Vizīte {n} |  |
| plan.booked | Booked | Pierakstīts |  |
| plan.paidAtVisit | Paid at this visit: {amount} | Apmaksa šajā vizītē: {amount} |  |
| plan.visitDay | Day | Diena |  |
| plan.visitTime | Time | Laiks |  |
| plan.visitLength | Length, min | Ilgums, min |  |
| plan.afterDays | after {n} days | pēc {n} dienām |  |
| plan.afterLabDays | after {n} working days for the lab | pēc {n} darba dienām laboratorijai |  |
| plan.removeVisit | Remove visit {n} | Noņemt vizīti {n} |  |
| plan.thatDay | Already in the calendar on {day} | Kalendārā {day} jau ir |  |
| plan.thatDayFree | No other visits that day. | Citu vizīšu tajā dienā nav. |  |
| plan.workAtVisit | Work at visit {n} | Darbs vizītē {n} |  |
| plan.emptyVisit | No work at this visit. | Šajā vizītē nav darba. |  |
| plan.moveHere | Move here | Pārvietot šeit |  |
| plan.moveOff | Take off the visits | Noņemt no vizītēm |  |
| plan.notAtVisit | Not at a visit yet | Vēl nav vizītē |  |
| plan.chipLabel | {work}, {step} | {work}, {step} |  |
| plan.earlyMark | Earlier than the step before it plus its wait | Agrāk nekā iepriekšējais solis plus tā gaidīšana |  |
| plan.earlyNote | Marked work is earlier than the step before it plus its wait. It is allowed: the doctor decides. | Atzīmētais darbs ir agrāk nekā iepriekšējais solis plus tā gaidīšana. Tas ir atļauts: lemj ārsts. |  |
| plan.howPays | How the patient pays | Kā pacients maksā |  |
| plan.payPerVisit | Per visit | Par katru vizīti |  |
| plan.payAllAtOnce | All at once | Visu uzreiz |  |
| plan.payAllAtOnceOff | All at once · {pct} % off · {amount} | Visu uzreiz · {pct} % atlaide · {amount} |  |
| plan.payInstalments | {months} × {amount} · from the clinic, no interest | {months} × {amount} · no klīnikas, bez procentiem |  |
| plan.payInstalmentsShort | Instalments from the clinic | Nomaksa no klīnikas |  |
| plan.depositField | Deposit, € | Avanss, € |  |
| plan.depositMovedNote | The deposit stays from the version before: no new deposit. | Avanss paliek no iepriekšējās versijas: jauna avansa nav. |  |
| plan.onAccepting | On accepting | Pieņemot |  |
| plan.lessDeposit | less deposit {amount} | mīnus avanss {amount} |  |
| plan.invoicedNo | Invoice {number} | Rēķins {number} |  |
| plan.invoiced | Invoiced | Rēķins izrakstīts |  |
| plan.invoiceVisit | Invoice this visit | Izrakstīt rēķinu par šo vizīti |  |
| plan.depositRow | Deposit | Avanss |  |
| plan.allAtOnceRow | All at once, visit {n} | Visu uzreiz, vizīte {n} |  |
| plan.instalmentRow | Instalment | Iemaksa |  |
| plan.acceptTitle | Accept the plan | Pieņemt plānu |  |
| plan.acceptSummary | Option {label} · {total} · {pay} · {visits} visits | Variants {label} · {total} · {pay} · vizītes: {visits} |  |
| plan.checklist | Before accepting | Pirms pieņemšanas |  |
| plan.checkPdf | The patient got the options and prices (PDF) | Pacients saņēma variantus un cenas (PDF) |  |
| plan.checkPdfMissing | Not given yet: make the PDF or show the options to the patient first. | Vēl nav izsniegts: vispirms izveidojiet PDF vai parādiet variantus pacientam. |  |
| plan.depositMoved | Deposit from the version before: it stays, no new deposit | Avanss no iepriekšējās versijas: paliek, jauna avansa nav |  |
| plan.noDeposit | No deposit | Bez avansa |  |
| plan.depositReceived | Deposit {amount} received now | Avanss {amount} saņemts tagad |  |
| plan.depositMethod | How it was paid | Kā tika samaksāts |  |
| plan.depositInvoicedOnly | Only the invoice is made; the payment is recorded later. | Tiek izrakstīts tikai rēķins; maksājums tiek reģistrēts vēlāk. |  |
| plan.depositReception | Deposit {amount} invoiced; reception records the payment | Avanss {amount} izrakstīts rēķinā; maksājumu reģistrē reģistratūra |  |
| plan.patientAgreed | The patient agreed to option {label} in person | Pacients klātienē piekrita variantam {label} |  |
| plan.acceptButton | Accept plan · book {n} visits | Pieņemt plānu · pierakstīt vizītes: {n} |  |
| plan.acceptNote | Books the visits and invoices the deposit. Recorded in the audit log with your name and the plan's fingerprint. Jobs come at the scan visit. | Pieraksta vizītes un izraksta rēķinu par avansu. Tiek ierakstīts audita žurnālā ar jūsu vārdu un plāna nospiedumu. Darbi tiek izveidoti skenēšanas vizītē. |  |
| plan.acceptCodeTitle | Accept the treatment plan | Ārstēšanas plāna pieņemšana |  |
| plan.acceptCodeExplain | Enter a code from your authenticator app. It confirms that you accept this plan with the patient's agreement; it counts as your signature. | Ievadiet kodu no autentifikatora lietotnes. Tas apstiprina, ka jūs pieņemat šo plānu ar pacienta piekrišanu; tas ir jūsu paraksts. |  |
| plan.acceptCodeConfirm | Accept plan | Pieņemt plānu |  |
| plan.acceptedTitle | The plan is accepted | Plāns ir pieņemts |  |
| plan.visitsBooked | {n} visits booked in the calendar. | Kalendārā pierakstītas vizītes: {n}. |  |
| plan.depositPaid | Deposit invoice {number}: paid. | Avansa rēķins {number}: apmaksāts. |  |
| plan.depositOpen | Deposit invoice {number}: open; reception records the payment. | Avansa rēķins {number}: neapmaksāts; maksājumu reģistrē reģistratūra. |  |
| plan.depositKept | The deposit invoice {number} from the version before stays. | Avansa rēķins {number} no iepriekšējās versijas paliek. |  |
| plan.instalmentsMade | The instalment invoices are made (Invoices → Payment plans). | Iemaksu rēķini ir izveidoti (Rēķini → Maksājumu grafiki). |  |
| plan.acceptedHash | Fingerprint (SHA-256) of what was accepted: {hash} | Pieņemtā nospiedums (SHA-256): {hash} |  |
| plan.leftVisitsTitle | {n} booked visits of the plan are no longer in it | Pierakstītās plāna vizītes, kuru tajā vairs nav: {n} |  |
| plan.cancelThoseVisits | Cancel these visits | Atcelt šīs vizītes |  |
| plan.keepThoseVisits | Keep them | Paturēt tās |  |
| plan.askReceptionVisits | Reception can cancel them in the calendar. | Reģistratūra var tās atcelt kalendārā. |  |
| plan.errFreshCode | The code was not fresh enough: enter a new code and accept again. | Kods nebija pietiekami svaigs: ievadiet jaunu kodu un pieņemiet vēlreiz. |  |
| plan.errPricesExpired | The prices of this plan are no longer valid: show the options or make the PDF again first. | Šī plāna cenas vairs nav spēkā: vispirms vēlreiz parādiet variantus vai izveidojiet PDF. |  |
| plan.errNoVisits | Split the plan into visits first. | Vispirms sadaliet plānu vizītēs. |  |
| plan.errVisitTime | Every visit needs a day and a time. | Katrai vizītei vajag dienu un laiku. |  |
| plan.untimed | {n} visits have no time yet. | Vizītes bez laika: {n}. |  |
| plan.errUnplaced | Every piece of work goes to a visit. | Katrai darba daļai jābūt vizītē. |  |
| plan.errNotAgreed | Tick that the patient agreed in person. | Atzīmējiet, ka pacients piekrita klātienē. |  |
| plan.errInstalmentsOff | The clinic's own instalments are off: choose another way to pay. | Klīnikas nomaksa ir izslēgta: izvēlieties citu apmaksas veidu. |  |
| plan.errFrozen | This plan is accepted and can no longer be changed. | Šis plāns ir pieņemts, un to vairs nevar mainīt. |  |
| plan.errReason | Write the reason for cancelling. | Ierakstiet atcelšanas iemeslu. |  |
| plan.acceptFailed | The plan could not be accepted: {reason} | Plānu neizdevās pieņemt: {reason} |  |
| plan.invoiceFailed | No invoice was made: {reason} | Rēķins netika izveidots: {reason} |  |
| plan.cancelVisitsFailed | The visits could not be cancelled: {reason} | Vizītes neizdevās atcelt: {reason} |  |
| plan.newVersion | New version | Jauna versija |  |
| plan.cancelPlan | Cancel plan | Atcelt plānu |  |
| plan.cancelTitle | Cancel the accepted plan | Pieņemtā plāna atcelšana |  |
| plan.cancelExplain | The booked visits are listed for you to cancel or keep. A refund of the deposit is a credit note of its invoice (Invoices), by someone who may edit payments. | Pierakstītās vizītes tiek parādītas, lai jūs tās atceltu vai paturētu. Avansa atmaksa ir tā rēķina kredītrēķins (Rēķini), ko izveido darbinieks, kuram ir tiesības labot maksājumus. |  |
| plan.cancelReason | Reason | Iemesls |  |
| plan.keepPlan | Keep the plan | Paturēt plānu |  |
| plan.depositInvoiceNo | Deposit invoice {number} | Avansa rēķins {number} |  |
| plan.depositInvoiced | Deposit {amount} invoiced | Avanss {amount} izrakstīts rēķinā |  |
| plan.makeJobs | Make jobs | Izveidot darbus |  |
| plan.makeJobsTitle | Jobs from visit {n} | Darbi no vizītes {n} |  |
| plan.makeJobsNote | One job per piece of work; work on connected teeth made by the same maker goes together. Split or join them, then open each in Add Job: nothing is made until you create it there. | Viens darbs katrai darba daļai; darbs uz savienotiem zobiem, ko izgatavo viens izgatavotājs, iet kopā. Sadaliet vai apvienojiet tos, tad atveriet katru sadaļā „Pievienot darbu“: nekas netiek izveidots, kamēr jūs to tur neizveidojat. |  |
| plan.joinJobs | Join | Apvienot |  |
| plan.closeMakeJobs | Close | Aizvērt |  |
| plan.joinOneMaker | Only work of one maker can be one job. | Vienā darbā var apvienot tikai viena izgatavotāja darbu. |  |
| plan.noJobsHere | No lab work starts at this visit. | Šajā vizītē laboratorijas darbs nesākas. |  |
| plan.pickToJoin | Pick job {n} to join | Izvēlēties darbu {n} apvienošanai |  |
| plan.jobN | Job {n} | Darbs {n} |  |
| plan.shadeDecideInAddJob | shade: choose it in Add Job | tonis: izvēlieties to sadaļā „Pievienot darbu“ |  |
| plan.shadeIs | shade {shade} | tonis {shade} |  |
| plan.jobDue | Due {day}, {time} (the working day before the fit visit) | Termiņš {day}, {time} (darba diena pirms uzstādīšanas vizītes) |  |
| plan.jobNoFit | No fit visit after it: set the deadline in Add Job. | Pēc tā nav uzstādīšanas vizītes: norādiet termiņu sadaļā „Pievienot darbu“. |  |
| plan.labNoteIs | Note for the lab: {note} | Piezīme laboratorijai: {note} |  |
| plan.openInAddJob | Open in Add Job | Atvērt sadaļā „Pievienot darbu“ |  |
| plan.splitJob | Split | Sadalīt |  |
| plan.jobsMade | Jobs made | Izveidotie darbi |  |
| plan.toJob | → Job {code} | → Darbs {code} |  |
| plan.toJobNoCode | → Job | → Darbs |  |
| plan.jobNotFromPlan | This job was made from the draft that was open, not from the plan: it is not linked to the plan. | Šis darbs tika izveidots no atvērtā melnraksta, nevis no plāna: tas nav saistīts ar plānu. |  |
| plan.jobLinkFailed | The job is made, but the plan could not be linked to it: {reason} | Darbs ir izveidots, bet plānu ar to neizdevās sasaistīt: {reason} |  |
| plan.showPlan | Show plan | Rādīt plānu |  |
| plan.shownPlan | Plan, version {n} · option {label} · {status} | Plāns, versija {n} · variants {label} · {status} |  |
| plan.planOnTooth | Plan on {n} | Plāns zobam {n} |  |
| plan.toothPicked | Picked: {teeth}. Choose its treatment above. | Atlasīts: {teeth}. Izvēlieties tam ārstēšanu augstāk. |  |
| plan.handTablet | Hand the tablet to the patient | Nodot planšeti pacientam |  |
| plan.kioskDoctor | Doctor | Ārsts |  |
| plan.continueVisits | Continue · visits & payment | Turpināt · vizītes un apmaksa |  |
| plan.chooseFirst | Choose an option first. | Vispirms izvēlieties variantu. |  |
| plan.adjust | Adjust | Pielāgot |  |
| plan.noMaterial | No material chosen | Materiāls nav izvēlēts |  |
| plan.busyWait | Wait a moment: the plan is being saved. | Brīdi uzgaidiet: plāns tiek saglabāts. |  |
| plan.readOnlyWhy | This plan is accepted or you may only read it: the language cannot be changed here. | Šis plāns ir pieņemts vai jūs to drīkstat tikai lasīt: valodu šeit nevar mainīt. |  |
| plan.waitPartner | the wait depends on the partner | gaidīšana atkarīga no partnera |  |
| plan.afterHours | the same day, after {n} h | tajā pašā dienā, pēc {n} h |  |
| plan.afterWeeks | after {n} weeks | pēc {n} nedēļām |  |
| plan.afterMonths | after {n} months | pēc {n} mēnešiem |  |
| plan.labHintSteps | usually {n} working days here | šeit parasti {n} darba dienas |  |
| plan.labHintPartner | this partner usually takes {n} working days | šis partneris parasti izgatavo {n} darba dienās |  |
| plan.labHintStepsWhy | The middle value of your last {jobs} jobs of this work type (Reports, Step times). Only a hint: you set the day. | Vidus vērtība no jūsu pēdējiem {jobs} šī darba veida darbiem (Atskaites, Soļu laiki). Tikai norāde: dienu nosakāt jūs. |  |
| plan.labHintPartnerWhy | The middle value of your last {jobs} jobs sent to this partner, from sent to received. Only a hint: you set the day. | Vidus vērtība no jūsu pēdējiem {jobs} šim partnerim nosūtītajiem darbiem, no nosūtīšanas līdz saņemšanai. Tikai norāde: dienu nosakāt jūs. |  |
| plan.paidHereTitle | Paid here, per treatment | Apmaksa šeit, pa ārstēšanām |  |
| plan.paidHereHelp | The share of each treatment's price paid at each of its visits. They add up to 100 %. The price list gives the default; this changes it for this plan only. | Katras ārstēšanas cenas daļa, ko maksā katrā tās vizītē. Kopā tās ir 100 %. Noklusējumu nosaka cenrādis; šeit to maina tikai šim plānam. |  |
| plan.paidHerePct | Paid at {step}, % | Apmaksa: {step}, % |  |
| plan.paidHereSum | These add up to {n} %, not 100 %. | Kopā tās ir {n} %, nevis 100 %. |  |
| plan.errPayShares | A treatment's shares paid at its visits do not add up to 100 %. | Kādas ārstēšanas apmaksas daļas tās vizītēs kopā nav 100 %. |  |
| plan.framework | Framework (bar) | Karkass (sija) |  |
| plan.noFramework | No framework | Bez karkasa |  |
| plan.frameworkPerBar | {price} per bar | {price} par siju |  |
| plan.frameworkPerImplant | {price} per implant | {price} par implantu |  |
| plan.frameworkPerSpan | {price} per span unit | {price} par tilta vienību |  |
| plan.madeBy | Who makes it | Kas izgatavo |  |
| plan.rescheduleOpen | Change the schedule | Mainīt grafiku |  |
| plan.rescheduleTitle | Change the schedule of what is left | Mainīt atlikuma maksājumu grafiku |  |
| plan.rescheduleHelp | {amount} is not invoiced yet. Change when and in how many parts it is paid; together they stay {amount}. Invoiced payments and the deposit stay as they are. The change is in the audit log. | {amount} vēl nav izrakstīts rēķinā. Mainiet, kad un cik daļās to maksā; kopā tās paliek {amount}. Rēķinos izrakstītie maksājumi un avanss paliek nemainīgi. Izmaiņa tiek ierakstīta audita žurnālā. |  |
| plan.restAtOnce | All the rest at once | Visu atlikumu uzreiz |  |
| plan.or | or | vai |  |
| plan.splitWhich | Payment | Maksājums |  |
| plan.splitParts | Monthly parts | Mēneša daļas |  |
| plan.splitInInstalments | Split into instalments | Sadalīt iemaksās |  |
| plan.kindInstalment | Instalment | Iemaksa |  |
| plan.kindAll | All at once | Visu uzreiz |  |
| plan.kindVisit | At a visit | Vizītē |  |
| plan.rescheduleDue | Payment {n}: due day | Maksājums {n}: termiņš |  |
| plan.rescheduleAmount | Payment {n}: amount | Maksājums {n}: summa |  |
| plan.rescheduleRemove | Remove payment {n} | Noņemt maksājumu {n} |  |
| plan.rescheduleAdd | Add a payment | Pievienot maksājumu |  |
| plan.rescheduleSum | Together {sum} of {left} | Kopā {sum} no {left} |  |
| plan.rescheduleSumWrong | The payments must add up to what is left. | Maksājumiem kopā jābūt vienādiem ar atlikumu. |  |
| plan.rescheduleReason | Why (optional, kept only as given or not) | Kāpēc (nav obligāti, tiek saglabāts tikai tas, vai iemesls norādīts) |  |
| plan.rescheduleSave | Save the new schedule | Saglabāt jauno grafiku |  |
| plan.rescheduleFailed | The schedule could not be changed: {reason} | Grafiku neizdevās mainīt: {reason} |  |
| plan.idleLocked | This screen was idle: enter a 4-digit PIN to go on. | Šis ekrāns bija neaktīvs: lai turpinātu, ievadiet 4 ciparu PIN. |  |
| plan.cancelCodeTitle | Cancel a plan with payments | Plāna ar maksājumiem atcelšana |  |
| plan.cancelCodeExplain | The patient has paid on this plan. Enter a code from your authenticator app to cancel it. | Pacients ir maksājis par šo plānu. Lai to atceltu, ievadiet kodu no autentifikatora lietotnes. |  |
| plan.bookingFeeCredit | The patient paid an online booking fee of {amount} on {date}. Accepting credits it against the first payment. | Pacients {date} samaksāja tiešsaistes pieraksta maksu {amount}. Pieņemot plānu, tā tiek ieskaitīta pirmajā maksājumā. |  |
| plan.bookingFeeCreditNoDate | The patient paid an online booking fee of {amount}. Accepting credits it against the first payment. | Pacients samaksāja tiešsaistes pieraksta maksu {amount}. Pieņemot plānu, tā tiek ieskaitīta pirmajā maksājumā. |  |
| plan.inclBookingFee | Incl. the online booking fee already paid, {amount} | Ieskaitot jau samaksāto tiešsaistes pieraksta maksu, {amount} |  |
| plan.bookingFeeOnDeposit | The online booking fee of {amount} the patient paid is taken off the deposit. | Pacienta samaksātā tiešsaistes pieraksta maksa {amount} tiek atskaitīta no avansa. |  |
| plan.depositByBookingFee | Deposit of {amount} paid by the online booking fee | Avanss {amount} samaksāts ar tiešsaistes pieraksta maksu |  |
| plan.bookingFeeCredited | Online booking fee of {amount} credited against the first payment | Tiešsaistes pieraksta maksa {amount} ieskaitīta pirmajā maksājumā |  |
| plan.alreadyIncluded | Already included in {service} | Jau iekļauts: {service} |  |
| plan.discountMaxShort | max {n} % | maks. {n} % |  |
| plan.discountReason | Reason for going above the maximum | Maksimuma pārsniegšanas iemesls |  |
| plan.discountReasonPlaceholder | e.g. a staff member, a long treatment | piem., darbinieks, ilga ārstēšana |  |
| plan.discountReasonHelp | Above the clinic's maximum of {n} %: only the owner or an admin, and the reason is kept in the audit log. | Virs klīnikas maksimuma {n} %: tikai īpašnieks vai administrators, un iemesls tiek saglabāts audita žurnālā. |  |
| plan.discountReasonMissing | Give a short reason for the discount above the maximum (option {options}). | Norādiet īsu iemeslu atlaidei virs maksimuma (variants {options}). |  |
| plan.discountOverMax | The package discount is at most {n} %. Only the owner or an admin can give more. | Paketes atlaide ir ne vairāk kā {n} %. Lielāku var piešķirt tikai īpašnieks vai administrators. |  |
| plan.doneBackToPatient | Done · back to patient | Gatavs · atpakaļ pie pacienta |  |
| plan.openPlanJobs | Open the jobs from this plan | Atvērt šī plāna darbus |  |
| plan.acceptedDetails | Details | Sīkāk |  |
| plan.noMaterials | No materials for this service · add them in Settings → Patient price list | Šim pakalpojumam nav materiālu · pievienojiet tos sadaļā Iestatījumi → Pacientu cenrādis |  |
| plan.usePartnerPrice | Use {name}'s price: {price} per unit | Izmantot partnera {name} cenu: {price} par vienību |  |
| plan.labCostOwn | Lab cost {cost} (own price list) · margin {margin} | Laboratorijas izmaksas {cost} (pašu cenrādis) · marža {margin} |  |
| plan.labCostPartner | Lab cost {cost} (last price from {name}) · margin {margin} | Laboratorijas izmaksas {cost} (pēdējā cena no {name}) · marža {margin} |  |
| plan.labCostPartnerUnknown | Lab cost: no earlier price from this partner for this work; it is agreed in the job's share. | Laboratorijas izmaksas: no šī partnera vēl nav cenas par šādu darbu; to saskaņo, nododot darbu. |  |
| plan.labCostOwnUnknown | Lab cost: the work type {type} has no price (Settings → Work types & prices). | Laboratorijas izmaksas: darba veidam {type} nav cenas (Iestatījumi → Darba veidi un cenas). |  |
| plan.labCostDoctorOnly | For the clinic only: never shown to the patient. | Tikai klīnikai: pacientam nekad netiek rādīts. |  |
| plan.gapPerson | a person | izpildītājs |  |
| plan.gapDue | a due date | termiņš |  |
| plan.gapShade | a shade | tonis |  |
| plan.gapMaterial | a material | materiāls |  |
| plan.makingJobs | Making the jobs from this plan… | Izveido darbus no šī plāna… |  |
| plan.jobsMadeTitle | Jobs made from this plan: {n} | No šī plāna izveidotie darbi: {n} |  |
| plan.jobMissing | Still needs {what} | Vēl vajag: {what} |  |
| plan.jobReady | Ready for the lab | Gatavs laboratorijai |  |
| plan.setUpNow | Set up now | Iestatīt tagad |  |
| plan.jobsNotMade | {n} jobs could not be made; make them from the visits board (Make jobs). | Darbus neizdevās izveidot: {n}; izveidojiet tos vizīšu pārskatā (Izveidot darbus). |  |
| plan.secondScreen | Show on a tablet or phone | Rādīt planšetē vai tālrunī |  |
| plan.secondScreenOn | On a second screen | Otrā ekrānā |  |
| plan.secondScreenTitle | Show this plan on a tablet or phone | Rādīt šo plānu planšetē vai tālrunī |  |
| plan.secondScreenScan | Point the tablet's or phone's camera at the code. The patient can compare the options there and choose one; your changes show there at once. | Pavērsiet planšetes vai tālruņa kameru pret kodu. Tur pacients var salīdzināt variantus un izvēlēties vienu; jūsu izmaiņas tur parādās uzreiz. |  |
| plan.secondScreenUntil | Works until {time}, while the plan is shown here | Darbojas līdz {time}, kamēr plāns ir atvērts šeit |  |
| plan.secondScreenOpens | opened: {n} | atvērts: {n} |  |
| plan.secondScreenStop | Stop showing | Beigt rādīt |  |
| plan.secondScreenNew | New code | Jauns kods |  |
| plan.secondScreenStarting | Making the code… | Izveido kodu… |  |
| plan.secondScreenEnded | The code has ended. Make a new one to show the plan again. | Koda derīgums ir beidzies. Izveidojiet jaunu, lai atkal parādītu plānu. |  |
| plan.secondScreenFailed | The code could not be made. Check the connection and try again. | Kodu neizdevās izveidot. Pārbaudiet savienojumu un mēģiniet vēlreiz. |  |
| plan.labCostPartnerFrom | Lab cost {cost} ({name}, from job #{job}, {date}) · margin {margin} | Laboratorijas izmaksas {cost} ({name}, no darba #{job}, {date}) · marža {margin} |  |
| plan.labCostPartnerFromDay | Lab cost {cost} ({name}, from a job on {date}) · margin {margin} | Laboratorijas izmaksas {cost} ({name}, no darba {date}) · marža {margin} |  |
| plan.labCostSet | Lab cost {cost} (set for this plan) · margin {margin} | Laboratorijas izmaksas {cost} (noteiktas šim plānam) · marža {margin} |  |
| plan.labCostChange | Change lab cost | Mainīt laboratorijas izmaksas |  |
| plan.labCostUsual | Use the usual figure | Izmantot parasto summu |  |
| plan.labCostField | Lab cost for this plan (€, all units) | Laboratorijas izmaksas šim plānam (€, visas vienības) |  |
| plan.slotClosed | The clinic is closed that day. | Tajā dienā klīnika ir slēgta. |  |
| plan.slotOutside | Outside the clinic's hours that day ({hours}). | Ārpus klīnikas darba laika tajā dienā ({hours}). |  |
| plan.slotFull | Taken: all the clinic's chairs ({chairs}) are booked at that time. | Aizņemts: visi klīnikas krēsli ({chairs}) tajā laikā ir aizņemti. |  |
| plan.slotOwnPlan | The same time as visit {n} of this plan. | Tas pats laiks, kas šī plāna vizītei {n}. |  |
| plan.slotNoDoctor | The calendar does not record a doctor or chair per visit: the visits are counted against the clinic's chairs. | Kalendārs nefiksē ārstu vai krēslu katrai vizītei: vizītes tiek skaitītas pret klīnikas krēslu skaitu. |  |
| plan.hoursUnknown | The clinic's opening hours are not set (Settings → Online booking): only the other visits are checked. | Klīnikas darba laiks nav iestatīts (Iestatījumi → Tiešsaistes pieraksts): tiek pārbaudītas tikai citas vizītes. |  |
| plan.openWeek | Clinic's week | Klīnikas nedēļa |  |
| plan.hideWeek | Hide the week | Paslēpt nedēļu |  |
| plan.weekTitle | The clinic's week, {from} – {to} | Klīnikas nedēļa, {from} – {to} |  |
| plan.weekPrev | Previous week | Iepriekšējā nedēļa |  |
| plan.weekNext | Next week | Nākamā nedēļa |  |
| plan.weekBookedKey | Booked (type and length only) | Aizņemts (tikai veids un ilgums) |  |
| plan.weekFreeKey | Free for this visit ({min} min) | Brīvs šai vizītei ({min} min) |  |
| plan.weekPlanKey | This plan's visits | Šī plāna vizītes |  |
| plan.weekFreeAt | {day} {time}: free, pick this time | {day} {time}: brīvs, izvēlēties šo laiku |  |
| plan.weekBooked | {type} · {min} min | {type} · {min} min |  |
| plan.weekVisit | Visit | Vizīte |  |
| plan.weekClosed | Closed | Slēgts |  |
| plan.weekPlanVisit | Visit {n} | Vizīte {n} |  |
| plan.weekLoading | Loading the calendar… | Ielādē kalendāru… |  |

### 4.2. Smile preview (`smile.*`, 22)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| smile.title | Smile illustration | Smaida ilustrācija |  |
| smile.now | Now | Tagad |  |
| smile.after | After | Pēc |  |
| smile.view | Now or after this option | Tagad vai pēc šī varianta |  |
| smile.woman | Woman | Sieviete |  |
| smile.man | Man | Vīrietis |  |
| smile.under50 | Under 50 | Līdz 50 |  |
| smile.from50 | 50+ | 50+ |  |
| smile.beard | Beard | Bārda |  |
| smile.tone | Skin tone of the drawing | Zīmējuma ādas tonis |  |
| smile.toneN | Skin tone {n} of 6 | Ādas tonis {n} no 6 |  |
| smile.chooseFace | Choose a face for the drawing: woman or man, and the age. | Izvēlieties seju zīmējumam: sieviete vai vīrietis un vecums. |  |
| smile.unavailable | The illustration could not be drawn on this computer. | Ilustrāciju šajā datorā neizdevās uzzīmēt. |  |
| smile.drawing | Drawing… | Zīmē… |  |
| smile.show | Show it to the patient and in the PDF | Rādīt to pacientam un PDF |  |
| smile.faceNotStored | The face is kept with this plan's presentation only, never with the patient's details. | Seja tiek saglabāta tikai kopā ar šī plāna prezentāciju, nekad ar pacienta datiem. |  |
| smile.naturalShade | Natural shade | Dabiskais tonis |  |
| smile.naturalShadeNone | Not recorded (A3 is drawn) | Nav norādīts (zīmēts A3) |  |
| smile.naturalShadeHelp | The shade of the patient's own teeth, for the smile illustration of a treatment plan. | Pacienta paša zobu tonis, ārstēšanas plāna smaida ilustrācijai. |  |
| smile.naturalShadeSaved | Natural shade saved | Dabiskais tonis saglabāts |  |
| smile.whitening | Whitening: the shade set on the plan item is the target for the natural teeth (smile illustration) | Balināšana: plāna pozīcijā iestatītais tonis ir mērķis dabiskajiem zobiem (smaida ilustrācija) |  |
| smile.whiteningTarget | Whitening target | Balināšanas mērķa tonis |  |

### 4.3. Settings → Patient price list (treatment plans) (`planPrice.*`, 65)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| planPrice.visitTypes | Visit type of a booked plan visit | Pierakstītas plāna vizītes veids |  |
| planPrice.visitTypesHelp | Accepting a plan books its visits with this type, by the kind of their main work. Empty: no type. | Pieņemot plānu, tā vizītes tiek pierakstītas ar šo veidu atkarībā no to galvenā darba veida. Tukšs: bez veida. |  |
| planPrice.noVisitType | No type | Bez veida |  |
| planPrice.payAllPct | “All at once” discount, % | „Visu uzreiz“ atlaide, % |  |
| planPrice.heading | Treatment plans | Ārstēšanas plāni |  |
| planPrice.neverPublic | Only for treatment plans in Wivo: none of this is shown on the website. | Tikai ārstēšanas plāniem Wivo: nekas no šī netiek rādīts tīmekļa vietnē. |  |
| planPrice.notInPlans | Not offered in treatment plans. | Netiek piedāvāts ārstēšanas plānos. |  |
| planPrice.offerInPlans | Offer in treatment plans | Piedāvāt ārstēšanas plānos |  |
| planPrice.removeFromPlans | Remove from plans | Noņemt no plāniem |  |
| planPrice.offered | Shown in the treatment plan builder | Redzams ārstēšanas plāna veidotājā |  |
| planPrice.unit | Price per | Cena par |  |
| planPrice.unitTooth | Tooth | Zobs |  |
| planPrice.unitBridge | Bridge unit | Tilta vienība |  |
| planPrice.unitArch | Jaw | Žoklis |  |
| planPrice.unitMouth | Whole mouth | Visa mute |  |
| planPrice.unitItem | Once | Vienreiz |  |
| planPrice.mark | On the mouth map | Mutes kartē |  |
| planPrice.markRestoration | Dashed outline | Raustīta kontūra |  |
| planPrice.markExtraction | Red cross (extraction) | Sarkans krusts (ekstrakcija) |  |
| planPrice.markImplant | Implant mark | Implanta zīme |  |
| planPrice.markSurface | Dot (surface) | Punkts (virsma) |  |
| planPrice.markNone | Nothing | Nekas |  |
| planPrice.restoration | Lab work (Add Job's kind) | Laboratorijas darbs („Pievienot darbu“ veids) |  |
| planPrice.noLabWork | No lab work | Bez laboratorijas darba |  |
| planPrice.workType | Work type of its job | Darba veids tā darbam |  |
| planPrice.noWorkType | None | Nav |  |
| planPrice.pricePerUnit | Price per unit | Cena par vienību |  |
| planPrice.pricePerUnitHelp | Used when there is no material and no calculator price. | Tiek izmantota, ja nav materiāla un kalkulatora cenas. |  |
| planPrice.showNames | The patient's words in each language | Teksti pacientam katrā valodā |  |
| planPrice.hideNames | Hide the languages | Paslēpt valodas |  |
| planPrice.patientWordsIn | For the patient, in {language} | Pacientam, valodā: {language} |  |
| planPrice.materials | Materials | Materiāli |  |
| planPrice.noMaterials | No materials: one price. | Bez materiāliem: viena cena. |  |
| planPrice.materialName | Material name | Materiāla nosaukums |  |
| planPrice.materialPrice | Patient price per unit | Cena pacientam par vienību |  |
| planPrice.madeBy | Who makes it | Kas izgatavo |  |
| planPrice.partner | Partner | Partneris |  |
| planPrice.choosePartner | Choose a partner | Izvēlieties partneri |  |
| planPrice.labDays | Lab days | Laboratorijas dienas |  |
| planPrice.extraDays | Extra days | Papildu dienas |  |
| planPrice.asksShade | Shade asked | Prasa toni |  |
| planPrice.archived | Archived | Arhivēts |  |
| planPrice.removeMaterial | Remove material | Noņemt materiālu |  |
| planPrice.addMaterial | Add material | Pievienot materiālu |  |
| planPrice.outsideRange | A plan price ({prices}) is outside the website's range {from}–{to}. The website and the plans would say different things. | Plāna cena ({prices}) ir ārpus tīmekļa vietnes diapazona {from}–{to}. Vietnē un plānos būtu rakstīts atšķirīgi. |  |
| planPrice.stepKind | Kind of visit | Vizītes veids |  |
| planPrice.waitsForLab | Waits for the lab | Gaida laboratoriju |  |
| planPrice.paidHere | Paid at this visit | Apmaksa šajā vizītē |  |
| planPrice.defaultsHeading | Treatment plan settings | Ārstēšanas plānu iestatījumi |  |
| planPrice.defaultDiscount | Package discount a new option starts with, % | Paketes atlaide, ar ko sākas jauns variants, % |  |
| planPrice.maxDiscount | Most a doctor may give, % | Lielākā atlaide, ko drīkst piešķirt ārsts, % |  |
| planPrice.longestVisit | Longest visit, minutes | Garākā vizīte, minūtes |  |
| planPrice.scansTogether | All scans of an option at one visit | Visas varianta skenēšanas vienā vizītē |  |
| planPrice.defaultsHelp | Arithmetic only: the plan adds up prices and visit days from your own price list. | Tikai aritmētika: plāns saskaita cenas un vizīšu dienas no jūsu pašu cenrāža. |  |
| planPrice.deposit | Deposit, € | Avanss, € |  |
| planPrice.validDays | Prices hold, days | Cenas spēkā, dienas |  |
| planPrice.instalments | Clinic's own instalments, months | Klīnikas nomaksa, mēneši |  |
| planPrice.instalmentsOff | Off | Izslēgts |  |
| planPrice.unitImplant | Implant | Implants |  |
| planPrice.patientLangs | Your patients' languages | Jūsu pacientu valodas |  |
| planPrice.patientLangsHelp | Besides the clinic's own language. A service's name is flagged as missing only in these. | Papildus klīnikas valodai. Pakalpojuma nosaukums tiek atzīmēts kā trūkstošs tikai šajās valodās. |  |
| planPrice.labBufferDays | Lab work due, working days before the fit visit | Laboratorijas darba termiņš, darba dienas pirms uzstādīšanas vizītes |  |
| planPrice.idlePinMin | Ask for a PIN on Accept after idle minutes (0: never) | Prasīt PIN, pieņemot plānu, pēc tik minūšu dīkstāves (0: nekad) |  |
| planPrice.acceptCode | Ask for a code when accepting a plan | Prasīt kodu, pieņemot plānu |  |
| planPrice.acceptHelp | Accepting needs the patient's agreement and permission to write treatment plans. The audit log records who, when and the plan's fingerprint. A code from the authenticator app is always asked for cancelling a plan with payments and for deleting a draft. | Lai pieņemtu plānu, vajag pacienta piekrišanu un tiesības rakstīt ārstēšanas plānus. Audita žurnālā tiek ierakstīts, kas, kad un plāna nospiedums. Kods no autentifikatora lietotnes vienmēr tiek prasīts, atceļot plānu ar maksājumiem un dzēšot melnrakstu. |  |

### 4.4. Kiosk mode and its PIN (`kioskPin.*`, 28)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| kioskPin.title | Kiosk PIN | Kioska PIN |  |
| kioskPin.intro | Four digits that only you know. When a patient holds the tablet (a treatment plan's "Hand the tablet to the patient"), you or any colleague who may write treatment plans tap "Doctor" and enter your own PIN to take it back. Each time is in the audit log with the person's name. Your account password works too. | Četri cipari, ko zināt tikai jūs. Kad pacients tur planšeti (ārstēšanas plāna „Nodot planšeti pacientam“), jūs vai jebkurš kolēģis, kurš drīkst rakstīt ārstēšanas plānus, pieskaras „Ārsts“ un ievada savu PIN, lai to paņemtu atpakaļ. Katra reize tiek ierakstīta audita žurnālā ar personas vārdu. Der arī jūsu konta parole. |  |
| kioskPin.isSet | Your PIN is set. | Jūsu PIN ir iestatīts. |  |
| kioskPin.notSet | No PIN yet. | PIN vēl nav. |  |
| kioskPin.set | Set a PIN | Iestatīt PIN |  |
| kioskPin.change | Change PIN | Mainīt PIN |  |
| kioskPin.remove | Remove PIN | Noņemt PIN |  |
| kioskPin.newPin | New PIN (4 digits) | Jauns PIN (4 cipari) |  |
| kioskPin.again | The same again | Vēlreiz to pašu |  |
| kioskPin.mismatch | The two PINs are not the same. | Abi PIN nesakrīt. |  |
| kioskPin.save | Save PIN | Saglabāt PIN |  |
| kioskPin.format | A PIN is exactly 4 digits. | PIN ir tieši 4 cipari. |  |
| kioskPin.saveFailed | The PIN could not be saved. Try again. | PIN neizdevās saglabāt. Mēģiniet vēlreiz. |  |
| kioskPin.setFirstTitle | Set your PIN first | Vispirms iestatiet savu PIN |  |
| kioskPin.setFirst | While the patient holds the tablet, nothing else in Wivo can be opened. You take it back by tapping "Doctor" and entering these 4 digits (or your account password). You can change them later in Settings, Security. | Kamēr pacients tur planšeti, Wivo nevar atvērt neko citu. Jūs to paņemat atpakaļ, pieskaroties „Ārsts“ un ievadot šos 4 ciparus (vai konta paroli). Tos vēlāk var mainīt sadaļā Iestatījumi, Drošība. |  |
| kioskPin.unlockTitle | Back to the doctor | Atpakaļ pie ārsta |  |
| kioskPin.pinHelp | Enter your 4-digit PIN. | Ievadiet savu 4 ciparu PIN. |  |
| kioskPin.passwordHelp | Enter your account password. | Ievadiet sava konta paroli. |  |
| kioskPin.pin | PIN | PIN |  |
| kioskPin.password | Password | Parole |  |
| kioskPin.usePasswordLink | Use my password | Izmantot paroli |  |
| kioskPin.usePin | Use my PIN | Izmantot PIN |  |
| kioskPin.usePassword | You have no PIN: enter your account password. | Jums nav PIN: ievadiet sava konta paroli. |  |
| kioskPin.wrong | Wrong PIN. {n} tries left. | Nepareizs PIN. Atlikušie mēģinājumi: {n}. |  |
| kioskPin.locked | Too many wrong PINs: wait 5 minutes, or use your password. | Pārāk daudz nepareizu PIN: uzgaidiet 5 minūtes vai izmantojiet paroli. |  |
| kioskPin.checkFailed | The PIN could not be checked. Try again, or use your password. | PIN neizdevās pārbaudīt. Mēģiniet vēlreiz vai izmantojiet paroli. |  |
| kioskPin.pinHelpAnyone | Enter your 4-digit PIN. Any colleague who may write treatment plans can use their own. | Ievadiet savu 4 ciparu PIN. Jebkurš kolēģis, kurš drīkst rakstīt ārstēšanas plānus, var izmantot savu. |  |
| kioskPin.choosePerson | Two people use this PIN. Tap your name. | Šo PIN izmanto divi cilvēki. Pieskarieties savam vārdam. |  |

### 4.5. Case editor (shade and case details) (`caseEditor.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| caseEditor.typeLine | → {type} (price, pay and steps) | → {type} (cena, apmaksa un posmi) |  |
| caseEditor.changeType | Change | Mainīt |  |
| caseEditor.changeTypeOf | Change the work type ({type}) | Mainīt darba veidu ({type}) |  |
| caseEditor.finishTitle | Stump shade, glaze and texture | Celma tonis, glazūra un tekstūra |  |
| caseEditor.jobFinishInDescription | The whole job's glaze and texture are in its description. Untick Same for all items to give this item its own. | Visa darba glazūra un tekstūra ir norādīta tā aprakstā. Noņemiet atzīmi „Vienādi visām pozīcijām“, lai šai pozīcijai būtu savas. |  |

### 4.6. Settings → Patient price list: the service editor (`serviceEditor.*`, 117)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| serviceEditor.whereHeading | Where it is used | Kur tiek izmantots |  |
| serviceEditor.inPlans | Treatment plan builder | Ārstēšanas plāna veidotājs |  |
| serviceEditor.inPlansHelp | Offered when a doctor builds a treatment plan. Never shown on the website. | Tiek piedāvāts, kad ārsts veido ārstēšanas plānu. Tīmekļa vietnē netiek rādīts nekad. |  |
| serviceEditor.onWebsite | Website | Tīmekļa vietne |  |
| serviceEditor.onWebsiteHelp | Shown on the clinic's public price list. Off until you switch it on. | Tiek rādīts klīnikas publiskajā cenrādī. Izslēgts, kamēr jūs to neieslēdzat. |  |
| serviceEditor.whatHeading | What it is | Kas tas ir |  |
| serviceEditor.whatHelp | All the patient's words, in each language. A language left empty uses the clinic's language. | Visi teksti pacientam katrā valodā. Ja valoda atstāta tukša, tiek izmantota klīnikas valoda. |  |
| serviceEditor.langMissingName | No name in this language yet | Šajā valodā vēl nav nosaukuma |  |
| serviceEditor.clinicLanguage | The clinic's language | Klīnikas valoda |  |
| serviceEditor.priceHeading | Price | Cena |  |
| serviceEditor.priceHelp | One price. The website's “from” price and the treatment plans are worked out from it. | Viena cena. No tās tiek aprēķināta tīmekļa vietnes cena „no“ un ārstēšanas plāni. |  |
| serviceEditor.pricedPer | Priced per | Cena par |  |
| serviceEditor.unitTreatment | Treatment | Ārstēšana |  |
| serviceEditor.unitSpan | Span unit | Tilta vienība |  |
| serviceEditor.price | Price, € | Cena, € |  |
| serviceEditor.oldRange | The website still shows the old range {from}–{to} €. Enter the price to replace it. | Tīmekļa vietnē joprojām redzams vecais diapazons {from}–{to} €. Ievadiet cenu, lai to aizstātu. |  |
| serviceEditor.materialsHelp | A material with its own full price per unit, used instead of the price above. | Materiāls ar savu pilno cenu par vienību, ko izmanto augstāk norādītās cenas vietā. |  |
| serviceEditor.frameworks | Frameworks (bars) | Karkasi (sijas) |  |
| serviceEditor.frameworksHelp | A bar the treatment can be made on, priced as its own line in a plan. | Sija, uz kuras var veikt ārstēšanu; plānā tai ir sava rinda ar savu cenu. |  |
| serviceEditor.frameworkName | Framework name | Karkasa nosaukums |  |
| serviceEditor.frameworkPrice | Framework price, € | Karkasa cena, € |  |
| serviceEditor.frameworkPer | Framework priced per | Karkasa cena par |  |
| serviceEditor.perBar | Bar | Sija |  |
| serviceEditor.perImplant | Implant under it | Implants zem tā |  |
| serviceEditor.perSpan | Span unit | Tilta vienība |  |
| serviceEditor.addFramework | Add framework | Pievienot karkasu |  |
| serviceEditor.removeFramework | Remove framework | Noņemt karkasu |  |
| serviceEditor.tiers | Volume prices | Apjoma cenas |  |
| serviceEditor.tiersHelp | From this many units on, each unit costs less. | Sākot no šī vienību skaita, katra vienība maksā mazāk. |  |
| serviceEditor.tierFrom | From | No |  |
| serviceEditor.tierUnits | units | vienības |  |
| serviceEditor.tierPrice | Price per unit, € | Cena par vienību, € |  |
| serviceEditor.perUnit | € per unit | € par vienību |  |
| serviceEditor.perUnitShort | Per unit | Par vienību |  |
| serviceEditor.addTier | Add volume price | Pievienot apjoma cenu |  |
| serviceEditor.removeTier | Remove volume price | Noņemt apjoma cenu |  |
| serviceEditor.removeAddOn | Remove add-on | Noņemt papildinājumu |  |
| serviceEditor.visitsHeading | Visits | Vizītes |  |
| serviceEditor.visitsHelp | Visit 1 (blue) is the visit booked online: its length is what the calendar blocks. The waits are yours to set: Wivo never suggests one. | Vizīte 1 (zilā) ir tiešsaistē pierakstītā vizīte: tās ilgumu kalendārs bloķē. Gaidīšanas laikus nosakāt jūs: Wivo tos nekad nepiedāvā. |  |
| serviceEditor.colName | Name | Nosaukums |  |
| serviceEditor.colType | Type | Veids |  |
| serviceEditor.colMin | Min | Min |  |
| serviceEditor.colWait | Wait before | Gaidīšana pirms |  |
| serviceEditor.colLab | Lab | Lab. |  |
| serviceEditor.colPaid | Paid here % | Apmaksa šeit % |  |
| serviceEditor.colPartner | Made by a partner | Izgatavo partneris |  |
| serviceEditor.noType | No type | Bez veida |  |
| serviceEditor.typeByKind | {type} (by its kind) | {type} (pēc tā veida) |  |
| serviceEditor.typeNotInList | {type} (not in the list) | {type} (nav sarakstā) |  |
| serviceEditor.newType | + New type | + Jauns veids |  |
| serviceEditor.newTypeName | New visit type | Jauns vizītes veids |  |
| serviceEditor.addType | Add | Pievienot |  |
| serviceEditor.cancel | Cancel | Atcelt |  |
| serviceEditor.unitHours | hours | stundas |  |
| serviceEditor.unitDays | days | dienas |  |
| serviceEditor.unitWeeks | weeks | nedēļas |  |
| serviceEditor.unitMonths | months | mēneši |  |
| serviceEditor.dependsOnPartner | depends on the partner | atkarīgs no partnera |  |
| serviceEditor.bookedOnline | Booked online | Pierakstīts tiešsaistē |  |
| serviceEditor.paySum | Paid here adds up to {sum} % | Apmaksa šeit kopā {sum} % |  |
| serviceEditor.paySumOff | Paid here adds up to {sum} %, not 100 %. | Apmaksa šeit kopā {sum} %, nevis 100 %. |  |
| serviceEditor.restOnLast | Put the rest on the last visit | Atlikumu likt uz pēdējo vizīti |  |
| serviceEditor.totalTime | Total time | Kopējais laiks |  |
| serviceEditor.visitsN | Visits: {n} | Vizītes: {n} |  |
| serviceEditor.timeOneVisit | one visit | viena vizīte |  |
| serviceEditor.aboutDay | about 1 day | apmēram 1 diena |  |
| serviceEditor.aboutDays | about {n} days | apmēram {n} dienas |  |
| serviceEditor.aboutWeeks | about {n} weeks | apmēram {n} nedēļas |  |
| serviceEditor.aboutMonths | about {n} months | apmēram {n} mēneši |  |
| serviceEditor.partnerTimeNote | A partner's lab time is added when the partner is picked in the plan. | Partnera laboratorijas laiks tiek pieskaitīts, kad partneris ir izvēlēts plānā. |  |
| serviceEditor.ownWordsHelp | Optional: your own words for the whole time, for the patient. Empty: worked out from the visits. | Nav obligāti: jūsu pašu vārdi par visu laiku, pacientam. Tukšs: aprēķina pēc vizītēm. |  |
| serviceEditor.labHeading | When it becomes lab work | Kad tas kļūst par laboratorijas darbu |  |
| serviceEditor.mapStyle | Job's mouth-map style | Darba stils mutes kartē |  |
| serviceEditor.mapStyleAuto | From the kind | Pēc veida |  |
| serviceEditor.styleRestoration | Restoration | Restaurācija |  |
| serviceEditor.styleImplant | Implant | Implants |  |
| serviceEditor.styleBridge | Bridge | Tilts |  |
| serviceEditor.jobRule | The job is made at the last visit before the first visit that waits for the lab. | Darbs tiek izveidots pēdējā vizītē pirms pirmās vizītes, kas gaida laboratoriju. |  |
| serviceEditor.jobAt | Here: visit {n} ({name}). | Šeit: vizīte {n} ({name}). |  |
| serviceEditor.jobNone | No visit waits for the lab yet: no job is made. | Neviena vizīte vēl negaida laboratoriju: darbs netiek izveidots. |  |
| serviceEditor.websiteHeading | Website | Tīmekļa vietne |  |
| serviceEditor.websiteOn | On the website | Tīmekļa vietnē |  |
| serviceEditor.websiteOff | Not on the website | Nav tīmekļa vietnē |  |
| serviceEditor.calculator | Price calculator on the website | Cenas kalkulators tīmekļa vietnē |  |
| serviceEditor.calculatorHelp | The patient adds up the price for several units before getting in touch. | Pacients pirms sazināšanās aprēķina cenu vairākām vienībām. |  |
| serviceEditor.calculatorKept | Remove the volume prices and add-ons first: they are part of the calculator. | Vispirms noņemiet apjoma cenas un papildinājumus: tie ir daļa no kalkulatora. |  |
| serviceEditor.confirmation | Proof asked at online booking | Apstiprinājums, ko prasa tiešsaistes pierakstā |  |
| serviceEditor.confirmNone | None (a payment at booking is enough) | Nav (pietiek ar maksājumu pierakstoties) |  |
| serviceEditor.confirmCode | Personal identification code | Personas kods |  |
| serviceEditor.confirmSmartId | Smart-ID | Smart-ID |  |
| serviceEditor.bookingId | Online booking: the booking system's service | Tiešsaistes pieraksts: pakalpojums pierakstu sistēmā |  |
| serviceEditor.bookingIdHelp | Empty: the website shows the service but does not book it. | Tukšs: tīmekļa vietne rāda pakalpojumu, bet tam nevar pierakstīties. |  |
| serviceEditor.bookingLength | Booked online: visit 1, {min} min. | Pierakstīts tiešsaistē: vizīte 1, {min} min. |  |
| serviceEditor.bookingNoLength | Visit 1 has no length yet: the website cannot offer a time. | Vizītei 1 vēl nav ilguma: tīmekļa vietne nevar piedāvāt laiku. |  |
| serviceEditor.checksHeading | Before saving | Pirms saglabāšanas |  |
| serviceEditor.checksNone | Nothing missing. | Nekā netrūkst. |  |
| serviceEditor.goTo | Show | Rādīt |  |
| serviceEditor.fix | Fix | Labot |  |
| serviceEditor.checkLangs | No name in: {langs} | Nav nosaukuma: {langs} |  |
| serviceEditor.checkLabWorkType | A visit waits for the lab, but the job has no work type. | Vizīte gaida laboratoriju, bet darbam nav darba veida. |  |
| serviceEditor.issueNoId | The service has no ID. | Pakalpojumam nav ID. |  |
| serviceEditor.issueNoName | No name for the patient. | Nav nosaukuma pacientam. |  |
| serviceEditor.issueNoPrice | No price. | Nav cenas. |  |
| serviceEditor.issueRangeInverted | The highest price is below the lowest. | Augstākā cena ir zemāka par zemāko. |  |
| serviceEditor.issueNoLength | Visit 1 has no length. | Vizītei 1 nav ilguma. |  |
| serviceEditor.issueBookableMissing | The visit booked online does not exist. | Tiešsaistē pierakstāmā vizīte neeksistē. |  |
| serviceEditor.planPreview | In a treatment plan | Ārstēšanas plānā |  |
| serviceEditor.example | Example: | Piemērs: |  |
| serviceEditor.fewer | One fewer | Par vienu mazāk |  |
| serviceEditor.more | One more | Par vienu vairāk |  |
| serviceEditor.material | Material | Materiāls |  |
| serviceEditor.noPricePreview | No price yet. | Cenas vēl nav. |  |
| serviceEditor.total | Total | Kopā |  |
| serviceEditor.discount | Starting discount {pct} %: −{amount} | Sākuma atlaide {pct} %: −{amount} |  |
| serviceEditor.deposit | Deposit, on accepting | Avanss, pieņemot plānu |  |
| serviceEditor.visitN | Visit {n} | Vizīte {n} |  |
| serviceEditor.websitePreview | On the website | Tīmekļa vietnē |  |

### 4.7. Common words (weekdays, buttons) (`common.*`, 25)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| common.weekdayLongMon | Monday | Pirmdiena |  |
| common.weekdayLongTue | Tuesday | Otrdiena |  |
| common.weekdayLongWed | Wednesday | Trešdiena |  |
| common.weekdayLongThu | Thursday | Ceturtdiena |  |
| common.weekdayLongFri | Friday | Piektdiena |  |
| common.weekdayLongSat | Saturday | Sestdiena |  |
| common.weekdayLongSun | Sunday | Svētdiena |  |
| common.weekdayShortMon | Mon | Pr |  |
| common.weekdayShortTue | Tue | Ot |  |
| common.weekdayShortWed | Wed | Tr |  |
| common.weekdayShortThu | Thu | Ce |  |
| common.weekdayShortFri | Fri | Pk |  |
| common.weekdayShortSat | Sat | Se |  |
| common.weekdayShortSun | Sun | Sv |  |
| common.weekdayLetterMon | M | P |  |
| common.weekdayLetterTue | T | O |  |
| common.weekdayLetterWed | W | T |  |
| common.weekdayLetterThu | T | C |  |
| common.weekdayLetterFri | F | P |  |
| common.weekdayLetterSat | S | S |  |
| common.weekdayLetterSun | S | S |  |
| common.importCsv | Import CSV | Importēt CSV |  |
| common.number | Number | Numurs |  |
| common.printId | Print ID | Drukas ID |  |
| common.minutesShort | min | min |  |

### 4.8. Countries (`country.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| country.EE | Estonia | Igaunija |  |
| country.LV | Latvia | Latvija |  |
| country.LT | Lithuania | Lietuva |  |
| country.FI | Finland | Somija |  |
| country.other | Other | Cita |  |

### 4.9. Account confirmation and invitations (`authConfirm.*`, 22)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| authConfirm.linkProblemTitle | This link does not work | Šī saite nedarbojas | Эта ссылка не работает |
| authConfirm.badLink | The link is not complete. Open it again from the e-mail, or copy the whole address. | Saite nav pilnīga. Atveriet to vēlreiz no e-pasta vai nokopējiet visu adresi. | Ссылка неполная. Откройте её снова из письма или скопируйте адрес целиком. |
| authConfirm.deadLink | This link has been used already or has expired. Ask for a new one: your clinic's owner can send the invite again, and "Forgot password?" on the sign-in page sends a new password link. | Šī saite jau ir izmantota vai tai beidzies derīgums. Palūdziet jaunu: jūsu klīnikas īpašnieks var nosūtīt uzaicinājumu vēlreiz, un „Aizmirsāt paroli?“ pieteikšanās lapā nosūta jaunu paroles saiti. | Эта ссылка уже использована, или срок её действия истёк. Запросите новую: владелец вашей клиники может отправить приглашение снова, а «Забыли пароль?» на странице входа отправит новую ссылку для пароля. |
| authConfirm.inviteTitle | Welcome to Wivo | Laipni lūdzam Wivo | Добро пожаловать в Wivo |
| authConfirm.recoveryTitle | Set a new password | Iestatiet jaunu paroli | Задайте новый пароль |
| authConfirm.emailTitle | Confirm your e-mail address | Apstipriniet savu e-pasta adresi | Подтвердите адрес эл. почты |
| authConfirm.inviteIntro | Set your password, then add the sign-in code app on your phone. It takes about two minutes. | Iestatiet paroli, tad tālrunī pievienojiet pieteikšanās kodu lietotni. Tas aizņem apmēram divas minūtes. | Задайте пароль, затем добавьте на телефон приложение для кодов входа. Это займёт около двух минут. |
| authConfirm.recoveryIntro | First the code from your authenticator app, then your new password. | Vispirms kods no jūsu autentifikatora lietotnes, tad jūsu jaunā parole. | Сначала код из приложения-аутентификатора, затем новый пароль. |
| authConfirm.emailIntro | Confirm, and from now on you sign in to Wivo with this address. | Apstipriniet, un turpmāk jūs piesakāties Wivo ar šo adresi. | Подтвердите, и с этого момента вы будете входить в Wivo с этим адресом. |
| authConfirm.continue | Continue | Turpināt | Продолжить |
| authConfirm.passwordTitle | Your password | Jūsu parole | Ваш пароль |
| authConfirm.newPassword | New password | Jaunā parole | Новый пароль |
| authConfirm.repeatPassword | The same password again | Tā pati parole vēlreiz | Тот же пароль ещё раз |
| authConfirm.passwordTooShort | At least {n} characters. | Vismaz {n} rakstzīmes. | Не менее {n} символов. |
| authConfirm.passwordsDiffer | The two passwords are different. | Abas paroles atšķiras. | Пароли не совпадают. |
| authConfirm.savePassword | Save password | Saglabāt paroli | Сохранить пароль |
| authConfirm.doneTitle | Done | Gatavs | Готово |
| authConfirm.doneInvite | You are all set. Sign in to Wivo on your computer or phone with your e-mail address, your password and the code from the app. | Viss ir gatavs. Piesakieties Wivo datorā vai tālrunī ar savu e-pasta adresi, paroli un kodu no lietotnes. | Всё готово. Входите в Wivo на компьютере или телефоне с вашим адресом эл. почты, паролем и кодом из приложения. |
| authConfirm.doneRecovery | Your password is changed, and your other devices were signed out. | Jūsu parole ir nomainīta, un citās ierīcēs jūs tikāt izrakstīts. | Пароль изменён, и на других ваших устройствах выполнен выход. |
| authConfirm.doneEmail | From now on you sign in with {email}. | Turpmāk jūs piesakāties ar {email}. | С этого момента вы входите с {email}. |
| authConfirm.doneEmailNoAddress | Your new address is confirmed. From now on you sign in with it. | Jūsu jaunā adrese ir apstiprināta. Turpmāk jūs piesakāties ar to. | Ваш новый адрес подтверждён. С этого момента вы входите с ним. |
| authConfirm.openWivo | Open Wivo | Atvērt Wivo | Открыть Wivo |

### 4.10. Activity (`activity.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| activity.new | {n} new: {what} | Jauni ({n}): {what} |  |
| activity.by | by {who} | no: {who} |  |
| activity.file | file | fails |  |
| activity.note | note | piezīme |  |
| activity.message | message | ziņa |  |
| activity.stage | stage | posms |  |

### 4.11. Add Job (the wizard) (`wizard.*`, 287)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| wizard.couldnTCreateTheJob | Couldn't create the job. {e} | Neizdevās izveidot darbu. {e} |  |
| wizard.youHaveUnsavedChanges | You have unsaved changes | Jums ir nesaglabātas izmaiņas |  |
| wizard.ifYouCloseTheWindowNow | If you close the window now, the fields you have filled in will be lost. You can keep them as a draft and continue later. | Ja tagad aizvērsiet logu, aizpildītie lauki pazudīs. Varat tos saglabāt kā melnrakstu un turpināt vēlāk. |  |
| wizard.keepEditing | Keep editing | Turpināt aizpildīt |  |
| wizard.saveDraftAndClose | Save draft and close | Saglabāt melnrakstu un aizvērt |  |
| wizard.deleteAndClose | Delete and close | Dzēst un aizvērt |  |
| wizard.stepControls | Step {step} controls | {step}. soļa vadība |  |
| wizard.draftSavedOnThisComputer | Draft saved on this computer. | Melnraksts saglabāts šajā datorā. |  |
| wizard.couldnTSaveTheDraftThe | Couldn't save the draft — the browser's storage is full or blocked. | Neizdevās saglabāt melnrakstu — pārlūka krātuve ir pilna vai bloķēta. |  |
| wizard.back | Back | Atpakaļ |  |
| wizard.saveDraft | Save draft | Saglabāt melnrakstu |  |
| wizard.createJob | Create job | Izveidot darbu |  |
| wizard.continue | Continue | Turpināt |  |
| wizard.jobCreationSteps | Job creation steps | Darba izveides soļi |  |
| wizard.step | Step | Solis |  |
| wizard.addNewJob | Add new job | Jauns darbs |  |
| wizard.close | Close | Aizvērt |  |
| wizard.weRestoredYourUnfinishedDraft | We restored your unfinished draft | Mēs atjaunojām jūsu nepabeigto melnrakstu |  |
| wizard.saved |  (saved {draftSavedAt}) |  (saglabāts {draftSavedAt}) |  |
| wizard.theseWorkTypesAreNoLonger | These work types are no longer available and were removed: | Šie darba veidi vairs nav pieejami un tika noņemti: |  |
| wizard.chooseNewTypesInStep1 | Choose new types in step 1. | Izvēlieties jaunus veidus 1. solī. |  |
| wizard.weSetTheDueDateTo | We set the due date to the date you picked in the calendar | Termiņu iestatījām uz datumu, ko izvēlējāties kalendārā |  |
| wizard.deleteTheDraftAndStartOver | Delete the draft and start over? | Dzēst melnrakstu un sākt no jauna? |  |
| wizard.yesDelete | Yes, delete | Jā, dzēst |  |
| wizard.no | No | Nē |  |
| wizard.startOver | Start over | Sākt no jauna |  |
| wizard.continueWithDraft | Continue with draft | Turpināt melnrakstu |  |
| wizard.jobCreated | Job created | Darbs izveidots |  |
| wizard.theJobNumberIsBelowOpen | The job number is below — open the job when you are ready. | Darba numurs ir zemāk — atveriet darbu, kad esat gatavi. |  |
| wizard.copyJobID | Copy job ID | Kopēt darba ID |  |
| wizard.jobIDCopied | Job ID copied. | Darba ID nokopēts. |  |
| wizard.openJob | Open job | Atvērt darbu |  |
| wizard.tooth | / tooth | / zobs |  |
| wizard.job | / job | / darbs |  |
| wizard.noWorkTypesMatchYourSearch | No work types match your search. Try another word. | Meklējumam neatbilst neviens darba veids. Mēģiniet citu vārdu. |  |
| wizard.workTypes | Work types | Darba veidi |  |
| wizard.showMore | Show more | Rādīt vairāk |  |
| wizard.showLess | Show less | Rādīt mazāk |  |
| wizard.tooth2 | {small} € / tooth | {small} € / zobs |  |
| wizard.tooth3 | {small}–{large} € / tooth | {small}–{large} € / zobs |  |
| wizard.searchMaterials | Search materials… | Meklēt materiālus… |  |
| wizard.searchMaterials2 | Search materials | Meklēt materiālus |  |
| wizard.matchMatches | `({ visible }: Params) => `${visible.length} ${visible.length === 1 ? 'match' : 'matches'}`` | `({ visible }: Params) => `${count(visible.length, 'atbilstība', 'atbilstības')}`` | `({ visible }: Params) => `${visible.length} ${ruPlural(visible.length, 'совпадение', 'совпадения', 'совпадений')}`` |
| wizard.noMaterialsFoundAddYourOwn | No materials found. Add your own material below. | Materiāli nav atrasti. Pievienojiet savu materiālu zemāk. |  |
| wizard.shade | {base} shade | {base} tonis |  |
| wizard.shade2 | shade | tonis |  |
| wizard.leavingItUnselectedOrdersTheMaterial | Leaving it unselected orders the material without a shade | Ja neizvēlaties, materiāls tiek pasūtīts bez toņa |  |
| wizard.addYourOwnMaterial | Add your own material | Pievienot savu materiālu |  |
| wizard.ifTheMaterialIsnTIn | If the material isn't in the list, type it here and press Add. | Ja materiāla nav sarakstā, ierakstiet to šeit un nospiediet „Pievienot“. |  |
| wizard.eGZirconia1200MPa | e.g. Zirconia 1200 MPa | piem., cirkonijs 1200 MPa |  |
| wizard.add | Add | Pievienot |  |
| wizard.stumpShades | Stump shades | Celma toņi |  |
| wizard.selectedStumpShade | Selected stump shade | Izvēlētais celma tonis |  |
| wizard.notKnown | Not known | Nav zināms |  |
| wizard.clear | Clear | Notīrīt |  |
| wizard.orDescribeItInWordsIf | Or describe it in words if there's no match on the scale | Vai aprakstiet vārdiem, ja skalā nav atbilstoša |  |
| wizard.eGTitaniumAbutmentMetalPost | e.g. titanium abutment, metal post | piem., titāna abatments, metāla tapa |  |
| wizard.reddishBrownShades | Reddish-brown shades | Sarkanbrūni toņi |  |
| wizard.yellowishShades | Reddish-yellowish shades | Sarkanīgi dzeltenīgi toņi |  |
| wizard.greyishShades | Greyish shades | Pelēcīgi toņi |  |
| wizard.reddishGreyShades | Reddish-grey shades | Sarkanīgi pelēki toņi |  |
| wizard.vITAShadeGroups | VITA shade groups | VITA toņu grupas |  |
| wizard.group | Group | Grupa |  |
| wizard.containsTheSelectedShade |  — contains the selected shade |  — ietver izvēlēto toni |  |
| wizard.groupShades | Group {group} shades | {group} grupas toņi |  |
| wizard.selectedShade | Selected shade | Izvēlētais tonis |  |
| wizard.noShadeSelected | No shade selected | Tonis nav izvēlēts |  |
| wizard.otherShade | Other shade | Cits tonis |  |
| wizard.ifTheShadeIsnTOn | If the shade isn't on the VITA scale — for example Bleach 1 — type it here. | Ja toņa nav VITA skalā — piemēram, Bleach 1 —, ierakstiet to šeit. |  |
| wizard.eGBleach1 | e.g. Bleach 1 | piem., Bleach 1 |  |
| wizard.archived | {name} (archived) | {name} (arhivēts) |  |
| wizard.loadingClients | Loading clients… | Ielādē klientus… |  |
| wizard.noClientSelected | No client selected | Klients nav izvēlēts |  |
| wizard.designerSTeeth | Designer's teeth | Dizainera zobi |  |
| wizard.byDefaultTheDesignerDesignedAll | By default the designer designed all the teeth. Untick the teeth the technician designed — the design fee is counted only for the ticked ones. | Pēc noklusējuma visus zobus modelējis dizainers. Noņemiet atzīmi no zobiem, ko modelējis tehniķis — dizaina maksu rēķina tikai par atzīmētajiem. |  |
| wizard.designer | {tooth} — designer | {tooth} — dizainers |  |
| wizard.designedByTheTechnician | {tooth} — designed by the technician | {tooth} — modelējis tehniķis |  |
| wizard.machine | Machine | Iekārta |  |
| wizard.whichPrinterOrMillingMachineThe | Which printer or milling machine the job is made on. | Kurā printerī vai frēzēšanas iekārtā darbs tiek izgatavots. |  |
| wizard.notSet | Not set | Nav iestatīts |  |
| wizard.eachWorkItemCanRunOn | Each work item can run on a different printer. Choose a work item, then its machine. | Katru darba pozīciju var izgatavot citā printerī. Izvēlieties darba pozīciju, pēc tam tās iekārtu. |  |
| wizard.workItems | Work items | Darba pozīcijas |  |
| wizard.noMachine | no machine | bez iekārtas |  |
| wizard.machine2 | {active} — machine | {active} — iekārta |  |
| wizard.aWorkItemWithNoMachine | A work item with no machine goes under the job's first machine. | Darba pozīcija bez iekārtas tiek ieskaitīta darba pirmajā iekārtā. |  |
| wizard.machineSpecificMaterialCostIsWorked | Machine-specific material cost is worked out from each work item's machine — a work item with no machine uses the first machine's rate. | Iekārtai specifiskās materiāla izmaksas aprēķina pēc katras darba pozīcijas iekārtas — pozīcija bez iekārtas izmanto pirmās iekārtas likmi. |  |
| wizard.jobPriority | Job priority | Darba prioritāte |  |
| wizard.standard | Standard | Standarta |  |
| wizard.normalQueueAndPrice | Normal queue and price | Parastā rinda un cena |  |
| wizard.rushJob | Rush job | Steidzams darbs |  |
| wizard.price | Price × {kordaja} | Cena × {kordaja} |  |
| wizard.model | Model | Modelis |  |
| wizard.modelOnly | Model only · {mudeliHind} € | Tikai modelis · {mudeliHind} € |  |
| wizard.modelOnly2 | Model only | Tikai modelis |  |
| wizard.aRushJobMultipliesTheProduction | A rush job multiplies the production price by {kordaja} | Steidzams darbs reizina izgatavošanas cenu ar {kordaja} |  |
| wizard.youLlSeeTheFinalPrice | You'll see the final price in the “{short}” step before the job is created. | Gala cenu redzēsiet solī „{short}“ pirms darba izveides. |  |
| wizard.unassigned | Unassigned | Nav piešķirts |  |
| wizard.unnamed | Unnamed | Bez nosaukuma |  |
| wizard.price2 | Price | Cena |  |
| wizard.thePriceWasnTCalculatedAutomatically | The price wasn't calculated automatically | Cena netika aprēķināta automātiski |  |
| wizard.youCanStillCreateTheJob | You can still create the job. Add the price on the job page, or set it under Settings → Prices. | Darbu tomēr var izveidot. Pievienojiet cenu darba lapā vai iestatiet to sadaļā Iestatījumi → Cenas. |  |
| wizard.automaticCalculation | Automatic calculation | Automātisks aprēķins |  |
| wizard.labPrice | Lab price | Laboratorijas cena |  |
| wizard.thePriceWasSetByHand | The price was set by hand — automatic calculation is not used. | Cena iestatīta manuāli — automātiskais aprēķins netiek izmantots. |  |
| wizard.designFee | Design fee | Dizaina maksa |  |
| wizard.total | Total | Kopā |  |
| wizard.priceToBeAddedLater | Price to be added later | Cena tiks pievienota vēlāk |  |
| wizard.noAutomaticPriceWasCalculatedYou | No automatic price was calculated. You can type one here yourself. | Automātiskā cena netika aprēķināta. Varat to ierakstīt šeit paši. |  |
| wizard.theAutomaticPriceIsOnlyType | The automatic price is {auto}. Only type here if a different price was agreed. | Automātiskā cena ir {auto}. Rakstiet šeit tikai tad, ja tika norunāta cita cena. |  |
| wizard.autoCalculate | Auto-calculate | Aprēķināt automātiski |  |
| wizard.aSeparateChargeForTheDesign | A separate charge for the design. Leave empty if there isn't one. | Atsevišķa maksa par dizainu. Atstājiet tukšu, ja tādas nav. |  |
| wizard.useDiscountPrice | Use discount price | Izmantot cenu ar atlaidi |  |
| wizard.someOfTheSelectedWorkTypes | Some of the selected work types have a second, lower price in Settings. Tick this if that was agreed for this job. | Dažiem izvēlētajiem darba veidiem iestatījumos ir otra, zemāka cena. Atzīmējiet šo, ja tā tika norunāta šim darbam. |  |
| wizard.youCanMarkItAsPaid | You can mark it as paid later on the job page. | Apmaksu varat atzīmēt vēlāk darba lapā. |  |
| wizard.edit | Edit — {title} | Labot — {title} |  |
| wizard.edit2 | Edit | Labot |  |
| wizard.nextChooseAdjacentTeeth | Next: choose adjacent teeth | Tālāk: izvēlieties blakus esošus zobus |  |
| wizard.notABridgeChangeType | Not a bridge? Change type | Nav tilts? Mainiet veidu |  |
| wizard.nextChooseTeeth | Next: choose teeth | Tālāk: izvēlieties zobus |  |
| wizard.nextChooseTheJaw | Next: choose the jaw | Tālāk: izvēlieties žokli |  |
| wizard.noTeethToChoose | No teeth to choose | Zobi nav jāizvēlas |  |
| wizard.youCanChooseSeveralTypesFor | You can choose several types — for example a crown and a bridge on the same job. You'll choose the teeth for each type separately in the next step. | Varat izvēlēties vairākus veidus — piemēram, kroni un tiltu vienā darbā. Zobus katram veidam izvēlēsieties atsevišķi nākamajā solī. |  |
| wizard.searchWorkTypes | Search work types… | Meklēt darba veidus… |  |
| wizard.searchWorkTypes2 | Search work types | Meklēt darba veidus |  |
| wizard.n1Match | 1 match | 1 atbilstība |  |
| wizard.matches | {matchCount} matches | Atbilstības: {matchCount} |  |
| wizard.selectedWorkTypes | Selected work types | Izvēlētie darba veidi |  |
| wizard.selected | Selected | Izvēlēts |  |
| wizard.workType | work type | darba veids |  |
| wizard.workTypes2 | work types | darba veidi |  |
| wizard.removeWorkType | Remove work type {nimi} | Noņemt darba veidu {nimi} |  |
| wizard.glossy | Glossy | Spīdīga |  |
| wizard.semiMatte | Semi-matte | Pusmatēta |  |
| wizard.matte | Matte | Matēta |  |
| wizard.smooth | Smooth | Gluda |  |
| wizard.natural | Natural | Dabiska |  |
| wizard.pronounced | Pronounced | Izteikta |  |
| wizard.material | Material | Materiāls |  |
| wizard.eachWorkItemCanBeIn | Each work item can be in a different material. Choose a work item above, then its material. | Katra darba pozīcija var būt no cita materiāla. Izvēlieties darba pozīciju augšā, pēc tam tās materiālu. |  |
| wizard.chooseTheMaterialTheJobIs | Choose the material the job is made from. | Izvēlieties materiālu, no kura darbs tiek izgatavots. |  |
| wizard.noMaterial | no material | bez materiāla |  |
| wizard.secondMaterial | Second material | Otrais materiāls |  |
| wizard.secondMaterialHelp | A denture is printed as a base and teeth in two materials. Choose the second one here, or leave it empty. | Protēzi drukā kā bāzi un zobus no diviem materiāliem. Izvēlieties otro šeit vai atstājiet tukšu. |  |
| wizard.workItemsWithNoMaterialAre | Work items with no material are priced at the first selected material. | Darba pozīcijām bez materiāla cenu rēķina pēc pirmā izvēlētā materiāla. |  |
| wizard.shade3 | Shade | Tonis |  |
| wizard.oneShadeAppliesToEveryTooth | One shade applies to every tooth on this job. You can change a single tooth's shade later on the job page. | Viens tonis attiecas uz visiem šī darba zobiem. Atsevišķa zoba toni varat mainīt vēlāk darba lapā. |  |
| wizard.stumpShade | Stump shade | Celma tonis |  |
| wizard.theShadeOfThePreparedStump | The shade of the prepared stump itself (VITA ND). Under translucent ceramics it shows through the crown. If it isn't known, leave it unselected. | Paša sagatavotā celma tonis (VITA ND). Zem caurspīdīgas keramikas tas redzams caur kroni. Ja tas nav zināms, atstājiet neizvēlētu. |  |
| wizard.theSelectedWorkTypesDonT | The selected work types don't need a shade. | Izvēlētajiem darba veidiem tonis nav vajadzīgs. |  |
| wizard.glaze | Glaze | Glazūra |  |
| wizard.ifNoGlazeIsNeededLeave | If no glaze is needed, leave it unselected. | Ja glazūra nav vajadzīga, atstājiet neizvēlētu. |  |
| wizard.texture | Texture | Tekstūra |  |
| wizard.surfaceTextureOptional | Surface texture. Optional. | Virsmas tekstūra. Nav obligāta. |  |
| wizard.whoItIsFor | Who it is for | Kam tas paredzēts |  |
| wizard.typeThePatientSNameIf | Type the patient's name. If they already exist, pick them from the list — the job is then linked to their record and the history stays in one place. | Ierakstiet pacienta vārdu. Ja pacients jau ir sistēmā, izvēlieties to no saraksta — tad darbs tiek piesaistīts viņa kartei un vēsture glabājas vienuviet. |  |
| wizard.client | Client | Klients |  |
| wizard.theClinicOrDentistWhoOrdered | The clinic or dentist who ordered the job. You can also add this later. | Klīnika vai zobārsts, kas pasūtīja darbu. To varat pievienot arī vēlāk. |  |
| wizard.clientReference | Client reference | Klienta atsauce |  |
| wizard.theClientSOwnOrderNumber | The client's own order number. The tracking link shows only this reference — the patient's name is not shown there. | Klienta paša pasūtījuma numurs. Izsekošanas saite rāda tikai šo atsauci — pacienta vārds tur netiek rādīts. |  |
| wizard.eG2024118 | e.g. 2024-118 | piem., 2024-118 |  |
| wizard.descriptionAndNotes | Description and notes | Apraksts un piezīmes |  |
| wizard.description | Description | Apraksts |  |
| wizard.whatExactlyIsBeingMade | What exactly is being made | Kas tieši tiek izgatavots |  |
| wizard.writeItAsYouWouldExplain | Write it as you would explain it to a colleague. For example, special conditions or agreements with the dentist. | Rakstiet tā, kā paskaidrotu kolēģim. Piemēram, īpaši nosacījumi vai norunas ar zobārstu. |  |
| wizard.notes | Notes | Piezīmes |  |
| wizard.extraInformationForTheLab | Extra information for the lab | Papildu informācija laboratorijai |  |
| wizard.extraInformationForTheLabIt | Extra information for the lab. It's added to the job description and will be visible on the job page. | Papildu informācija laboratorijai. Tā tiek pievienota darba aprakstam un būs redzama darba lapā. |  |
| wizard.technician | Technician | Zobu tehniķis |  |
| wizard.whoMakesTheJobCanBe | Who makes the job. Can be left unassigned. | Kas izgatavo darbu. Var atstāt nepiešķirtu. |  |
| wizard.designer2 | Designer | Dizainers |  |
| wizard.whoDesignsTheJobCanBe | Who designs the job. Can be the same person, or left unassigned. | Kas modelē darbu. Var būt tā pati persona vai palikt nepiešķirts. |  |
| wizard.dateReceived | Date received | Saņemšanas datums |  |
| wizard.theDateTheJobArrivedAt | The date the job arrived at the lab. | Datums, kad darbs nonāca laboratorijā. |  |
| wizard.dueDate | Due date | Termiņš |  |
| wizard.whenTheJobHasToBe | When the job has to be done. | Kad darbam jābūt gatavam. |  |
| wizard.time | Time | Laiks |  |
| wizard.ifAnExactTimeWasAgreed | If an exact time was agreed. Otherwise leave it empty. | Ja tika norunāts precīzs laiks. Citādi atstājiet tukšu. |  |
| wizard.printID | Print ID | Drukas ID |  |
| wizard.theSprintRayJobNumberIfIt | The SprintRay job number, if it is already known. | SprintRay darba numurs, ja tas jau ir zināms. |  |
| wizard.eGSR10432 | e.g. SR-10432 | piem., SR-10432 |  |
| wizard.designID | Design ID | Dizaina ID |  |
| wizard.aReferenceToTheDesignFile | A reference to the design file or the design software number. | Atsauce uz dizaina failu vai dizaina programmas numurs. |  |
| wizard.eGD2291 | e.g. D-2291 | piem., D-2291 |  |
| wizard.priority | Priority | Prioritāte |  |
| wizard.chooseWhetherThisIsAStandard | Choose whether this is a standard job, a rush job or a model. | Izvēlieties, vai tas ir standarta darbs, steidzams darbs vai modelis. |  |
| wizard.modelID | Model ID | Modeļa ID |  |
| wizard.theModelJobNumberIfIt | The model job number, if it is already known. | Modeļa darba numurs, ja tas jau ir zināms. |  |
| wizard.eGM3310 | e.g. M-3310 | piem., M-3310 |  |
| wizard.rushJobPrice | Rush job (price ×{kordaja}) | Steidzams darbs (cena ×{kordaja}) |  |
| wizard.toothOnAnImplant | Tooth {tooth} — on an implant | Zobs {tooth} — uz implanta |  |
| wizard.noPriceSetForThisWork | {hit}: no price set for this work type (Settings → Prices). | {hit}: šim darba veidam nav iestatīta cena (Iestatījumi → Cenas). |  |
| wizard.unknownClient | Unknown client | Nezināms klients |  |
| wizard.at |  at {time} |  plkst. {time} |  |
| wizard.theJobIsNotReadyTo | The job is not ready to be created yet | Darbu vēl nevar izveidot |  |
| wizard.workType2 | Work type | Darba veids |  |
| wizard.selectedWork | Selected work | Izvēlētais darbs |  |
| wizard.teeth | Teeth | Zobi |  |
| wizard.thisJobDoesnTNeedAny | This job doesn't need any teeth chosen. | Šim darbam zobi nav jāizvēlas. |  |
| wizard.jaw | Jaw | Žoklis |  |
| wizard.toothTeeth | `({ toothCount }: Params) => `${toothCount} ${toothCount === 1 ? 'tooth' : 'teeth'}`` | `({ toothCount }: Params) => `${count(toothCount, 'zobs', 'zobi')}`` | `({ toothCount }: Params) => `${toothCount} ${ruPlural(toothCount, 'зуб', 'зуба', 'зубов')}`` |
| wizard.bridge |  · bridge |  · tilts |  |
| wizard.noTeethChosen | No teeth chosen | Zobi nav izvēlēti |  |
| wizard.screwAbutment | Screw / abutment — {too} | Skrūve / abatments — {too} |  |
| wizard.sameAsFirst | {fallback} (same as first) | {fallback} (kā pirmajai) |  |
| wizard.shade4 | Shade | Tonis |  |
| wizard.production | Production | Izgatavošana |  |
| wizard.machine3 | Machine — {key} | Iekārta — {key} |  |
| wizard.jobReceived | Job received | Darbs saņemts |  |
| wizard.noDueDateSetTheJob | No due date set. The job will be created without one, and you can add it later. | Termiņš nav iestatīts. Darbs tiks izveidots bez tā, un to varēsiet pievienot vēlāk. |  |
| wizard.patient | Patient | Pacients |  |
| wizard.name | Name | Vārds |  |
| wizard.patientRecord | Patient record | Pacienta karte |  |
| wizard.linkedToAnExistingPatient | Linked to an existing patient | Piesaistīts esošam pacientam |  |
| wizard.notLinked | Not linked | Nav piesaistīts |  |
| wizard.theSelectedWorkDoesnTNeed | The selected work doesn't need any teeth marked. You can go straight on. | Izvēlētajam darbam zobi nav jāatzīmē. Varat uzreiz turpināt. |  |
| wizard.coversTheWholeJawSoYou | “{archTypes}” covers the whole jaw, so you don't need to mark individual teeth. | „{archTypes}“ aptver visu žokli, tāpēc atsevišķi zobi nav jāatzīmē. |  |
| wizard.theSelectedWorkCoversTheWhole | The selected work covers the whole jaw, so you don't need to mark individual teeth. | Izvēlētais darbs aptver visu žokli, tāpēc atsevišķi zobi nav jāatzīmē. |  |
| wizard.chooseWhichJawThisJobIs | Choose which jaw this job is for. | Izvēlieties, kuram žoklim šis darbs paredzēts. |  |
| wizard.teethInThisJaw | Teeth in this jaw | Šī žokļa zobi |  |
| wizard.allTeethAreIncludedByDefault | All teeth are included by default. Click any tooth this job does | Pēc noklusējuma iekļauti visi zobi. Noklikšķiniet uz katra zoba, kas |  |
| wizard.not | not | nav |  |
| wizard.coverForExampleTheLastMolar | cover — for example the last molar. | šī darba daļa — piemēram, pēdējais molārs. |  |
| wizard.whichWorkType | Which work type? | Kurš darba veids? |  |
| wizard.aToothCanBelongToOnly | A tooth can belong to only one work item at a time. | Zobs vienlaikus var piederēt tikai vienai darba pozīcijai. |  |
| wizard.teeth1828 | Teeth 18–28 | Zobi 18–28 |  |
| wizard.teeth4838 | Teeth 48–38 | Zobi 48–38 |  |
| wizard.all32Teeth | All 32 teeth | Visi 32 zobi |  |
| wizard.chooseTheJawUpperLowerOr | Choose the jaw: upper, lower or both. | Izvēlieties žokli: augšžokli, apakšžokli vai abus. |  |
| wizard.allTheseTeethAlreadyBelongTo | {what}: all these teeth already belong to other work items. | {what}: visi šie zobi jau pieder citām darba pozīcijām. |  |
| wizard.addedSkippedBecauseToAnotherWork | `({ what, teethCountLabel, added, skipped }: Params) => `${what}: added ${teethCountLabel(added.length)}, skipped ${teethCountLabel(skipped.length)} because ${skipped.length === 1 ? 'it belongs' : 'they belong'} to another work item.`` | `({ what, teethCountLabel, added, skipped }: Params) => `${what}: pievienoti — ${teethCountLabel(added.length)}, izlaisti — ${teethCountLabel(skipped.length)}, jo ${one(skipped.length) ? 'tas pieder' : 'tie pieder'} citai darba pozīcijai.`` | `({ what, teethCountLabel, added, skipped }: Params) => `${what}: добавлено ${teethCountLabel(added.length)}, пропущено ${teethCountLabel(skipped.length)}, потому что ${ruPlural(skipped.length, 'он относится', 'они относятся', 'они относятся')} к другой позиции работы.`` |
| wizard.added | {what}: added {addedCount}. | {what}: pievienoti — {addedCount}. |  |
| wizard.firstChooseWhichWorkTypeYou | First choose which work type you are marking teeth for. | Vispirms izvēlieties, kuram darba veidam atzīmējat zobus. |  |
| wizard.mirror | Mirror | Spoguļot |  |
| wizard.selectedToothTeeth | `({ total }: Params) => `${total} ${total === 1 ? 'tooth' : 'teeth'} selected`` | `({ total }: Params) => `${total} ${one(total) ? 'zobs izvēlēts' : 'zobi izvēlēti'}`` | `({ total }: Params) => `${total} ${ruPlural(total, 'зуб выбран', 'зуба выбрано', 'зубов выбрано')}`` |
| wizard.upper | Upper | Augšējais |  |
| wizard.lower | Lower | Apakšējais |  |
| wizard.markingTeethFor | Marking teeth for “{activeType}” | Atzīmē zobus darbam „{activeType}“ |  |
| wizard.clear2 | Clear {total}? | Notīrīt {total}? |  |
| wizard.cleared | Cleared. | Notīrīts. |  |
| wizard.yes | Yes | Jā |  |
| wizard.toothAlreadyBelongsToWholeJaw | Tooth {fdi} already belongs to “{arch}” (whole jaw). Change the jaw selection or remove that work type. | Zobs {fdi} jau pieder darbam „{arch}“ (viss žoklis). Mainiet žokļa izvēli vai noņemiet šo darba veidu. |  |
| wizard.toothAlreadyBelongsTo | Tooth {fdi} already belongs to “{value}”. | Zobs {fdi} jau pieder darbam „{value}“. |  |
| wizard.wholeJaw |  · whole jaw |  · viss žoklis |  |
| wizard.chooseByNumber | Choose by number | Izvēlēties pēc numura |  |
| wizard.youCanMakeTheSameChoice | You can make the same choice with these buttons — on the keyboard, move with Tab and select with Space. | To pašu izvēli varat izdarīt ar šīm pogām — uz tastatūras pārvietojieties ar Tab un izvēlieties ar atstarpes taustiņu. |  |
| wizard.selected2 | Selected. | Izvēlēts. |  |
| wizard.belongsTo | Belongs to {owner}. | Pieder: {owner}. |  |
| wizard.selected3 | Selected.  | Izvēlēts.  |  |
| wizard.required |  (required) |  (obligāts) |  |
| wizard.clearSearch | Clear search | Notīrīt meklēšanu |  |
| wizard.materialsLine | Materials | Materiāli |  |
| wizard.noteLine | Note | Piezīme |  |
| wizard.whoMakesWhat | Who makes what | Kas ko izgatavo |  |
| wizard.whoMakesWhatSub | One card per work item. Pick the machine and the people. | Katrai darba pozīcijai sava kartīte. Izvēlieties iekārtu un cilvēkus. |  |
| wizard.teethChip | Teeth {teeth} · {n} | Zobi {teeth} · {n} |  |
| wizard.sameMachineAsFirst | Same machine as the first item | Tā pati iekārta, kas pirmajai pozīcijai |  |
| wizard.datesTitle | Dates | Datumi |  |
| wizard.printAndDesignNumbers | Print and design numbers | Drukas un dizaina numuri |  |
| wizard.show | Show | Rādīt |  |
| wizard.hide | Hide | Paslēpt |  |
| wizard.patientBox | Patient | Pacients |  |
| wizard.patientBoxSub | The person the work is for | Cilvēks, kuram darbs paredzēts |  |
| wizard.patientBoxInfo | The patient's name stays inside your clinic: it is never shown on the client's tracking link or to a partner. | Pacienta vārds paliek jūsu klīnikā: tas nekad netiek rādīts klienta izsekošanas saitē vai partnerim. |  |
| wizard.orderedByBox | Ordered by | Pasūtītājs |  |
| wizard.orderedByBoxSub | Who asked for the work · optional | Kas pasūtīja darbu · nav obligāti |  |
| wizard.notesForTheJob | Notes for the job | Piezīmes darbam |  |
| wizard.optional | optional | nav obligāti |  |
| wizard.notesShownOnJob | Added to the job description, visible on the job page. | Tiek pievienotas darba aprakstam, redzamas darba lapā. |  |
| wizard.implantsHelp | Click + over a tooth to mark it as an implant. Work built on implants marks the teeth by itself; on a bridge, take the mark off the pontics. | Noklikšķiniet uz + virs zoba, lai atzīmētu to kā implantu. Darbiem uz implantiem zobi tiek atzīmēti automātiski; tiltam noņemiet atzīmi no starpposmiem. |  |
| wizard.orderOwn | Our clinic | Mūsu klīnika |  |
| wizard.orderClinic | Another clinic | Cita klīnika |  |
| wizard.orderPerson | Dentist / technician | Zobārsts / zobu tehniķis |  |
| wizard.orderSourceLabel | Who ordered it | Kas pasūtīja |  |
| wizard.orderDoctor | Doctor | Ārsts |  |
| wizard.orderDoctorNone | Not chosen | Nav izvēlēts |  |
| wizard.orderClinicField | Clinic | Klīnika |  |
| wizard.orderPersonField | Dentist or technician | Zobārsts vai zobu tehniķis |  |
| wizard.orderHint | For another clinic or a dentist, pick who it is and add their own order number if they have one. | Citai klīnikai vai zobārstam izvēlieties, kas tas ir, un pievienojiet viņu pašu pasūtījuma numuru, ja tāds ir. |  |
| wizard.noPersonCustomers | No dentists or technicians yet. Add them under Clients and mark them as a dentist or technician. | Vēl nav zobārstu vai zobu tehniķu. Pievienojiet viņus sadaļā Klienti un atzīmējiet kā zobārstu vai zobu tehniķi. |  |
| wizard.ourClinicWithDoctor | Our clinic · {doctor} | Mūsu klīnika · {doctor} |  |
| wizard.options | Options | Opcijas |  |
| wizard.optionNone | None | Nav |  |
| wizard.optionPickMany | pick any | var izvēlēties vairākas |  |
| wizard.optionExtraJob | +{amount} € | +{amount} € |  |
| wizard.optionExtraTooth | +{amount} € / tooth | +{amount} € / zobs |  |
| wizard.bleachedShades | Bleached shades (0M1–0M3): near-neutral white, for whitened teeth. A group of their own, never part of B. | Balinātie toņi (0M1–0M3): gandrīz neitrāli balti, balinātiem zobiem. Atsevišķa grupa, nekad nav B daļa. |  |
| wizard.bleachedGroup | Bleached 0M | Balinātie 0M |  |

### 4.12. Add Job drafts (`drafts.*`, 10)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| drafts.title | Unfinished jobs on this computer | Nepabeigtie darbi šajā datorā |  |
| drafts.sub | Continue one, or start a new job. Each case keeps its own draft. | Turpiniet kādu vai sāciet jaunu darbu. Katram gadījumam ir savs melnraksts. |  |
| drafts.noPatient | no patient yet | pacients vēl nav norādīts |  |
| drafts.teeth | teeth: {n} | zobi: {n} |  |
| drafts.continue | Continue: | Turpināt: |  |
| drafts.delete | Delete the draft {what} | Dzēst melnrakstu {what} |  |
| drafts.deleteConfirm | Delete the draft {what}? | Dzēst melnrakstu {what}? |  |
| drafts.startNew | Start new job | Sākt jaunu darbu |  |
| drafts.onThisComputer | Drafts are kept on this computer only. | Melnraksti tiek glabāti tikai šajā datorā. |  |
| drafts.closeAgain | Close again to close without it. | Aizveriet vēlreiz, lai aizvērtu bez tā. |  |

### 4.13. App-wide messages (`app.*`, 9)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| app.tooManyTries | Too many tries. Wait a while and try again. | Pārāk daudz mēģinājumu. Brīdi pagaidiet un mēģiniet vēlreiz. |  |
| app.permanentRecord | This is a permanent record: it can't be changed or removed. | Šis ir pastāvīgs ieraksts: to nevar mainīt vai dzēst. |  |
| app.someNotMoved | {n} of {total} jobs were not moved: {e} | {n} no {total} darbiem netika pārvietoti: {e} |  |
| app.updateRequired | Update Wivo: this version can no longer save. Restart Wivo, or reload the page. | Atjauniniet Wivo: šī versija vairs nevar saglabāt. Restartējiet Wivo vai pārlādējiet lapu. |  |
| app.notAvailableYet | This part of Wivo isn't available on your database yet. If you need it, contact Wivo support. | Šī Wivo daļa jūsu datubāzē vēl nav pieejama. Ja jums tā vajadzīga, sazinieties ar Wivo atbalstu. |  |
| app.contactSupport | If this keeps happening, contact Wivo support. | Ja tas atkārtojas, sazinieties ar Wivo atbalstu. |  |
| app.noPermission | You don't have permission for this. Ask your clinic's owner. | Jums tam nav atļaujas. Jautājiet klīnikas īpašniekam. |  |
| app.stageNotMoved | The stage was not changed: {e} | Posms netika mainīts: {e} |  |
| app.dismiss | Close | Aizvērt |  |

### 4.14. Audit log (`audit.*`, 173)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| audit.system | System | Sistēma | Система |
| audit.what | What | Kas | Что |
| audit.who | Who | Kurš | Кто |
| audit.when | When | Kad | Когда |
| audit.empty | Nothing logged yet. | Vēl nekas nav reģistrēts. | Записей пока нет. |
| audit.intro | Who opened, changed, downloaded, shared or moved what, and when — including your partners' actions on jobs you shared. A change shows the fields; patients' details and free text only as "changed". Nobody can change or delete these rows. | Kas, ko un kad atvēra, mainīja, lejupielādēja, kopīgoja vai pārvietoja — arī jūsu partneru darbības ar jūsu kopīgotajiem darbiem. Izmaiņās redzami lauki; pacientu dati un brīvais teksts tikai kā „mainīts“. Neviens nevar šīs rindas mainīt vai dzēst. | Кто что открыл, изменил, скачал, кому передал или переместил и когда — включая действия ваших партнёров с работами, которыми вы поделились. Изменение показывает поля; данные пациентов и свободный текст — только как «изменено». Никто не может изменить или удалить эти строки. |
| audit.allActions | All actions | Visas darbības | Все действия |
| audit.action | Action | Darbība | Действие |
| audit.auditLog | Audit log | Audita žurnāls | Журнал аудита |
| audit.files | `({ n }: Params) => `${n} ${n === 1 ? 'file' : 'files'}`` | `({ n }: Params) => count(Number(n), 'fails', 'faili')` | `({ n }: Params) => `${n} ${ruPlural(n, 'файл', 'файла', 'файлов')}`` |
| audit.rows | `({ n }: Params) => `${n} ${n === 1 ? 'row' : 'rows'}`` | `({ n }: Params) => count(Number(n), 'rinda', 'rindas')` | `({ n }: Params) => `${n} ${ruPlural(n, 'строка', 'строки', 'строк')}`` |
| audit.csvAuditLog | Audit log | Audita žurnāls | Журнал аудита |
| audit.csvJobs | Jobs table | Darbu tabula | Таблица работ |
| audit.csvCustomers | Clients | Klienti | Клиенты |
| audit.csvInvoices | Invoices | Rēķini | Счета |
| audit.csvPatientContacts | Patients' marketing contacts | Pacientu mārketinga kontakti | Маркетинговые контакты пациентов |
| audit.csvPayouts | Payouts | Izmaksas | Выплаты |
| audit.csvPayoutLines | Payout lines | Izmaksu rindas | Строки выплат |
| audit.csvRevisionRepricing | Remake repricing | Pārtaisījumu cenu pārrēķins | Перерасчёт цен переделок |
| audit.fSearch | Search | Meklēšana | Поиск |
| audit.fStage | Stage | Posms | Этап |
| audit.fPeriod | Period | Periods | Период |
| audit.fWorkTypes | Work types | Darba veidi | Виды работ |
| audit.fPay | Payment | Apmaksa | Оплата |
| audit.fRevisions | Remakes | Pārtaisījumi | Переделки |
| audit.fDebtors | Debtors | Parādnieki | Должники |
| audit.fArchived | Archived | Arhivētie | В архиве |
| audit.fStatus | Status | Statuss | Статус |
| audit.question | Question | Jautājums | Вопрос |
| audit.export | Exported | Eksportēts | Экспортировано |
| audit.partnership | Partnership | Partnerība | Партнёрство |
| audit.stageMove | Stage moved | Posms mainīts | Переход на этап |
| audit.unshare | Sharing ended | Kopīgošana beigta | Общий доступ прекращён |
| audit.share | Shared | Kopīgots | Общий доступ предоставлен |
| audit.upload | Uploaded | Augšupielādēts | Загружено |
| audit.download | Downloaded | Lejupielādēts | Скачано |
| audit.view | Viewed | Skatīts | Просмотрено |
| audit.mfaAdded | Authenticator added | Autentifikators pievienots | Аутентификатор добавлен |
| audit.mfaRemoved | Authenticator removed | Autentifikators noņemts | Аутентификатор удалён |
| audit.mfaReset | Two-factor reset | Divu faktoru atiestatīšana | Сброс двухфакторного входа |
| audit.accountDeleted | Account deleted | Konts dzēsts | Учётная запись удалена |
| audit.mfaRemovedDetail | {name} ({how}) | {name} ({how}) | {name} ({how}) |
| audit.byCode | confirmed with its code | apstiprināts ar tā kodu | подтверждено его кодом |
| audit.byPassword | confirmed with the password | apstiprināts ar paroli | подтверждено паролем |
| audit.mfaResetDetail | {who}: {reason} | {who}: {reason} | {who}: {reason} |
| audit.delete | Deleted | Dzēsts | Удалено |
| audit.restore | Job restored | Darbs atjaunots | Работа восстановлена |
| audit.stockOverride | Expired stock used | Izmantotas preces ar beigušos termiņu | Использован просроченный товар |
| audit.detail | Detail | Sīkāk | Подробности |
| audit.exportCsv | Export CSV | Eksportēt CSV | Экспорт CSV |
| audit.exportCapped | The CSV holds the newest {n} rows that match. Narrow the search for older ones. | CSV satur {n} jaunākās atbilstošās rindas. Lai redzētu vecākas, sašauriniet meklēšanu. | CSV содержит {n} самых новых подходящих строк. Сузьте поиск, чтобы увидеть более старые. |
| audit.everyone | Everyone | Visi | Все |
| audit.jobCode | Job code | Darba kods | Код работы |
| audit.jobCodePlaceholder | e.g. TAL-26-0042 | piem., TAL-26-0042 | напр. TAL-26-0042 |
| audit.from | From | No | С |
| audit.to | To | Līdz | По |
| audit.clearFilters | Clear | Notīrīt | Очистить |
| audit.noMatches | Nothing matches the search. | Nekas neatbilst meklēšanai. | Ничего не найдено. |
| audit.newer | Newer | Jaunāki | Новее |
| audit.older | Older | Vecāki | Старее |
| audit.pageN | Page {n} | {n}. lapa | Страница {n} |
| audit.create | Created | Izveidots | Создано |
| audit.edit | Edited | Labots | Изменено |
| audit.permission | Permissions | Atļaujas | Права |
| audit.fileDeleted | File deleted | Fails dzēsts | Файл удалён |
| audit.fileDeletedDetail | {type} v{version} | {type} v{version} | {type} v{version} |
| audit.update | Update | Atjauninājums | Обновление |
| audit.stageStart | Stage started | Posms sākts | Этап начат |
| audit.stageEdit | Job stages changed | Darba posmi mainīti | Этапы работы изменены |
| audit.stageEditPeople | {stage}: people changed | {stage}: mainīti cilvēki | {stage}: люди изменены |
| audit.stageEditSkipped | {stage}: skipped | {stage}: izlaists | {stage}: пропущен |
| audit.stageEditUnskipped | {stage}: no longer skipped | {stage}: vairs netiek izlaists | {stage}: больше не пропускается |
| audit.stageEditAdded | {stage}: added | {stage}: pievienots | {stage}: добавлен |
| audit.updateObject | Wivo {version} | Wivo {version} | Wivo {version} |
| audit.updateListObject | List of updates | Atjauninājumu saraksts | Список обновлений |
| audit.updateKeyObject | Update keys | Atjauninājumu atslēgas | Ключи обновлений |
| audit.updateByHand | approved by hand | apstiprināts manuāli | одобрено вручную |
| audit.updateAutomatic | automatically | automātiski | автоматически |
| audit.updateAtSetup | at setup | iestatīšanas laikā | при настройке |
| audit.updateFailed | Failed, nothing changed: {reason} | Neizdevās, nekas nav mainīts: {reason} | Не удалось, ничего не изменено: {reason} |
| audit.updateRefused | Refused: {reason} | Atteikts: {reason} | Отклонено: {reason} |
| audit.updateStale | The list of updates expired on {date} | Atjauninājumu saraksta derīgums beidzās {date} | Срок действия списка обновлений истёк {date} |
| audit.updateStaleNever | No list of updates could be fetched | Atjauninājumu sarakstu neizdevās iegūt | Не удалось получить список обновлений |
| audit.updateFresh | A current list of updates arrived | Saņemts aktuāls atjauninājumu saraksts | Получен актуальный список обновлений |
| audit.updateKeyAccepted | New Wivo update key accepted: {key} | Pieņemta jauna Wivo atjauninājumu atslēga: {key} | Принят новый ключ обновлений Wivo: {key} |
| audit.updateKeyRevoked | Wivo update key revoked: {key} | Wivo atjauninājumu atslēga atsaukta: {key} | Ключ обновлений Wivo отозван: {key} |
| audit.patientShort | Patient {id} | Pacients {id} | Пациент {id} |
| audit.openPatient | Open | Atvērt | Открыть |
| audit.asOnJob | as on the job | kā darbā | как в работе |
| audit.nobody | nobody | neviens | никто |
| audit.formerMember | former member | bijušais dalībnieks | бывший сотрудник |
| audit.formerMemberWho | Former member | Bijušais dalībnieks | Бывший сотрудник |
| audit.formerClient | deleted client | dzēsts klients | удалённый клиент |
| audit.yes | yes | jā | да |
| audit.no | no | nē | нет |
| audit.remake | Remake {n} | Pārtaisījums {n} | Переделка {n} |
| audit.added | Added: {item} | Pievienots: {item} | Добавлено: {item} |
| audit.removed | Removed: {item} | Noņemts: {item} | Удалено: {item} |
| audit.fieldChanged | {field} changed | {field} mainīts | {field}: изменено |
| audit.noteAdded | Note added | Piezīme pievienota | Заметка добавлена |
| audit.unreadable | edited (details could not be read) | labots (sīkākus datus neizdevās nolasīt) | изменено (подробности не удалось прочитать) |
| audit.tooth | Tooth {n} | Zobs {n} | Зуб {n} |
| audit.toothTreatment | under treatment | ārstēšanā | на лечении |
| audit.toothMissing | missing | trūkst | отсутствует |
| audit.toothHealthy | healthy | vesels | здоров |
| audit.toothUnmarked | not marked | nav atzīmēts | не отмечен |
| audit.chartChanges | `({ n, teeth }: Params) => `Tooth chart: ${n} ${n === 1 ? 'change' : 'changes'} (${teeth})`` | `({ n, teeth }: Params) => `Zobu karte: ${count(Number(n), 'izmaiņa', 'izmaiņas')} (${teeth})`` | `({ n, teeth }: Params) => `Зубная карта: ${n} ${ruPlural(n, 'изменение', 'изменения', 'изменений')} (${teeth})`` |
| audit.showChanges | Show each change | Rādīt katru izmaiņu | Показать каждое изменение |
| audit.hideChanges | Hide the changes | Paslēpt izmaiņas | Скрыть изменения |
| audit.granted | Granted: {list} | Piešķirts: {list} | Выдано: {list} |
| audit.revoked | Removed: {list} | Noņemts: {list} | Снято: {list} |
| audit.roleChange | Role {old} → {new} | Loma {old} → {new} | Роль {old} → {new} |
| audit.roleOwner | owner | īpašnieks | владелец |
| audit.roleAdmin | admin | administrators | администратор |
| audit.roleDoctor | doctor | ārsts | врач |
| audit.roleTechnician | technician | zobu tehniķis | техник |
| audit.roleAssistant | assistant | asistents | ассистент |
| audit.purge | Deleted for good | Dzēsts neatgriezeniski |  |
| audit.cancel | Cancelled | Anulēts |  |
| audit.credit | Credit note made | Izveidots kredītrēķins |  |
| audit.passwordSet | Password set | Parole iestatīta |  |
| audit.passwordSetDetail | {who}, signed out of every device | {who}, izrakstīts no visām ierīcēm |  |
| audit.stageDone | Step marked done | Solis atzīmēts kā pabeigts |  |
| audit.stepPayEdit | Step pay changed | Soļa apmaksa mainīta |  |
| audit.convertStep | Work type made a step | Darba veids pārvērsts par soli |  |
| audit.linkJobs | Old jobs linked to a patient | Veci darbi piesaistīti pacientam |  |
| audit.linkJobsDetail | {n} jobs | Darbi: {n} |  |
| audit.setup | Clinic set up | Klīnika iestatīta |  |
| audit.claim | Owner claim | Īpašnieka konta izveide |  |
| audit.setupObject | This clinic | Šī klīnika |  |
| audit.claimObject | Owner account | Īpašnieka konts |  |
| audit.setupDetail | {name} set up with no owner; its claim code works until {date} | {name} iestatīta bez īpašnieka; tās īpašnieka kods derīgs līdz {date} |  |
| audit.claimClaimed | The owner account was created | Īpašnieka konts tika izveidots |  |
| audit.claimWrong | A wrong claim code | Nepareizs īpašnieka kods |  |
| audit.claimWrongLocked | A wrong claim code; claiming locked until {time} | Nepareizs īpašnieka kods; konta izveide bloķēta līdz {time} |  |
| audit.claimLocked | Refused: locked after wrong codes | Atteikts: bloķēts pēc nepareiziem kodiem |  |
| audit.claimExpired | Refused: the claim code has expired | Atteikts: īpašnieka koda derīgums ir beidzies |  |
| audit.claimOwned | Refused: the clinic already has an owner | Atteikts: klīnikai jau ir īpašnieks |  |
| audit.claimFailed | The code was right, but the account could not be created | Kods bija pareizs, bet kontu neizdevās izveidot |  |
| audit.claimFailedEmail | The code was right, but the e-mail address already has an account | Kods bija pareizs, bet šai e-pasta adresei jau ir konts |  |
| audit.stageEditFlow | Steps edited ({n} steps) | Soļi laboti (soļu skaits: {n}) |  |
| audit.jobAccess | Access to one job | Piekļuve vienam darbam |  |
| audit.stageEditUndone | {stage}: done undone | {stage}: atzīme „Pabeigts“ atcelta |  |
| audit.planPresent | Treatment plan given to the patient | Ārstēšanas plāns izsniegts pacientam |  |
| audit.planVersion | Treatment plan: new version | Ārstēšanas plāns: jauna versija |  |
| audit.planCancel | Treatment plan cancelled | Ārstēšanas plāns atcelts |  |
| audit.planAccept | Treatment plan accepted | Ārstēšanas plāns pieņemts |  |
| audit.pdfTreatmentPlan | Treatment plan | Ārstēšanas plāns |  |
| audit.csvStepDurations | Step times | Soļu laiki |  |
| audit.payRate | Pay rate | Apmaksas likme |  |
| audit.payRateAdded | Added: {rule} | Pievienots: {rule} |  |
| audit.payRateChanged | Changed: {rule} | Mainīts: {rule} |  |
| audit.payRateRemoved | Removed: {rule} | Noņemts: {rule} |  |
| audit.payRateAllTypes | all work types | visi darba veidi |  |
| audit.payRateStep | Step | Solis |  |
| audit.clinicPayRates | Clinic's pay table | Klīnikas apmaksas tabula |  |
| audit.payBatchBulk | `({ n }: Params) => `Added ${n} ${n === 1 ? 'rule' : 'rules'} (bulk)`` | `({ n }: Params) => `${one(Number(n)) ? 'Pievienots' : 'Pievienoti'} ${count(Number(n), 'noteikums', 'noteikumi')} (vairāki uzreiz)`` |  |
| audit.payBatchCopyFrom | `({ n, from, to }: Params) => `Copied ${n} ${n === 1 ? 'rule' : 'rules'} from ${from} to ${to}`` | `({ n, from, to }: Params) => `${one(Number(n)) ? 'Nokopēts' : 'Nokopēti'} ${count(Number(n), 'noteikums', 'noteikumi')} no ${from} uz ${to}`` |  |
| audit.payBatchCopy | `({ n, to }: Params) => `Copied ${n} ${n === 1 ? 'rule' : 'rules'} to ${to}`` | `({ n, to }: Params) => `${one(Number(n)) ? 'Nokopēts' : 'Nokopēti'} ${count(Number(n), 'noteikums', 'noteikumi')} uz ${to}`` |  |
| audit.stageEditDue | Step due dates changed ({n} steps) | Soļu termiņi mainīti (soļu skaits: {n}) |  |
| audit.planSchedule | Treatment plan schedule changed | Ārstēšanas plāna grafiks mainīts |  |
| audit.pinUnlock | Unlocked with a PIN (kiosk or accept screen) | Atbloķēts ar PIN (kioska režīms vai pieņemšanas ekrāns) |  |
| audit.pinUnlockDetail | {why} · {name} · {how} | {why} · {name} · {how} |  |
| audit.pinUnlockKiosk | Kiosk mode left | Iziets no kioska režīma |  |
| audit.pinUnlockAccept | Accept screen opened after a pause | Pieņemšanas ekrāns atvērts pēc pauzes |  |
| audit.byPin | with a PIN | ar PIN |  |
| audit.discountOver | Discount above the cap | Atlaide virs robežas |  |
| audit.discountOverDetail | Option {label}: {pct} % (the cap is {max} %). Reason: {reason} | Variants {label}: {pct} % (robeža ir {max} %). Iemesls: {reason} |  |
| audit.planScreen | Second screen (QR code) | Otrais ekrāns (QR kods) |  |
| audit.planScreenStart | QR code made for a second screen (2 hours) | Izveidots QR kods otrajam ekrānam (2 stundas) |  |
| audit.planScreenOpen | Opened on a device: {device} | Atvērts ierīcē: {device} |  |
| audit.planScreenChoose | An option was chosen on the second screen | Otrajā ekrānā tika izvēlēts variants |  |
| audit.planScreenStop | Second screen ended (opened: {n}) | Otrais ekrāns beigts (atvērts: {n}) |  |

### 4.15. Audit log: field names (`auditField.*`, 71)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| auditField.workType | Work type | Darba veids | Вид работы |
| auditField.material | Material | Materiāls | Материал |
| auditField.shade | Shade | Tonis | Цвет |
| auditField.stumpShade | Stump shade | Celma tonis | Цвет культи |
| auditField.machine | Machine | Iekārta | Машина |
| auditField.teeth | Teeth | Zobi | Зубы |
| auditField.rush | Rush | Steidzams | Срочно |
| auditField.model | Model | Modelis | Модель |
| auditField.materialUnits | Material units | Materiāla vienības | Единицы материала |
| auditField.technician | Technician | Zobu tehniķis | Техник |
| auditField.designer | Designer | Dizainers | Дизайнер |
| auditField.received | Received | Saņemts | Получено |
| auditField.deadline | Deadline | Termiņš | Срок |
| auditField.finished | Finished | Pabeigts | Завершено |
| auditField.delivery | Delivery | Piegāde | Доставка |
| auditField.delivered | Delivered | Piegādāts | Доставлено |
| auditField.client | Client | Klients | Клиент |
| auditField.patient | Patient | Pacients | Пациент |
| auditField.price | Price | Cena | Цена |
| auditField.designPrice | Design price | Dizaina cena | Цена дизайна |
| auditField.paid | Paid | Samaksāts | Оплачено |
| auditField.paymentDate | Payment date | Maksājuma datums | Дата оплаты |
| auditField.extras | Extras | Papildu pozīcijas | Дополнительно |
| auditField.costOverrides | Cost overrides | Izmaksu labojumi | Изменённые затраты |
| auditField.remakeTeeth | Remake teeth | Pārtaisāmie zobi | Зубы переделки |
| auditField.remakeShade | Remake shade | Pārtaisījuma tonis | Цвет переделки |
| auditField.newDeadline | New deadline | Jauns termiņš | Новый срок |
| auditField.stage | Stage | Posms | Этап |
| auditField.patientName | Patient name | Pacienta vārds | Имя пациента |
| auditField.description | Description | Apraksts | Описание |
| auditField.changeNotes | Change notes | Izmaiņu piezīmes | Заметки к изменениям |
| auditField.clientReference | Client's reference | Klienta atsauce | Номер клиента |
| auditField.printId | Print ID | Drukas ID | ID печати |
| auditField.designId | Design ID | Dizaina ID | ID дизайна |
| auditField.modelId | Model ID | Modeļa ID | ID модели |
| auditField.extraCosts | Extra costs | Papildu izmaksas | Доп. расходы |
| auditField.notes | Notes | Piezīmes | Заметки |
| auditField.bridge | Bridge | Tilts | Мост |
| auditField.implants | Implants | Implanti | Импланты |
| auditField.abutment | Abutment | Abatments | Абатмент |
| auditField.abutmentsPerTooth | Abutments per tooth | Abatmenti uz zobu | Абатментов на зуб |
| auditField.designedTeeth | Designed teeth | Modelētie zobi | Спроектированные зубы |
| auditField.note | Note | Piezīme | Заметка |
| auditField.framework | Items on the bar | Darbi uz karkasa |  |
| auditField.reasons | Reasons | Iemesli | Причины |
| auditField.brokenTeeth | Broken teeth | Salauztie zobi | Сломанные зубы |
| auditField.billable | Billable | Apmaksājams | Платная |
| auditField.newParts | New parts | Jaunas daļas | Новые детали |
| auditField.name | Name | Vārds | Имя |
| auditField.birthDate | Birth date | Dzimšanas datums | Дата рождения |
| auditField.phone | Phone | Tālrunis | Телефон |
| auditField.email | E-mail | E-pasts | Эл. почта |
| auditField.doctor | Doctor | Ārsts | Врач |
| auditField.referringClinic | Referring clinic | Nosūtītāja klīnika | Направившая клиника |
| auditField.medicalCard | Medical card | Medicīniskā karte | Медицинская карта |
| auditField.allergies | Allergies | Alerģijas | Аллергии |
| auditField.preferences | Preferences | Vēlmes | Предпочтения |
| auditField.jaws | Jaws | Žokļi | Челюсти |
| auditField.shadePreference | Shade preference | Toņa vēlme | Предпочтение по цвету |
| auditField.jawJoint | Jaw joint | Žokļa locītava | ВНЧС |
| auditField.marketingConsent | Marketing consent | Mārketinga piekrišana | Согласие на маркетинг |
| auditField.consentTime | Consent time | Piekrišanas laiks | Время согласия |
| auditField.toothStatus | Status | Statuss | Статус |
| auditField.healthChecked | Health notes checked | Veselības dati pārbaudīti |  |
| auditField.sex | Sex | Dzimums |  |
| auditField.language | Language | Valoda |  |
| auditField.preferredDoctor | Preferred doctor | Vēlamais ārsts |  |
| auditField.anticoagulants | Anticoagulants | Antikoagulanti |  |
| auditField.anticoagulantsNote | Anticoagulant medicine | Antikoagulants (zāles) |  |
| auditField.smoker | Smoker | Smēķētājs |  |
| auditField.naturalShade | Natural shade | Dabiskais tonis |  |

### 4.16. Automatic invoicing (`autoInvoice.*`, 31)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| autoInvoice.title | Automatic invoicing | Automātiskā rēķinu izrakstīšana |  |
| autoInvoice.on | Make invoices automatically | Izrakstīt rēķinus automātiski |  |
| autoInvoice.help | Off by default. Only for work with a client; a client's card can override any of this (Clients). | Pēc noklusējuma izslēgts. Tikai darbiem ar klientu; klienta kartītē var mainīt jebko no šī (Klienti). |  |
| autoInvoice.trigger | When | Kad |  |
| autoInvoice.triggerReceived | When the client confirms Received | Kad klients apstiprina, ka darbs saņemts |  |
| autoInvoice.triggerFitted | When the client confirms Fitted | Kad klients apstiprina, ka darbs der |  |
| autoInvoice.mode | How | Kā |  |
| autoInvoice.modePerJob | One invoice per job | Viens rēķins par katru darbu |  |
| autoInvoice.modeMonthly | Add to the client's monthly invoice | Pievienot klienta mēneša rēķinam |  |
| autoInvoice.send | Sending | Sūtīšana |  |
| autoInvoice.sendAuto | Send automatically | Sūtīt automātiski |  |
| autoInvoice.sendDraft | Create as draft for review | Izveidot kā melnrakstu pārbaudei |  |
| autoInvoice.monthlyHint | The monthly invoice is made on the last day of the month at 20:00 (the clinic's time), from every job of the month that reached the step and is not billed yet. Work confirmed after that goes on the next month's invoice. | Mēneša rēķinu izraksta mēneša pēdējā dienā plkst. 20:00 (pēc klīnikas laika) par visiem mēneša darbiem, kas sasnieguši šo soli un vēl nav iekļauti rēķinā. Darbi, kas apstiprināti pēc tam, nonāk nākamā mēneša rēķinā. |  |
| autoInvoice.draftWhen | It stays a draft, and you are told why, when a job has no price, the client has no invoice e-mail or a company client lacks its registry code or address. Work already on an invoice is never billed again. | Rēķins paliek melnraksts, un jums paskaidro iemeslu, ja darbam nav cenas, klientam nav rēķinu e-pasta vai klientam-uzņēmumam trūkst reģistrācijas numura vai adreses. Darbs, kas jau ir rēķinā, nekad netiek iekļauts rēķinā vēlreiz. |  |
| autoInvoice.mailOff | Automatic e-mail is off in Settings → Email, so these invoices stay drafts until it is on. | Automātiskie e-pasti ir izslēgti sadaļā Iestatījumi → E-pasts, tāpēc šie rēķini paliek melnraksti, līdz tos ieslēgs. |  |
| autoInvoice.openEmail | Open Email settings | Atvērt e-pasta iestatījumus |  |
| autoInvoice.clientDefault | Clinic default ({value}) | Klīnikas noklusējums ({value}) |  |
| autoInvoice.clientOn | On | Ieslēgts |  |
| autoInvoice.clientOff | Off | Izslēgts |  |
| autoInvoice.createdReceived | Created automatically when the client confirmed Received ({date}) | Izveidots automātiski, kad klients apstiprināja saņemšanu ({date}) |  |
| autoInvoice.createdFitted | Created automatically when the client confirmed Fitted ({date}) | Izveidots automātiski, kad klients apstiprināja, ka darbs der ({date}) |  |
| autoInvoice.monthlyFor | Monthly invoice for {period} | Mēneša rēķins par {period} |  |
| autoInvoice.draftBecause | A draft because: {reasons} | Melnraksts, jo: {reasons} |  |
| autoInvoice.reasonNoPrice | a job has no price | darbam nav cenas |  |
| autoInvoice.reasonNoEmail | the client has no invoice e-mail | klientam nav rēķinu e-pasta |  |
| autoInvoice.reasonBuyerDetails | the client's registry code or address is missing | trūkst klienta reģistrācijas numura vai adreses |  |
| autoInvoice.reasonMailOff | automatic e-mail is off | automātiskie e-pasti ir izslēgti |  |
| autoInvoice.reasonReview | set to be checked before sending | iestatīts pārbaudei pirms sūtīšanas |  |
| autoInvoice.reasonFailed | it could not be made | to neizdevās izveidot |  |
| autoInvoice.notSentNoEmail | Not sent: client has no invoice e-mail | Nav nosūtīts: klientam nav rēķinu e-pasta |  |
| autoInvoice.addEmail | Add e-mail | Pievienot e-pastu |  |

### 4.17. Billing rules (`billing.*`, 7)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| billing.theTotalIsMissingOrNot | The total is missing or not positive. | Kopsumma nav norādīta vai nav pozitīva. | Сумма не указана или не больше нуля. |
| billing.thereMustBeAtLeast1 | There must be at least 1 instalment. | Jābūt vismaz 1 iemaksai. | Должен быть хотя бы 1 взнос. |
| billing.thereCanBeAtMost60 | There can be at most 60 instalments. | Var būt ne vairāk kā 60 iemaksas. | Взносов может быть не больше 60. |
| billing.theFirstInvoiceDateIsMissing | The first invoice date is missing or invalid. | Pirmā rēķina datums nav norādīts vai ir nederīgs. | Дата первого счёта не указана или неверна. |
| billing.theInvoiceDayMustBe1 | The invoice day must be 1–28, so that it also works in February. | Rēķina dienai jābūt no 1 līdz 28, lai tā der arī februārī. | День счёта должен быть в пределах 1–28, чтобы он был и в феврале. |
| billing.thePaymentTermMustBeIn | The payment term must be in days, 0 or more. | Apmaksas termiņam jābūt dienās, 0 vai vairāk. | Срок оплаты указывается в днях, 0 или больше. |
| billing.anInstalmentWouldComeToLess | An instalment would come to less than a cent — reduce the number of instalments. | Iemaksa sanāktu mazāka par centu — samaziniet iemaksu skaitu. | Взнос получился бы меньше цента — уменьшите число взносов. |

### 4.18. Bug report (`bugReport.*`, 22)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| bugReport.send | Send | Nosūtīt | Отправить |
| bugReport.cancel | Cancel | Atcelt | Отмена |
| bugReport.whatIsSent | Also sent: Wivo {version}, your organisation, the screen ({screen}) and {errors} recent error messages. E-mails, phone numbers and personal codes are removed from all of it, your description included, and you see it before it is sent. | Tiek nosūtīts arī: Wivo {version}, jūsu organizācija, ekrāns ({screen}) un {errors} nesenie kļūdu ziņojumi. E-pasti, tālruņa numuri un personas kodi tiek izņemti no visa, arī no jūsu apraksta, un jūs to redzat pirms nosūtīšanas. | Также отправляются: Wivo {version}, ваша организация, экран ({screen}) и последние сообщения об ошибках ({errors}). Адреса эл. почты, номера телефонов и личные коды удаляются из всего, включая ваше описание, и вы увидите это до отправки. |
| bugReport.screenshotWarning | Only if you choose one. Check it shows no patient details first. | Tikai tad, ja to izvēlaties. Vispirms pārbaudiet, vai tajā nav redzami pacienta dati. | Только если вы его выберете. Сначала проверьте, что на нём нет данных пациентов. |
| bugReport.attachScreenshot | Attach a screenshot (optional) | Pievienot ekrānuzņēmumu (nav obligāti) | Прикрепить снимок экрана (необязательно) |
| bugReport.whatHappened | What happened? What did you expect? | Kas notika? Ko jūs gaidījāt? | Что произошло? Чего вы ожидали? |
| bugReport.thanks | Sent. Thank you — Kevin gets it by e-mail. | Nosūtīts. Paldies — Kevins to saņems e-pastā. | Отправлено. Спасибо — Kevin получит это по эл. почте. |
| bugReport.close | Close | Aizvērt | Закрыть |
| bugReport.reportABug | Report a bug | Ziņot par kļūdu | Сообщить об ошибке |
| bugReport.noPatientNames | Don't write a patient's name or details. Write "a patient" instead. | Nerakstiet pacienta vārdu vai datus. Tā vietā rakstiet "pacients". | Не пишите имя пациента или его данные. Пишите вместо этого «пациент». |
| bugReport.review | Check what is sent | Pārbaudīt, kas tiks nosūtīts | Проверить, что будет отправлено |
| bugReport.reviewTitle | This is exactly what is sent | Tieši tas tiks nosūtīts | Будет отправлено именно это |
| bugReport.reviewScrubbed | E-mails, phone numbers and personal codes are shown as [email], [number] and [personal-code]. A name cannot be found automatically: check that none is left, or go back and remove it. | E-pasti, tālruņa numuri un personas kodi ir redzami kā [email], [number] un [personal-code]. Vārdu nevar atrast automātiski: pārbaudiet, vai neviens nav palicis, vai atgriezieties un izdzēsiet to. | Адреса эл. почты, номера телефонов и личные коды показаны как [email], [number] и [personal-code]. Имя нельзя найти автоматически: проверьте, что ни одного не осталось, или вернитесь и удалите его. |
| bugReport.back | Back | Atpakaļ | Назад |
| bugReport.fieldMessage | Your description | Jūsu apraksts | Ваше описание |
| bugReport.fieldVersion | Wivo version | Wivo versija | Версия Wivo |
| bugReport.fieldScreen | Screen | Ekrāns | Экран |
| bugReport.fieldOrganisation | Organisation | Organizācija | Организация |
| bugReport.yourOrganisation | Your organisation (its name) | Jūsu organizācija (tās nosaukums) | Ваша организация (её название) |
| bugReport.fieldScreenshot | Screenshot | Ekrānuzņēmums | Снимок экрана |
| bugReport.fieldErrors | Recent error messages ({count}) | Nesenie kļūdu ziņojumi ({count}) | Последние сообщения об ошибках ({count}) |
| bugReport.none | None | Nav | Нет |

### 4.19. Calendar (`calendarView.*`, 114)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| calendarView.jobs | Jobs | Darbi | Работы |
| calendarView.visits | Visits | Vizītes | Визиты |
| calendarView.combined | Combined | Kopā | Вместе |
| calendarView.month | Month | Mēnesis | Месяц |
| calendarView.week | Week | Nedēļa | Неделя |
| calendarView.today | Today | Šodien | Сегодня |
| calendarView.theNewVisitTimeIsInvalid | The new visit time is invalid. | Jaunais vizītes laiks nav derīgs. | Новое время визита неверно. |
| calendarView.visitsTableNotFound | Visits table not found | Vizīšu tabula nav atrasta | Таблица визитов не найдена |
| calendarView.dMMM | d MMM | d. MMM | d MMM |
| calendarView.matchesTheFilter | Matches the filter | Atbilst filtram | Подходит под фильтр |
| calendarView.revisionRevisions | `({ dayRevCount }: Params) => `${dayRevCount} ${dayRevCount === 1 ? 'revision' : 'revisions'}`` | `({ dayRevCount }: Params) => count(dayRevCount, 'pārtaisījums', 'pārtaisījumi')` | `({ dayRevCount }: Params) => `${dayRevCount} ${ruPlural(dayRevCount, 'переделка', 'переделки', 'переделок')}`` |
| calendarView.visitVisits | `({ dayVisits }: Params) => dayVisits.length - 2 === 1 ? 'visit' : 'visits'` | `({ dayVisits }: Params) => one(dayVisits.length - 2) ? 'vizīte' : 'vizītes'` | `({ dayVisits }: Params) => ruPlural(dayVisits.length - 2, 'визит', 'визита', 'визитов')` |
| calendarView.revision | Revision | Pārtaisījums | Переделка |
| calendarView.unspecified | Unspecified | Nenorādīts | Не указано |
| calendarView.overdue |  · overdue |  · nokavēts |  · просрочено |
| calendarView.more | more | vēl | ещё |
| calendarView.n0Visits0Jobs | 0 visits · 0 jobs | 0 vizīšu · 0 darbu | 0 визитов · 0 работ |
| calendarView.addVisit | Add visit | Pievienot vizīti | Добавить визит |
| calendarView.addJob | Add job | Pievienot darbu | Добавить работу |
| calendarView.visitStatus | Visit status | Vizītes statuss | Статус визита |
| calendarView.edgeStage | Edge = stage | Apmale = posms | Рамка = этап |
| calendarView.pastDue | Past due | Termiņš pagājis | Срок прошёл |
| calendarView.fillJob | Fill = job | Fons = darbs | Заливка = работа |
| calendarView.visit | Visit | Vizīte | Визит |
| calendarView.revisionOwnDueDate | Revision (own due date) | Pārtaisījums (savs termiņš) | Переделка (свой срок) |
| calendarView.pickADayInTheCalendar | Pick a day in the calendar | Izvēlieties dienu kalendārā | Выберите день в календаре |
| calendarView.youLlSeeThatDayS | You'll see that day's visits, jobs and summary. | Redzēsiet tās dienas vizītes, darbus un kopsavilkumu. | Вы увидите визиты, работы и сводку за этот день. |
| calendarView.dMMMMYyyy | d MMMM yyyy | d. MMMM yyyy | d MMMM yyyy |
| calendarView.close | Close | Aizvērt | Закрыть |
| calendarView.noVisits | No visits. | Nav vizīšu. | Нет визитов. |
| calendarView.job | job | darbs | работа |
| calendarView.jobs2 | jobs | darbi | работы |
| calendarView.openPatientProfile | Open patient profile | Atvērt pacienta profilu | Открыть профиль пациента |
| calendarView.viewJobs | View jobs | Skatīt darbus | Посмотреть работы |
| calendarView.revisionRevisions2 | `({ selRevCount }: Params) => `${selRevCount} ${selRevCount === 1 ? 'revision' : 'revisions'}`` | `({ selRevCount }: Params) => count(selRevCount, 'pārtaisījums', 'pārtaisījumi')` | `({ selRevCount }: Params) => `${selRevCount} ${ruPlural(selRevCount, 'переделка', 'переделки', 'переделок')}`` |
| calendarView.noJobs | No jobs. | Nav darbu. | Нет работ. |
| calendarView.unspecifiedJob | Unspecified job | Nenorādīts darbs | Неуказанная работа |
| calendarView.overdue2 | Overdue | Nokavēts | Просрочено |
| calendarView.daySummary | Day summary | Dienas kopsavilkums | Сводка дня |
| calendarView.visits2 | Visits | Vizītes | Визиты |
| calendarView.arrivedHandedOver | Arrived / handed over | Ieradās / nodots | Пришёл / передано |
| calendarView.noShow | No-show | Neieradās | Неявка |
| calendarView.jobs3 | Jobs | Darbi | Работы |
| calendarView.revisions | Revisions | Pārtaisījumi | Переделки |
| calendarView.done | Done | Gatavs | Готово |
| calendarView.noDayMatchesTheFilter | No day matches the filter | Neviena diena neatbilst filtram | Нет дней, подходящих под фильтр |
| calendarView.n0Matches | 0 matches | 0 atbilstību | 0 совпадений |
| calendarView.previousMatch | Previous match | Iepriekšējā atbilstība | Предыдущее совпадение |
| calendarView.goTo | Go to: {label} ({value}/{count}) | Doties uz: {label} ({value}/{count}) | Перейти: {label} ({value}/{count}) |
| calendarView.nextMatch | Next match | Nākamā atbilstība | Следующее совпадение |
| calendarView.activeFilterFilters | `({ activeCount }: Params) => `${activeCount} ${activeCount === 1 ? 'filter' : 'filters'} active`` | `({ activeCount }: Params) => count(activeCount, 'aktīvs filtrs', 'aktīvi filtri')` | `({ activeCount }: Params) => `${activeCount} ${ruPlural(activeCount, 'активный фильтр', 'активных фильтра', 'активных фильтров')}`` |
| calendarView.filter | Filter | Filtrs | Фильтр |
| calendarView.patient | Patient | Pacients | Пациент |
| calendarView.workType | Work type | Darba veids | Тип работы |
| calendarView.dentist | Dentist | Zobārsts | Врач |
| calendarView.clearAll | Clear all | Notīrīt visu | Очистить всё |
| calendarView.unpaid | Unpaid | Neapmaksāts | Не оплачено |
| calendarView.paid | Paid | Apmaksāts | Оплачено |
| calendarView.paymentFailed | Payment failed | Maksājums neizdevās | Оплата не прошла |
| calendarView.paymentCancelled | Payment cancelled | Maksājums atcelts | Оплата отменена |
| calendarView.new | New | Jauns | Новые |
| calendarView.confirmed | Confirmed | Apstiprināts | Подтверждённые |
| calendarView.declined | Declined | Noraidīts | Отклонённые |
| calendarView.spam | Spam | Surogātpasts | Спам |
| calendarView.all | All | Visi | Все |
| calendarView.theRequestsTableDoesNotExist | The requests table does not exist yet | Pieprasījumu tabula vēl nepastāv | Таблицы заявок пока нет |
| calendarView.visitRequests | Visit requests | Vizīšu pieprasījumi | Заявки на визит |
| calendarView.noNewRequests | No new requests. | Nav jaunu pieprasījumu. | Новых заявок нет. |
| calendarView.noRequestsInThisView | No requests in this view. | Šajā skatā nav pieprasījumu. | В этом виде заявок нет. |
| calendarView.calculatedOnline | Calculated online: | Aprēķināts tiešsaistē: | Рассчитано онлайн: |
| calendarView.estimate | estimate | aptuveni | ориентировочно |
| calendarView.sent | Sent | Nosūtīts | Отправлено |
| calendarView.requestedService |  · requested service: {service_id} |  · pieprasītais pakalpojums: {service_id} |  · запрошенная услуга: {service_id} |
| calendarView.handledBy |  · handled by {value} {kasitletud_at} |  · apstrādāja {value} {kasitletud_at} |  · обработал(а) {value} {kasitletud_at} |
| calendarView.book | Book | Pierakstīt | Записать |
| calendarView.notSuitableKeptOnRecordDeleted | Not suitable — kept on record, deleted after 90 days | Nav piemērots · saglabāts uzskaitē, tiek dzēsts pēc 90 dienām | Не подходит — сохраняется, удаляется через 90 дней |
| calendarView.decline | Decline | Noraidīt | Отклонить |
| calendarView.backToNew | Back to new | Atpakaļ uz jaunajiem | Вернуть в новые |
| calendarView.deletePermanently | Delete permanently | Dzēst neatgriezeniski | Удалить навсегда |
| calendarView.theVisitStartTimeIsMissing | The visit start time is missing or invalid. | Vizītes sākuma laiks nav norādīts vai ir nederīgs. | Время начала визита не указано или неверно. |
| calendarView.editVisit | Edit visit | Labot vizīti | Изменить визит |
| calendarView.newVisit | New visit | Jauna vizīte | Новый визит |
| calendarView.pickAPatientFromTheList | Pick a patient from the list to open their profile. | Izvēlieties pacientu no saraksta, lai atvērtu viņa profilu. | Выберите пациента из списка, чтобы открыть его профиль. |
| calendarView.visitType | Visit type | Vizītes veids | Тип визита |
| calendarView.referringDentist | Referring dentist | Nosūtītājs zobārsts | Направивший врач |
| calendarView.start | Start | Sākums | Начало |
| calendarView.durationMin | Duration (min) | Ilgums (min) | Длительность (мин) |
| calendarView.status | Status | Statuss | Статус |
| calendarView.note | Note | Piezīme | Заметка |
| calendarView.eGTryInHandover | E.g. try-in, handover… | Piem., pielaikošana, nodošana… | Например, примерка, передача… |
| calendarView.confirm | Confirm | Apstiprināt | Подтвердить |
| calendarView.delete | Delete | Dzēst | Удалить |
| calendarView.cancel | Cancel | Atcelt | Отмена |
| calendarView.save | Save | Saglabāt | Сохранить |
| calendarView.createVisit | Create visit | Izveidot vizīti | Создать визит |
| calendarView.visits3 | visits | vizītes | визиты |
| calendarView.previousDay | Previous day | Iepriekšējā diena | Предыдущий день |
| calendarView.openVisit | Open visit | Atvērt vizīti | Открыть визит |
| calendarView.late | late | nokavēts | с опозданием |
| calendarView.viewJobList | View job list | Skatīt darbu sarakstu | Посмотреть список работ |
| calendarView.noVisitsOnThisDay | No visits on this day. | Šajā dienā nav vizīšu. | В этот день визитов нет. |
| calendarView.nextDay | Next day | Nākamā diena | Следующий день |
| calendarView.dMMMYyyy | d MMM yyyy | d. MMM yyyy | d MMM yyyy |
| calendarView.previousWeek | Previous week | Iepriekšējā nedēļa | Предыдущая неделя |
| calendarView.thisWeek | This week | Šī nedēļa | Эта неделя |
| calendarView.nextWeek | Next week | Nākamā nedēļa | Следующая неделя |
| calendarView.clickAndDragToSelectA | Click and drag to select a time range | Noklikšķiniet un velciet, lai izvēlētos laika intervālu | Нажмите и потяните, чтобы выбрать время |
| calendarView.slideSmoothly | Slide smoothly | Plūdena ritināšana | Плавная прокрутка |
| calendarView.teeth | Teeth (optional) | Zobi (nav obligāti) |  |
| calendarView.teethHint | Click a tooth to add it, again to remove it. | Noklikšķiniet uz zoba, lai to pievienotu, vēlreiz — lai noņemtu. |  |
| calendarView.teethPicked | Teeth: {teeth} | Zobi: {teeth} |  |
| calendarView.teethClear | Clear | Notīrīt |  |
| calendarView.teethShow | Pick teeth | Izvēlēties zobus |  |
| calendarView.teethHide | Hide the map | Paslēpt shēmu |  |

### 4.20. Case history (`caseHistory.*`, 12)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| caseHistory.show | Show history | Rādīt vēsturi |  |
| caseHistory.legend | The patient's earlier work | Pacienta iepriekšējie darbi |  |
| caseHistory.hint | Faded: this patient's earlier work, as recorded in Wivo. What you add is drawn on top. | Bāli: šī pacienta iepriekšējie darbi, kā tie ierakstīti Wivo. Tas, ko pievienojat, tiek zīmēts virsū. |  |
| caseHistory.replaceTitle | Replace the existing {what}? | Aizstāt esošo darbu ({what})? |  |
| caseHistory.replaceTitleMany | Replace the existing work? | Aizstāt esošo darbu? |  |
| caseHistory.recordedThere | Recorded on these teeth | Ierakstīts uz šiem zobiem |  |
| caseHistory.replaceYes | Yes, it replaces it | Jā, tas to aizstāj |  |
| caseHistory.replaceNo | No, just add it | Nē, tikai pievienot |  |
| caseHistory.replaces | Replaces {what} from {job} ({teeth}) | Aizstāj {what} no {job} ({teeth}) |  |
| caseHistory.anEarlierJob | an earlier job | iepriekšēja darba |  |
| caseHistory.madeOnImplant | An implant is recorded on {teeth}: made as an implant crown. | Uz {teeth} ierakstīts implants: izgatavots kā kronītis uz implanta. |  |
| caseHistory.implantFilled | Implant details on {teeth} filled in as recorded in {jobs}: check them in the item. | Implanta dati uz {teeth} aizpildīti, kā ierakstīts darbā {jobs}: pārbaudiet tos pozīcijā. |  |

### 4.21. Case lists (`caseLists.*`, 35)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| caseLists.intro | Every list a job is made with is your clinic's own: add to it, change it, hide what you do not use and put it in your order. Wivo's lists are the catalogue you add from. Jobs keep what they say. | Katrs saraksts, no kura tiek veidots darbs, pieder jūsu klīnikai: papildiniet to, mainiet, paslēpiet to, ko neizmantojat, un sakārtojiet savā secībā. Wivo saraksti ir katalogs, no kura pievienot. Darbos paliek tas, kas tajos norādīts. |  |
| caseLists.addOffer | Add "{value}" to your list? | Pievienot „{value}” jūsu sarakstam? |  |
| caseLists.addYes | Add to list | Pievienot sarakstam |  |
| caseLists.new | New | Jauns |  |
| caseLists.newMaterial | New material | Jauns materiāls |  |
| caseLists.newSystem | New implant system | Jauna implantu sistēma |  |
| caseLists.newPlaceholder | Name | Nosaukums |  |
| caseLists.add | Add | Pievienot |  |
| caseLists.cancel | Cancel | Atcelt |  |
| caseLists.fromCatalogue | Add from Wivo catalogue | Pievienot no Wivo kataloga |  |
| caseLists.catalogueHint | One click adds it at the end of your list. Ticked: already on it. | Viens klikšķis to pievieno jūsu saraksta beigās. Ar ķeksīti: jau ir sarakstā. |  |
| caseLists.inList | on your list | jūsu sarakstā |  |
| caseLists.showAgain | hidden, show again | paslēpts, rādīt atkal |  |
| caseLists.moveUp | Move up | Pārvietot uz augšu |  |
| caseLists.moveDown | Move down | Pārvietot uz leju |  |
| caseLists.hide | Hide | Paslēpt |  |
| caseLists.show | Show again | Rādīt atkal |  |
| caseLists.hiddenNote | Hidden: not offered for new jobs. Jobs that have it keep it. | Paslēpts: netiek piedāvāts jauniem darbiem. Darbos, kuros tas ir, tas paliek. |  |
| caseLists.showHidden | Show hidden ({n}) | Rādīt paslēptos ({n}) |  |
| caseLists.hideHidden | Leave out hidden | Nerādīt paslēptos |  |
| caseLists.removeConfirm | Remove it from your list? Jobs that have it keep it. To keep it out of the way but bring it back later, hide it instead. | Noņemt to no jūsu saraksta? Darbos, kuros tas ir, tas paliek. Lai tas netraucētu, bet vēlāk to varētu atgriezt, tā vietā paslēpiet to. |  |
| caseLists.wivo | Wivo | Wivo |  |
| caseLists.empty | Nothing on this list yet. | Šajā sarakstā vēl nekā nav. |  |
| caseLists.materialsInfo | Offered when a job is added, in this order. The same list as Settings -> Materials: the prices and stock read it. A material can be linked to a product in Stock, so the two are named the same. Hidden materials stay on old jobs but are not offered for new ones. | Tiek piedāvāti, pievienojot darbu, šādā secībā. Tas pats saraksts kā Iestatījumi -> Materiāli: to izmanto cenas un noliktava. Materiālu var sasaistīt ar produktu noliktavā, lai abiem būtu vienāds nosaukums. Paslēptie materiāli paliek vecajos darbos, bet jauniem netiek piedāvāti. |  |
| caseLists.connectionsTitle | Connections | Savienojumi |  |
| caseLists.connectionsSub | How a restoration sits on an implant. | Kā restaurācija tiek fiksēta uz implanta. |  |
| caseLists.methodsTitle | How it is made | Kā tiek izgatavots |  |
| caseLists.methodsSub | Milled, printed, pressed and the rest, and your own. | Frēzēts, drukāts, presēts un citi, kā arī jūsu pašu. |  |
| caseLists.designModesTitle | Design modes | Dizaina režīmi |  |
| caseLists.designModesSub | How the designer works a tooth. | Kā dizainers strādā ar zobu. |  |
| caseLists.machinesTitle | Machines | Iekārtas |  |
| caseLists.machinesSub | Mills and printers: offered in a job, and a material's price per machine. | Frēzes un printeri: tiek piedāvāti darbā, un materiāla cena katrai iekārtai. |  |
| caseLists.sameAsMaterials | One list with Settings -> Materials: a change here is a change there. | Viens saraksts ar Iestatījumi -> Materiāli: izmaiņa šeit ir izmaiņa arī tur. |  |
| caseLists.sameAsMachines | One list with Settings -> Machines: a change here is a change there. | Viens saraksts ar Iestatījumi -> Iekārtas: izmaiņa šeit ir izmaiņa arī tur. |  |
| caseLists.sameAsCaseSetup | One list with Settings -> Case setup: a change here is a change there. | Viens saraksts ar Iestatījumi -> Darbu iestatīšana: izmaiņa šeit ir izmaiņa arī tur. |  |

### 4.22. Client statistics (`customerStats.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| customerStats.unassigned | Unassigned | Nepiešķirts | Не назначено |
| customerStats.unknownClient | Unknown client | Nezināms klients | Неизвестный клиент |

### 4.23. Clients (`customers.*`, 49)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| customers.searchClients | Search clients… | Meklēt klientus… | Поиск клиентов… |
| customers.archive | Archive | Arhīvs | Архив |
| customers.exportToCSVClientClients | `({ shown }: Params) => `Export ${shown.length} ${shown.length === 1 ? 'client' : 'clients'} to CSV`` | `({ shown }: Params) => `Eksportēt ${count(shown.length, 'klientu', 'klientus')} uz CSV`` | `({ shown }: Params) => `Экспортировать ${shown.length} ${ruPlural(shown.length, 'клиента', 'клиентов', 'клиентов')} в CSV`` |
| customers.newClient | New client | Jauns klients | Новый клиент |
| customers.loading | Loading… | Ielādē… | Загрузка… |
| customers.noMatchesFound | No matches found | Nekas nav atrasts | Ничего не найдено |
| customers.noClientsAddedYet | No clients added yet | Vēl nav pievienots neviens klients | Клиентов пока нет |
| customers.aClientIsADentalPractice | A client is a dental practice that sends you jobs. Jobs and invoices are linked to the client, so you can see who ordered what and whom to bill. | Klients ir zobārstniecības prakse, kas jums sūta darbus. Darbi un rēķini ir piesaistīti klientam, tāpēc redzat, kurš ko pasūtīja un kam izrakstīt rēķinu. | Клиент — это стоматологическая практика, которая отправляет вам работы. Работы и счета привязаны к клиенту, поэтому видно, кто что заказал и кому выставлять счёт. |
| customers.client | Client | Klients | Клиент |
| customers.contact | Contact | Kontakti | Контакт |
| customers.billing | Billing | Norēķini | Расчёты |
| customers.jobs | Jobs | Darbi | Работы |
| customers.invoices | Invoices | Rēķini | Счета |
| customers.d | d | d. | дн. |
| customers.nameIsRequired | Name is required | Jānorāda nosaukums | Название обязательно |
| customers.name | Name * | Nosaukums * | Название * |
| customers.registryCode | Registry code | Reģistrācijas numurs | Регистрационный код |
| customers.vATNumber | VAT number | PVN numurs | Номер плательщика НДС |
| customers.address | Address | Adrese | Адрес |
| customers.invoiceLanguage | Invoice language | Rēķina valoda |  |
| customers.invoiceLanguageDefault | Clinic default | Klīnikas noklusējums |  |
| customers.country | Country (2 letters) | Valsts (2 burti) |  |
| customers.contactPerson | Contact person | Kontaktpersona | Контактное лицо |
| customers.phone | Phone | Tālrunis | Телефон |
| customers.email | Email | E-pasts | E-mail |
| customers.paymentTermsDays | Payment terms (days) | Apmaksas termiņš (dienas) | Срок оплаты (дней) |
| customers.note | Note | Piezīme | Заметка |
| customers.restore | Restore | Atjaunot | Восстановить |
| customers.archive2 | Archive | Arhivēt | В архив |
| customers.confirmDelete | Confirm delete | Apstiprināt dzēšanu | Подтвердите удаление |
| customers.delete | Delete | Dzēst | Удалить |
| customers.canTBeDeletedJobJobs | `({ history }: Params) => `${history.jobs} ${history.jobs === 1 ? 'job' : 'jobs'} · ${history.invoices} ${history.invoices === 1 ? 'invoice' : 'invoices'} — can't be deleted`` | `({ history }: Params) => `${count(history.jobs, 'darbs', 'darbi')} · ${count(history.invoices, 'rēķins', 'rēķini')} — nevar dzēst`` | `({ history }: Params) => `${history.jobs} ${ruPlural(history.jobs, 'работа', 'работы', 'работ')} · ${history.invoices} ${ruPlural(history.invoices, 'счёт', 'счёта', 'счетов')} — удалить нельзя`` |
| customers.cancel | Cancel | Atcelt | Отмена |
| customers.save | Save | Saglabāt | Сохранить |
| customers.invoiceUnbilled | Invoice unbilled work ({n}) | Izrakstīt rēķinu par darbiem bez rēķina ({n}) |  |
| customers.invoiceUnbilledHint | A new invoice to this client, with their unbilled work to tick | Jauns rēķins šim klientam, kurā atzīmēt darbus, par kuriem vēl nav izrakstīts rēķins |  |
| customers.invoiceEmail | Invoice e-mail | Rēķinu e-pasts |  |
| customers.billingEmail | Billing e-mail (if different) | Norēķinu e-pasts (ja atšķiras) |  |
| customers.billingEmailHint | Invoices go to the billing e-mail, else the invoice e-mail, else the address of the client's Wivo Network account. | Rēķini tiek sūtīti uz norēķinu e-pastu, ja tāda nav — uz rēķinu e-pastu, ja nav arī tā — uz klienta Wivo Network konta adresi. |  |
| customers.pricesTitle | This client's prices (Wivo Network) | Šī klienta cenas (Wivo Network) |  |
| customers.discountPct | Discount % | Atlaide % |  |
| customers.ownPricesShow | Own price list ({n} set) | Individuālais cenrādis ({n} iestatītas) |  |
| customers.ownPricesHide | Hide own price list | Paslēpt individuālo cenrādi |  |
| customers.ownPriceFor | Own price for {work} | Individuālā cena: {work} |  |
| customers.perTooth | €/tooth | €/zobs |  |
| customers.pricesHint | The client sees only its own prices. An own price for a work type wins over the list and the discount; the discount is off every other price (work types, tiers, options). | Klients redz tikai savas cenas. Individuālā cena darba veidam ir svarīgāka par cenrādi un atlaidi; atlaide attiecas uz visām pārējām cenām (darba veidiem, līmeņiem, opcijām). |  |
| customers.kind | Type | Veids |  |
| customers.kindClinic | Clinic | Klīnika |  |
| customers.kindPerson | Dentist or technician | Zobārsts vai zobu tehniķis |  |

### 4.24. Clinic settings sync (`clinicSettingsSync.*`, 3)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| clinicSettingsSync.savingFailed | saving failed | saglabāšana neizdevās | сохранить не удалось |
| clinicSettingsSync.clinicSettingsHaveNotBeenSaved | clinic settings have not been saved to the server yet | klīnikas iestatījumi vēl nav saglabāti serverī | настройки клиники ещё не сохранены на сервере |
| clinicSettingsSync.noConnection | no connection | nav savienojuma | нет соединения |

### 4.25. Clinic setup wizard (`setup.*`, 30)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| setup.allDone | Set up: all steps done | Iestatīts: visi soļi pabeigti |  |
| setup.oneLeft | Almost set up · one step left | Gandrīz iestatīts · atlicis viens solis |  |
| setup.nLeft | Set up your clinic · {n} steps left | Iestatiet savu klīniku · atlikušie soļi: {n} |  |
| setup.allSteps | All {n} steps | Visi soļi ({n}) |  |
| setup.fewer | Show less | Rādīt mazāk |  |
| setup.title | Set up your clinic | Iestatiet savu klīniku |  |
| setup.progress | {done} of {total} done. Each step takes a few minutes. | Paveikti {done} no {total}. Katrs solis aizņem dažas minūtes. |  |
| setup.hide | Hide | Paslēpt |  |
| setup.clinicDetails | Clinic details | Klīnikas dati |  |
| setup.staff | Staff | Darbinieki |  |
| setup.staffN | Staff · {n} people | Darbinieki · {n} |  |
| setup.machines | Machines | Iekārtas |  |
| setup.materials | Materials | Materiāli |  |
| setup.stages | Stages & templates | Posmi un veidnes |  |
| setup.pay | Pay | Algas |  |
| setup.phones | Phones for staff | Tālruņi darbiniekiem |  |
| setup.open | Open | Atvērt |  |
| setup.addPeople | Add people | Pievienot cilvēkus |  |
| setup.addMachines | Add machines | Pievienot iekārtas |  |
| setup.addMaterials | Add materials | Pievienot materiālus |  |
| setup.howTo | How to | Kā to izdarīt |  |
| setup.doneWord | done | pabeigts |  |
| setup.close | Close | Aizvērt |  |
| setup.phonesTitle | Wivo on staff phones | Wivo darbinieku tālruņos |  |
| setup.phonesIntro | Each person opens {url} on their phone and adds it to the home screen: | Katrs cilvēks savā tālrunī atver {url} un pievieno to sākuma ekrānam: |  |
| setup.phonesIphone | iPhone: open it in Safari, tap Share, then Add to Home Screen. | iPhone: atveriet to Safari, pieskarieties Kopīgot, tad Pievienot sākuma ekrānam. |  |
| setup.phonesAndroid | Android: open it in Chrome, tap the menu, then Install app. | Android: atveriet to Chrome, pieskarieties izvēlnei, tad Instalēt lietotni. |  |
| setup.phonesNotify | Open Wivo from the home screen, sign in, and turn notifications on when asked. | Atveriet Wivo no sākuma ekrāna, piesakieties un ieslēdziet paziņojumus, kad tas tiek jautāts. |  |
| setup.workTypesPrices | Work types & prices | Darba veidi un cenas |  |
| setup.openCatalogue | Open the catalogue | Atvērt katalogu |  |

### 4.26. Connect Wivo to your clinic (`connect.*`, 24)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| connect.title | Connect Wivo to your clinic | Savienojiet Wivo ar savu klīniku |  |
| connect.intro | Open the licence file Wivo sent you, or paste the licence. Wivo connects to your clinic's database only after you confirm the clinic's name. | Atveriet licences failu, ko jums nosūtīja Wivo, vai ielīmējiet licenci. Wivo savienojas ar jūsu klīnikas datubāzi tikai pēc tam, kad apstiprināt klīnikas nosaukumu. |  |
| connect.webIntro | Paste the licence, or open the licence file. The clinic's owner finds it in Wivo on the computer: Settings → Licence. | Ielīmējiet licenci vai atveriet licences failu. Klīnikas īpašnieks to atrod Wivo datorā: Iestatījumi → Licence. |  |
| connect.confirmIntro | Is this your clinic? | Vai šī ir jūsu klīnika? |  |
| connect.server | Database | Datubāze |  |
| connect.validUntil | Licence valid until | Licence derīga līdz |  |
| connect.confirmHelp | Wivo connects to this clinic and then asks you to sign in. If this is not your clinic, go back and ask whoever sent you the licence. | Wivo savienojas ar šo klīniku un tad lūdz jums pieteikties. Ja šī nav jūsu klīnika, atgriezieties un jautājiet tam, kas jums nosūtīja licenci. |  |
| connect.confirm | Connect to {name} | Savienot ar {name} |  |
| connect.notThisClinic | Not my clinic | Nav mana klīnika |  |
| connect.openFile | Open the licence file | Atvērt licences failu |  |
| connect.orPaste | Or paste the licence | Vai ielīmējiet licenci |  |
| connect.check | Check the licence | Pārbaudīt licenci |  |
| connect.help | The licence is signed by Wivo. It holds your clinic's address, not a password. | Licenci ir parakstījis Wivo. Tajā ir jūsu klīnikas adrese, nevis parole. |  |
| connect.webHelp | The licence is signed by Wivo and checked on this phone. It holds the clinic's address, not a password. | Licenci ir parakstījis Wivo, un tā tiek pārbaudīta šajā tālrunī. Tajā ir klīnikas adrese, nevis parole. |  |
| connect.couldNotCheck | The licence could not be checked. Try again. | Licenci neizdevās pārbaudīt. Mēģiniet vēlreiz. |  |
| connect.couldNotSave | The licence could not be saved on this device. Try again. | Licenci neizdevās saglabāt šajā ierīcē. Mēģiniet vēlreiz. |  |
| connect.refusedMalformed | This is not a Wivo licence. Copy the whole licence, starting with WIVO1. | Šī nav Wivo licence. Nokopējiet visu licenci, sākot ar WIVO1. |  |
| connect.refusedSignature | This licence is not signed by Wivo, or it was changed. Ask Wivo for your licence again. | Šo licenci nav parakstījis Wivo, vai arī tā ir mainīta. Palūdziet Wivo vēlreiz nosūtīt jūsu licenci. |  |
| connect.refusedNotEnforced | This version of Wivo does not check licences, so it cannot connect with one. | Šī Wivo versija nepārbauda licences, tāpēc nevar savienoties, izmantojot licenci. |  |
| connect.refusedNoConnection | This licence does not say which clinic database to connect to. Ask Wivo for a new licence. | Šajā licencē nav norādīts, ar kuru klīnikas datubāzi savienoties. Palūdziet Wivo jaunu licenci. |  |
| connect.refusedProduction | This licence names a database Wivo no longer uses. Ask Wivo for a new licence. | Šajā licencē norādīta datubāze, ko Wivo vairs neizmanto. Palūdziet Wivo jaunu licenci. |  |
| connect.refusedSlug | This licence is for another clinic's web address. | Šī licence ir paredzēta citas klīnikas tīmekļa adresei. |  |
| connect.refusedWeb | This licence is not for this web address. Open Wivo at your clinic's own address. | Šī licence nav paredzēta šai tīmekļa adresei. Atveriet Wivo jūsu klīnikas adresē. |  |
| connect.refusedUnsupported | This browser cannot check the licence. Update the browser, or use another one. | Šis pārlūks nevar pārbaudīt licenci. Atjauniniet pārlūku vai izmantojiet citu. |  |

### 4.27. Convert to steps (`convertStep.*`, 17)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| convertStep.action | Convert to step | Pārvērst par posmu |  |
| convertStep.title | Make “{name}” a step | Padarīt „{name}” par posmu |  |
| convertStep.why | For work that is a step of another restoration (like glazing on a crown), not a restoration of its own. One tooth stays one restoration, and the step is paid on its own. | Darbam, kas ir citas restaurācijas posms (piemēram, kronīša glazēšana), nevis atsevišķa restaurācija. Viens zobs paliek viena restaurācija, un posmu apmaksā atsevišķi. |  |
| convertStep.stepName | Name of the step | Posma nosaukums |  |
| convertStep.archived | The work type is archived: it is no longer offered for new jobs. Old jobs, invoices and pay rules that name it stay as they are. | Darba veids tiek arhivēts: to vairs nepiedāvā jauniem darbiem. Vecie darbi, rēķini un apmaksas noteikumi, kuros tas minēts, paliek nemainīti. |  |
| convertStep.noRules | Nobody has a pay rule for this work type, so no step rates are made. Set them in Payroll → Pay rates. | Nevienam nav apmaksas noteikuma šim darba veidam, tāpēc posma likmes netiek izveidotas. Iestatiet tās sadaļā Algas → Likmes. |  |
| convertStep.rules | {n} pay rules of {people} people name this work type. Their amounts become step rates: one clinic rate if everyone has the same, else each person's own. The rules stay and still pay old jobs. | Apmaksas noteikumi, kuros minēts šis darba veids: {n} (darbinieki: {people}). To summas kļūst par posma likmēm: viena klīnikas likme, ja visiem tā ir vienāda, citādi katram sava. Noteikumi paliek un joprojām apmaksā vecos darbus. |  |
| convertStep.priceAsOption | Its customer price ({price} €) becomes an option on: | Tā cena klientam ({price} €) kļūst par opciju darba veidiem: |  |
| convertStep.priceAsOptionHelp | Choose the work types where this step is charged extra. None: the price is not carried over. | Izvēlieties darba veidus, kuros par šo posmu maksā papildus. Neviens: cena netiek pārnesta. |  |
| convertStep.addToWorkflows | Add the step to these workflows | Pievienot posmu šīm darbplūsmām |  |
| convertStep.addToWorkflowsHelp | It goes before the last step. The default workflow follows the step list by itself. | Tas tiek ievietots pirms pēdējā posma. Noklusējuma darbplūsma pati seko posmu sarakstam. |  |
| convertStep.confirm | Make it a step | Padarīt par posmu |  |
| convertStep.done | Done. {rates} step rates were made and the step was added to {templates} workflows. Check the amounts in Payroll → Pay rates. | Gatavs. Izveidotas posma likmes: {rates}; posms pievienots darbplūsmām: {templates}. Pārbaudiet summas sadaļā Algas → Likmes. |  |
| convertStep.close | Close | Aizvērt |  |
| convertStep.groupName | Steps | Posmi |  |
| convertStep.archivedBadge | Archived: hidden from new jobs | Arhivēts: paslēpts jauniem darbiem |  |
| convertStep.useAgain | Use again | Izmantot atkal |  |

### 4.28. CSV exports (`exports.*`, 68)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| exports.address | Address | Adrese | Адрес |
| exports.amount | Amount | Summa | Сумма |
| exports.archived | Archived | Arhivēts | В архиве |
| exports.billing | Billing | Norēķini | Выставление счёта |
| exports.clinic | Clinic | Klīnika | Клиника |
| exports.completed | Completed | Pabeigts | Завершено |
| exports.confirmed | Confirmed | Apstiprināts | Подтверждено |
| exports.consent | Consent | Piekrišana | Согласие |
| exports.consentAt | Consent given | Piekrišana dota | Согласие дано |
| exports.consentNo | Does not want | Nevēlas | Не желает |
| exports.consentUnasked | Not asked | Nav jautāts | Не спрашивали |
| exports.consentYes | May be contacted | Drīkst sazināties | Можно связываться |
| exports.contactPerson | Contact person | Kontaktpersona | Контактное лицо |
| exports.customer | Customer | Klients | Заказчик |
| exports.customerRef | Customer reference | Klienta atsauce | Ссылка заказчика |
| exports.date | Date | Datums | Дата |
| exports.deadline | Deadline | Termiņš | Срок |
| exports.delivery | Delivery | Piegāde | Доставка |
| exports.description | Description | Apraksts | Описание |
| exports.designPrice | Design price | Dizaina cena | Цена дизайна |
| exports.designer | Designer | Dizainers | Дизайнер |
| exports.dieShade | Die shade | Celma tonis | Цвет культи |
| exports.email | E-mail | E-pasts | E-mail |
| exports.extras | Extra services | Papildu pakalpojumi | Доп. услуги |
| exports.gross | Total with VAT | Kopā ar PVN | Итого с НДС |
| exports.handedOver | Handed over | Nodots | Передано |
| exports.kind | Kind | Veids | Вид |
| exports.lineCount | Lines | Rindas | Строки |
| exports.machine | Machine | Iekārta | Аппарат |
| exports.material | Material | Materiāls | Материал |
| exports.modelId | Model ID | Modeļa ID | ID модели |
| exports.monthlyInvoice | Monthly invoice | Mēneša rēķins | Ежемесячный счёт |
| exports.name | Name | Nosaukums | Имя |
| exports.net | Net total | Kopā bez PVN | Итого без НДС |
| exports.note | Note | Piezīme | Примечание |
| exports.number | Number | Numurs | Номер |
| exports.outstanding | Outstanding | Neapmaksāts | Остаток к оплате |
| exports.paid | Paid | Apmaksāts | Оплачено |
| exports.patient | Patient | Pacients | Пациент |
| exports.paymentTerms | Payment terms (days) | Apmaksas termiņš (dienas) | Срок оплаты (дни) |
| exports.perJob | Per job | Par katru darbu | За работу |
| exports.periodEnd | Period end | Perioda beigas | Конец периода |
| exports.periodStart | Period start | Perioda sākums | Начало периода |
| exports.phone | Phone | Tālrunis | Телефон |
| exports.price | Price | Cena | Цена |
| exports.printId | Print ID | Drukas ID | ID печати |
| exports.quantity | Quantity | Daudzums | Количество |
| exports.rate | Rate | Likme | Ставка |
| exports.received | Received | Saņemts | Получено |
| exports.recipient | Recipient | Saņēmējs | Получатель |
| exports.recipientKind | Recipient type | Saņēmēja veids | Тип получателя |
| exports.regCode | Registry code | Reģistrācijas numurs | Регистрационный код |
| exports.revisions | Revisions | Pārtaisījumi | Переделки |
| exports.rush | Rush | Steidzami | Срочно |
| exports.shade | Shade | Tonis | Цвет |
| exports.status | Status | Statuss | Статус |
| exports.statusCancelled | Cancelled | Atcelts | Отменён |
| exports.statusDraft | Draft | Melnraksts | Черновик |
| exports.statusSent | Sent | Nosūtīts | Отправлен |
| exports.technician | Technician | Zobu tehniķis | Техник |
| exports.teeth | Teeth | Zobi | Зубы |
| exports.toothCount | Tooth count | Zobu skaits | Количество зубов |
| exports.total | Total | Kopā | Итого |
| exports.vatAmount | VAT amount | PVN summa | Сумма НДС |
| exports.vatNumber | VAT number | PVN numurs | Номер плательщика НДС |
| exports.vatRate | VAT rate % | PVN likme % | Ставка НДС % |
| exports.work | Work | Darbs | Работа |
| exports.worker | Person | Persona | Человек |

### 4.29. CSV import (`importCSVButton.*`, 11)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| importCSVButton.cSVIsEmpty | CSV is empty | CSV ir tukšs | CSV пуст |
| importCSVButton.noJobsFoundMakeSureThere | No jobs found. Make sure there is a "Patsient" column. | Darbi nav atrasti. Pārliecinieties, ka ir kolonna „Patsient“. | Работы не найдены. Убедитесь, что есть столбец «Patsient». |
| importCSVButton.importCSV | Import CSV | Importēt CSV | Импорт CSV |
| importCSVButton.importJobJobs | `({ preview }: Params) => `Import ${preview.count} ${preview.count === 1 ? 'job' : 'jobs'}`` | `({ preview }: Params) => `Importēt ${count(preview.count, 'darbu', 'darbus')}`` | `({ preview }: Params) => `Импортировать ${preview.count} ${ruPlural(preview.count, 'работу', 'работы', 'работ')}`` |
| importCSVButton.previewFirst | Preview (first {sampleCount}): | Priekšskatījums (pirmie {sampleCount}): | Предпросмотр (первые {sampleCount}): |
| importCSVButton.andMoreJobJobs | `({ preview }: Params) => `… and ${preview.count - preview.sample.length} more ${preview.count - preview.sample.length === 1 ? 'job' : 'jobs'}`` | `({ preview }: Params) => `… un vēl ${count(preview.count - preview.sample.length, 'darbs', 'darbi')}`` | `({ preview }: Params) => `… и ещё ${preview.count - preview.sample.length} ${ruPlural(preview.count - preview.sample.length, 'работа', 'работы', 'работ')}`` |
| importCSVButton.cancel | Cancel | Atcelt | Отмена |
| importCSVButton.addToSupabase | Add to Supabase | Pievienot Supabase | Добавить в Supabase |
| importCSVButton.importing | Importing… | Importē… | Импорт… |
| importCSVButton.imported | Imported! | Importēts! | Импортировано! |
| importCSVButton.close | Close | Aizvērt | Закрыть |

### 4.30. Dashboard and reports (`dashboard.*`, 500)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| dashboard.daysShort | d | d. | дн. |
| dashboard.thisWeek | This week | Šī nedēļa | Эта неделя |
| dashboard.month | Month | Mēnesis | Месяц |
| dashboard.thisQuarter | This quarter | Šis ceturksnis | Этот квартал |
| dashboard.thisYear | This year | Šis gads | Этот год |
| dashboard.all | All | Viss | Всё |
| dashboard.range | Range | Periods | Диапазон |
| dashboard.myView | My view | Mans skats | Мой вид |
| dashboard.production | Production | Ražošana | Производство |
| dashboard.finance | Finance | Finanses | Финансы |
| dashboard.period | Period: | Periods: | Период: |
| dashboard.previousMonth | Previous month | Iepriekšējais mēnesis | Предыдущий месяц |
| dashboard.nextMonth | Next month | Nākamais mēnesis | Следующий месяц |
| dashboard.thisMonth | This month | Šis mēnesis | Этот месяц |
| dashboard.from | From | No | С |
| dashboard.to | To | Līdz | По |
| dashboard.pickBothDatesUntilThenAll | Pick both dates — until then all jobs are shown. | Izvēlieties abus datumus — līdz tam tiek rādīti visi darbi. | Выберите обе даты — до этого показываются все работы. |
| dashboard.summary | Summary | Kopsavilkums | Сводка |
| dashboard.jobsTotal | Jobs total | Darbi kopā | Всего работ |
| dashboard.inProduction | In production | Izgatavošanā | В производстве |
| dashboard.overdue | {overdueCount} overdue | {overdueCount} nokavēti | {overdueCount} просрочено |
| dashboard.teethProduced | Teeth produced | Izgatavotie zobi | Изготовлено зубов |
| dashboard.job | Ø {avgTeethPerJob} / job · {metrics} | Ø {avgTeethPerJob} / darbs · {metrics} | Ø {avgTeethPerJob} на работу · {metrics} |
| dashboard.original | original | oriģināli | первичные |
| dashboard.revisions | revisions | pārtaisījumi | переделки |
| dashboard.revisionRate | Revision rate | Pārtaisījumu īpatsvars | Доля переделок |
| dashboard.jobJobs | `({ stats }: Params) => `${stats.withRevision.length} ${stats.withRevision.length === 1 ? 'job' : 'jobs'}`` | `({ stats }: Params) => count(stats.withRevision.length, 'darbs', 'darbi')` | `({ stats }: Params) => `${stats.withRevision.length} ${ruPlural(stats.withRevision.length, 'работа', 'работы', 'работ')}`` |
| dashboard.payments | Payments | Maksājumi | Платежи |
| dashboard.totalRevenue | Total revenue | Kopējie ieņēmumi | Общая выручка |
| dashboard.received | Received | Saņemts | Получено |
| dashboard.ofRevenue | {paidPct}% of revenue · {laekunud} | {paidPct}% no ieņēmumiem · {laekunud} | {paidPct}% выручки · {laekunud} |
| dashboard.unpaid | Unpaid | Neapmaksāts | Не оплачено |
| dashboard.revenueReceived | Revenue − received | Ieņēmumi − saņemtais | Выручка − получено |
| dashboard.priceJob | Ø price / job | Ø cena / darbs | Ø цена работы |
| dashboard.tooth | Ø {avgPricePerTooth} € / tooth | Ø {avgPricePerTooth} € / zobs | Ø {avgPricePerTooth} € / зуб |
| dashboard.jobsHaveAPrice | jobs have a price | darbiem ir cena | работ с ценой |
| dashboard.paidVsPending | Paid vs pending | Apmaksāts un gaidāms | Оплачено и ожидает оплаты |
| dashboard.received2 | Received:  | Saņemts:  | Получено:  |
| dashboard.unpaid2 | Unpaid:  | Neapmaksāts:  | Не оплачено:  |
| dashboard.noData | No data | Nav datu | Нет данных |
| dashboard.revenueByMonth | Revenue by month (€) | Ieņēmumi pa mēnešiem (€) | Выручка по месяцам (€) |
| dashboard.revenue | Revenue | Ieņēmumi | Выручка |
| dashboard.materials | Materials | Materiāli | Материалы |
| dashboard.jobsByMaterial | Jobs by material | Darbi pēc materiāla | Работы по материалам |
| dashboard.share | Share (%) | Daļa (%) | Доля (%) |
| dashboard.currentWIPByStage | Current WIP by stage | Pašreizējie nepabeigtie darbi pa posmiem | Текущие работы по этапам |
| dashboard.finishedJobsByMonth | Finished jobs by month | Pabeigtie darbi pa mēnešiem | Завершённые работы по месяцам |
| dashboard.rushJobsMachines | Rush jobs & machines | Steidzamie darbi un iekārtas | Срочные работы и машины |
| dashboard.rushJobs | Rush jobs | Steidzamie darbi | Срочные работы |
| dashboard.revenue2 | {kiirtooRevenue} € revenue | {kiirtooRevenue} € ieņēmumi | {kiirtooRevenue} € выручки |
| dashboard.turnaround | Ø turnaround | Ø izpildes laiks | Ø срок выполнения |
| dashboard.d | {avgTurnaround} d | {avgTurnaround} d. | {avgTurnaround} дн. |
| dashboard.fromReceiptToCompletion | from receipt to completion | no saņemšanas līdz pabeigšanai | от получения до завершения |
| dashboard.jobsHaveACompletionDate | jobs have a completion date | darbiem ir pabeigšanas datums | работ с датой завершения |
| dashboard.printPrints | `({ m }: Params) => m.count === 1 ? 'print' : 'prints'` | `({ m }: Params) => one(m.count) ? 'izdruka' : 'izdrukas'` | `({ m }: Params) => ruPlural(m.count, 'печать', 'печати', 'печатей')` |
| dashboard.patientsWorkTypes | Patients & work types | Pacienti un darba veidi | Пациенты и типы работ |
| dashboard.topPatientsTeeth | Top patients (teeth) | Top pacienti (zobi) | Топ пациентов (зубы) |
| dashboard.originalRevisionTeethPerPatient | Original + revision teeth per patient | Oriģinālie + pārtaisītie zobi katram pacientam | Зубы первичных работ и переделок по пациентам |
| dashboard.toothTeeth | `({ v }: Params) => `${v} ${v === 1 ? 'tooth' : 'teeth'}`` | `({ v }: Params) => count(v, 'zobs', 'zobi')` | `({ v }: Params) => `${v} ${ruPlural(v, 'зуб', 'зуба', 'зубов')}`` |
| dashboard.original2 | Original | Oriģināls | Первичные |
| dashboard.revisions2 | Revisions | Pārtaisījumi | Переделки |
| dashboard.jobsByWorkType | Jobs by work type | Darbi pēc darba veida | Работы по типам |
| dashboard.numberOfJobsPerWorkType | Number of jobs per work type (original + revisions) | Darbu skaits katram darba veidam (oriģināli + pārtaisījumi) | Количество работ по типам (первичные + переделки) |
| dashboard.jobJobs2 | `({ v }: Params) => `${v} ${v === 1 ? 'job' : 'jobs'}`` | `({ v }: Params) => count(v, 'darbs', 'darbi')` | `({ v }: Params) => `${v} ${ruPlural(v, 'работа', 'работы', 'работ')}`` |
| dashboard.revisionRateByWorkType | Revision rate by work type | Pārtaisījumu īpatsvars pēc darba veida | Доля переделок по типам работ |
| dashboard.revisionsPer100Jobs | Revisions per 100 jobs | Pārtaisījumi uz 100 darbiem | Переделок на 100 работ |
| dashboard.revisionReasons | Revision reasons | Pārtaisījumu iemesli | Причины переделок |
| dashboard.whyRevisionsAreMade | Why revisions are made | Kāpēc darbus pārtaisa | Почему делаются переделки |
| dashboard.noRevisions | No revisions | Nav pārtaisījumu | Нет переделок |
| dashboard.toothAnalysis | Tooth analysis | Zobu analīze | Анализ зубов |
| dashboard.weakestTeethFDI | Weakest teeth (FDI) | Vājākie zobi (FDI) | Самые слабые зубы (FDI) |
| dashboard.workedOnMostOften | Worked on most often | Visbiežāk apstrādātie | Чаще всего в работе |
| dashboard.timesWorkedOn | Times worked on | Apstrādes reizes | Сколько раз в работе |
| dashboard.strongestTeethFDI | Strongest teeth (FDI) | Stiprākie zobi (FDI) | Самые крепкие зубы (FDI) |
| dashboard.rarelyWorkedOnMostDurable | Rarely worked on (most durable) | Reti apstrādāti (visizturīgākie) | Редко в работе (самые долговечные) |
| dashboard.durability | Durability | Izturība | Долговечность |
| dashboard.breakagesAndAverageLifespan | Breakages and average lifespan | Lūzumi un vidējais kalpošanas laiks | Поломки и средний срок службы |
| dashboard.totalBreakages | Total breakages | Lūzumi kopā | Всего поломок |
| dashboard.averageLifespan | Average lifespan | Vidējais kalpošanas laiks | Средний срок службы |
| dashboard.dayDays | `({ stats }: Params) => `${stats.durability.avgDays} ${stats.durability.avgDays === 1 ? 'day' : 'days'}`` | `({ stats }: Params) => count(stats.durability.avgDays, 'diena', 'dienas')` | `({ stats }: Params) => `${stats.durability.avgDays} ${ruPlural(stats.durability.avgDays, 'день', 'дня', 'дней')}`` |
| dashboard.byMaterial | By material | Pēc materiāla | По материалам |
| dashboard.averageDurabilityPerMaterial | Average durability per material | Vidējā izturība katram materiālam | Средняя долговечность по материалам |
| dashboard.d2 | {avgDays} d | {avgDays} d. | {avgDays} дн. |
| dashboard.byWorkType | By work type | Pēc darba veida | По типам работ |
| dashboard.averageDurabilityPerWorkType | Average durability per work type | Vidējā izturība katram darba veidam | Средняя долговечность по типам работ |
| dashboard.visits | Visits | Vizītes | Визиты |
| dashboard.visitsTotal | Visits total | Vizītes kopā | Всего визитов |
| dashboard.plannedCompleted | {planeeritud} planned · {toimunud} completed | {planeeritud} plānotas · {toimunud} notikušas | {planeeritud} запланировано · {toimunud} состоялось |
| dashboard.noShows | No-shows | Neierašanās | Неявки |
| dashboard.cancellationsExcludedVisitVisits | `({ stats }: Params) => `${stats.visitStats.eiTulnud} ${stats.visitStats.eiTulnud === 1 ? 'visit' : 'visits'} · cancellations excluded`` | `({ stats }: Params) => `${count(stats.visitStats.eiTulnud, 'vizīte', 'vizītes')} · bez atceltajām`` | `({ stats }: Params) => `${stats.visitStats.eiTulnud} ${ruPlural(stats.visitStats.eiTulnud, 'визит', 'визита', 'визитов')} · без учёта отмен`` |
| dashboard.visitLength | Ø visit length | Ø vizītes ilgums | Ø длительность визита |
| dashboard.cancelled | Cancelled | Atceltas | Отменено |
| dashboard.withNotice | with notice | ar brīdinājumu | с предупреждением |
| dashboard.visitsByWeekday | Visits by weekday | Vizītes pa nedēļas dienām | Визиты по дням недели |
| dashboard.visits2 | Visits | Vizītes | Визиты |
| dashboard.visitStatus | Visit status | Vizītes statuss | Статус визита |
| dashboard.whereTheWorkComesFrom | Where the work comes from | No kurienes nāk darbs | Откуда приходит работа |
| dashboard.topReferringDentists | Top referring dentists | Top nosūtītāji zobārsti | Топ направивших врачей |
| dashboard.revenueByTheDentistOnThe | Revenue by the dentist on the patient record | Ieņēmumi pēc pacienta kartē norādītā zobārsta | Выручка по врачу, указанному в карте пациента |
| dashboard.noData2 | No data. | Nav datu. | Нет данных. |
| dashboard.revenueByWorkType | Revenue by work type | Ieņēmumi pēc darba veida | Выручка по типам работ |
| dashboard.theSameGroupingTheCalendarUses | The same grouping the calendar uses | Tāds pats grupējums kā kalendārā | Та же группировка, что и в календаре |
| dashboard.r | {revisions}r | {revisions}p | {revisions}п |
| dashboard.patients | Patients | Pacienti | Пациенты |
| dashboard.patientsTotal | Patients total | Pacienti kopā | Всего пациентов |
| dashboard.newPatients | New patients | Jauni pacienti | Новые пациенты |
| dashboard.addedInTheSelectedPeriod | added in the selected period | pievienoti izvēlētajā periodā | добавлены за выбранный период |
| dashboard.returningPatients | Returning patients | Atkārtoti pacienti | Повторные пациенты |
| dashboard.ofThoseWithJobs | {repeatRate}% of those with jobs | {repeatRate}% no tiem, kam ir darbi | {repeatRate}% из тех, у кого есть работы |
| dashboard.referringDentists | Referring dentists | Nosūtītāji zobārsti | Направившие врачи |
| dashboard.top8ByRevenue | top 8 by revenue | top 8 pēc ieņēmumiem | топ 8 по выручке |
| dashboard.labour | Labour {labourTotal} | Darbaspēks {labourTotal} | Оплата труда {labourTotal} |
| dashboard.material | Material {materialTotal} | Materiāli {materialTotal} | Материал {materialTotal} |
| dashboard.fixed | Fixed {fixedCostTotal} | Fiksētās {fixedCostTotal} | Постоянные {fixedCostTotal} |
| dashboard.overheads | Overheads {overheadCost} | Pieskaitāmās {overheadCost} | Накладные {overheadCost} |
| dashboard.profitIncomeCost | Profit (income − cost) | Peļņa (ienākumi − izmaksas) | Прибыль (доход − расходы) |
| dashboard.margin | Margin | Marža | Маржа |
| dashboard.incomeJobPrices | Income (job prices) | Ienākumi (darbu cenas) | Доход (цены работ) |
| dashboard.toothTeeth2 | `({ m }: Params) => `${m.hambad} ${m.hambad === 1 ? 'tooth' : 'teeth'}`` | `({ m }: Params) => count(m.hambad, 'zobs', 'zobi')` | `({ m }: Params) => `${m.hambad} ${ruPlural(m.hambad, 'зуб', 'зуба', 'зубов')}`` |
| dashboard.totalCost | Total cost | Kopējās izmaksas | Расходы всего |
| dashboard.labourTaxes | Labour + taxes | Darbaspēks + nodokļi | Оплата труда + налоги |
| dashboard.materialsSupplies | Materials + supplies | Materiāli + palīgmateriāli | Материалы + расходники |
| dashboard.fixed2 | Fixed | Fiksētās | Постоянные |
| dashboard.overheads2 | Overheads | Pieskaitāmās | Накладные |
| dashboard.in | In | Ienāk | Приход |
| dashboard.invoiced | Invoiced | Izrakstīts rēķinos | Выставлено |
| dashboard.unpaidByInvoice | Unpaid by invoice | Neapmaksāts pēc rēķiniem | Не оплачено по счетам |
| dashboard.overdue2 | {overdue} € overdue | {overdue} € nokavēts | {overdue} € просрочено |
| dashboard.issuedInvoicesOnlyJobsWithoutAn | Issued invoices only. Jobs without an invoice are alongside, under “Not invoiced”. | Tikai izrakstītie rēķini. Darbi bez rēķina ir blakus, sadaļā „Nav rēķina”. | Только выставленные счета. Работы без счёта показаны рядом, в «Без счёта». |
| dashboard.notInvoiced | Not invoiced | Nav rēķina | Без счёта |
| dashboard.finishedWithoutAnInvoiceJobJobs | `({ fin }: Params) => `${fin.unbilledJobs} finished ${fin.unbilledJobs === 1 ? 'job' : 'jobs'} without an invoice`` | `({ fin }: Params) => `${count(fin.unbilledJobs, 'pabeigts darbs', 'pabeigti darbi')} bez rēķina`` | `({ fin }: Params) => `${fin.unbilledJobs} ${ruPlural(fin.unbilledJobs, 'завершённая работа', 'завершённые работы', 'завершённых работ')} без счёта`` |
| dashboard.notInvoicedIsFinishedWorkWith | "Not invoiced" is finished work with no invoice made for it — the cost is already booked, the income is not. The quickest place to find money. | „Nav rēķina” ir pabeigts darbs, par kuru nav izrakstīts rēķins — izmaksas jau ir uzskaitītas, ienākumi vēl nav. Ātrākā vieta, kur atrast naudu. | «Без счёта» — это завершённая работа, на которую не выставлен счёт: расходы уже учтены, доход — нет. Здесь быстрее всего найти деньги. |
| dashboard.out | Out | Iziet | Расход |
| dashboard.labourCostGross | Labour cost (gross) | Darbaspēka izmaksas (bruto) | Оплата труда (брутто) |
| dashboard.jobsHaveAnAssignee | jobs have an assignee | darbiem ir izpildītājs | работ с исполнителем |
| dashboard.labourTaxesInvoices | Labour + taxes + invoices | Darbaspēks + nodokļi + rēķini | Оплата труда + налоги + счета |
| dashboard.gross | Gross {labourEmployeeGross} € | Bruto {labourEmployeeGross} € | Брутто {labourEmployeeGross} € |
| dashboard.taxes | Taxes {employerTax} € | Nodokļi {employerTax} € | Налоги {employerTax} € |
| dashboard.contractorInvoices | Contractor invoices {labourContractor} € | Līgumdarbinieku rēķini {labourContractor} € | Счета подрядчиков {labourContractor} € |
| dashboard.employerTaxRateIs0 | employer tax rate is 0% | darba devēja nodokļu likme ir 0% | ставка налога работодателя 0% |
| dashboard.materialsAndSupplies | Materials and supplies | Materiāli un palīgmateriāli | Материалы и расходники |
| dashboard.inclSupplies | incl. supplies {consumableCost} € | t. sk. palīgmateriāli {consumableCost} € | вкл. расходники {consumableCost} € |
| dashboard.jobsHaveACostPrice | jobs have a cost price | darbiem ir pašizmaksa | работ с себестоимостью |
| dashboard.fixedCosts | Fixed costs | Fiksētās izmaksas | Постоянные расходы |
| dashboard.shareForThePeriod | {map} — share for the period | {map} — daļa par periodu | {map} — доля за период |
| dashboard.costOfRevisions | Cost of revisions | Pārtaisījumu izmaksas | Стоимость переделок |
| dashboard.labourMaterialCharged | labour + material − charged | darbaspēks + materiāli − iekasētais | труд + материал − выставлено |
| dashboard.marginByWorkType | Margin by work type | Marža pēc darba veida | Маржа по типам работ |
| dashboard.theUnitOfEachRowIs | The unit of each row is the | Katras rindas vienība ir | Единица каждой строки — |
| dashboard.workItem | work item | darba pozīcija | позиция работы |
| dashboard.notTheJobAJobWith | , not the job: a job with several work items is split across its types, so the “Work items” column adds up to more than the number of jobs ({m}). Revisions add teeth and cost but not work items — a row reading “0 work items · teeth · negative margin” is a free remake of a job from an earlier period, and that is correct. | , nevis darbs: darbs ar vairākām pozīcijām tiek sadalīts pa tā veidiem, tāpēc kolonna „Pozīcijas” kopā dod vairāk nekā darbu skaits ({m}). Pārtaisījumi pievieno zobus un izmaksas, bet ne pozīcijas — rinda „0 pozīciju · zobi · negatīva marža” ir bezmaksas pārtaisījums darbam no agrāka perioda, un tas ir pareizi. | , а не работа: работа с несколькими позициями делится между их типами, поэтому столбец «Позиции» в сумме больше числа работ ({m}). Переделки добавляют зубы и расходы, но не позиции — строка «0 позиций · зубы · отрицательная маржа» означает бесплатную переделку работы из более раннего периода, и это правильно. |
| dashboard.workType | Work type | Darba veids | Тип работы |
| dashboard.workItems | Work items | Pozīcijas | Позиции |
| dashboard.teeth | Teeth | Zobi | Зубы |
| dashboard.income | Income | Ienākumi | Доход |
| dashboard.cost | Cost | Izmaksas | Расходы |
| dashboard.labour2 | Labour | Darbaspēks | Оплата труда |
| dashboard.material2 | Material | Materiāli | Материал |
| dashboard.margin2 | Margin % | Marža % | Маржа % |
| dashboard.avgIncome | Avg income | Vid. ienākumi | Ср. доход |
| dashboard.avgCost | Avg cost | Vid. izmaksas | Ср. расходы |
| dashboard.avgMargin | Avg margin | Vid. marža | Ср. маржа |
| dashboard.incomeTooth | Income €/tooth | Ienākumi €/zobs | Доход €/зуб |
| dashboard.costTooth | Cost €/tooth | Izmaksas €/zobs | Расходы €/зуб |
| dashboard.marginTooth | Margin €/tooth | Marža €/zobs | Маржа €/зуб |
| dashboard.total | Total | Kopā | Итого |
| dashboard.anEmptyInvoicedMeansJobsOf | An empty "Invoiced" means jobs of this type have not been invoiced yet — the margin is then negative, because the cost exists and the income does not. | Tukšs „Izrakstīts rēķinos” nozīmē, ka par šī veida darbiem vēl nav izrakstīti rēķini — tad marža ir negatīva, jo izmaksas ir, bet ienākumu nav. | Пустое «Выставлено» значит, что по работам этого типа ещё не выставлены счета — тогда маржа отрицательная, потому что расходы есть, а дохода нет. |
| dashboard.costOfRevisionsByReason | Cost of revisions by reason | Pārtaisījumu izmaksas pēc iemesla | Стоимость переделок по причинам |
| dashboard.thereWereNoRevisions | There were no revisions | Pārtaisījumu nebija | Переделок не было |
| dashboard.reason | Reason | Iemesls | Причина |
| dashboard.times | Times | Reizes | Раз |
| dashboard.charged | Charged | Iekasēts | Выставлено |
| dashboard.netLoss | Net loss | Neto zaudējumi | Чистый убыток |
| dashboard.netLossWhatTheRemakeCost | Net loss = what the remake cost, minus what was charged for it. If revisions are not paid under the pay rules, the labour cost is 0 — the remake time is then lost as working time, not as money. | Neto zaudējumi = pārtaisījuma izmaksas mīnus par to iekasētais. Ja pēc atalgojuma noteikumiem pārtaisījumi netiek apmaksāti, darbaspēka izmaksas ir 0 — tad pārtaisīšanas laiks ir zaudēts kā darba laiks, nevis kā nauda. | Чистый убыток = во что обошлась переделка минус то, что за неё выставлено. Если по правилам оплаты переделки не оплачиваются, стоимость труда равна 0 — тогда время переделки теряется как рабочее время, а не как деньги. |
| dashboard.paymentMethod | Payment method | Maksājuma veids | Способ оплаты |
| dashboard.noPaymentsRecordedInThisPeriod | No payments recorded in this period. | Šajā periodā nav reģistrētu maksājumu. | За этот период платежей нет. |
| dashboard.paymentPayments | `({ m }: Params) => `${m.count} ${m.count === 1 ? 'payment' : 'payments'}`` | `({ m }: Params) => count(m.count, 'maksājums', 'maksājumi')` | `({ m }: Params) => `${m.count} ${ruPlural(m.count, 'платёж', 'платежа', 'платежей')}`` |
| dashboard.countsPayments | Counts payments | Uzskaita maksājumus | Учитывает платежи |
| dashboard.received3 | received | saņemtus | полученные |
| dashboard.inThePeriodNotInvoicesIssued |  in the period, not invoices issued — the question is how the money actually arrives. Includes both invoice payments and jobs marked "Paid". |  periodā, nevis izrakstītos rēķinus — jautājums ir, kā nauda patiesībā ienāk. Ietver gan rēķinu apmaksas, gan darbus, kas atzīmēti kā „Apmaksāts”. |  за период, а не выставленные счета — вопрос в том, как деньги на самом деле поступают. Включает и оплаты счетов, и работы, отмеченные «Оплачено». |
| dashboard.byEmployee | By employee | Pēc darbinieka | По сотрудникам |
| dashboard.noJobHasAnAssignee | No job has an assignee. | Nevienam darbam nav izpildītāja. | Ни у одной работы нет исполнителя. |
| dashboard.employee | Employee | Darbinieks | Сотрудник |
| dashboard.employment | Employment | Nodarbinātība | Занятость |
| dashboard.jobs | Jobs | Darbi | Работы |
| dashboard.earned | Earned | Nopelnīts | Заработано |
| dashboard.paidOut | Paid out | Izmaksāts | Выплачено |
| dashboard.contractor | Contractor | Līgumdarbinieks | Подрядчик |
| dashboard.onPayroll | On payroll | Štatā | В штате |
| dashboard.panelPanels | `({ panels }: Params) => `${panels.length} ${panels.length === 1 ? 'panel' : 'panels'}`` | `({ panels }: Params) => count(panels.length, 'panelis', 'paneļi')` | `({ panels }: Params) => `${panels.length} ${ruPlural(panels.length, 'панель', 'панели', 'панелей')}`` |
| dashboard.custom | Custom | Pielāgots | Свой |
| dashboard.dragToRearrangeOrResize |  · drag to rearrange or resize |  · velciet, lai pārkārtotu vai mainītu izmēru |  · перетащите, чтобы переставить или изменить размер |
| dashboard.done | Done | Gatavs | Готово |
| dashboard.arrange | Arrange | Kārtot | Расположить |
| dashboard.customise | Customise | Pielāgot | Настроить |
| dashboard.everyPanelUsesThePeriodSelected | `({ PANEL_BY_ID }: Params) => `Every panel uses the period selected above. A panel you have no permission for is not listed and does not render — ${PANEL_BY_ID['raha.kasum'].title.toLowerCase()} and other money figures need a separate permission.`` | `({ PANEL_BY_ID }: Params) => `Katrs panelis izmanto augstāk izvēlēto periodu. Panelis, kuram jums nav atļaujas, sarakstā netiek rādīts un netiek attēlots — ${PANEL_BY_ID['raha.kasum'].title.toLowerCase()} un citiem naudas rādītājiem vajadzīga atsevišķa atļauja.`` | `({ PANEL_BY_ID }: Params) => `Каждая панель использует период, выбранный выше. Панель, на которую у вас нет права, не показывается в списке и не отображается — ${PANEL_BY_ID['raha.kasum'].title.toLowerCase()} и другие денежные показатели требуют отдельного права.`` |
| dashboard.small | Small | Mazs | Маленькая |
| dashboard.wide | Wide | Plats | Широкая |
| dashboard.tall | Tall | Augsts | Высокая |
| dashboard.square | Square | Kvadrāts | Квадратная |
| dashboard.large | Large | Liels | Большая |
| dashboard.fullWidth | Full width | Pilnā platumā | Во всю ширину |
| dashboard.long | Long | Garš | Длинная |
| dashboard.fullScreen | Full screen | Pilnekrāns | Весь экран |
| dashboard.thisPanelCouldNotBeShown | This panel could not be shown. The rest of the page is fine. | Šo paneli neizdevās parādīt. Pārējā lapa ir kārtībā. | Эту панель не удалось показать. Остальная страница в порядке. |
| dashboard.noPanelsSelected | No panels selected. | Nav izvēlēts neviens panelis. | Панели не выбраны. |
| dashboard.pressCustomiseAndChooseWhatYou | Press “Customise” and choose what you want to see here. | Nospiediet „Pielāgot” un izvēlieties, ko vēlaties šeit redzēt. | Нажмите «Настроить» и выберите, что вы хотите здесь видеть. |
| dashboard.size | {title} — size {w}×{h} | {title} — izmērs {w}×{h} | {title} — размер {w}×{h} |
| dashboard.remove | Remove | Noņemt | Убрать |
| dashboard.sizeInCells | Size in cells | Izmērs šūnās | Размер в ячейках |
| dashboard.w | W | P | Ш |
| dashboard.h | H | A | В |
| dashboard.customiseView | Customise view | Pielāgot skatu | Настроить вид |
| dashboard.panelPanels2 | `({ selected }: Params) => `${selected.length} ${selected.length === 1 ? 'panel' : 'panels'}`` | `({ selected }: Params) => count(selected.length, 'panelis', 'paneļi')` | `({ selected }: Params) => `${selected.length} ${ruPlural(selected.length, 'панель', 'панели', 'панелей')}`` |
| dashboard.backToTheDefaultViewFor | Back to the default view for your role | Atpakaļ uz jūsu lomas noklusējuma skatu | Вернуть вид по умолчанию для вашей роли |
| dashboard.default | Default | Noklusējums | По умолчанию |
| dashboard.close | Close | Aizvērt | Закрыть |
| dashboard.presetViews | Preset views | Gatavie skati | Готовые виды |
| dashboard.aPresetIsAStartingPoint | A preset is a starting point, not a lock — every change after picking it stays yours. | Gatavais skats ir sākumpunkts, nevis ierobežojums — visas izmaiņas pēc tā izvēles paliek jūsu. | Готовый вид — это отправная точка, а не ограничение: все изменения после выбора остаются вашими. |
| dashboard.selected | Selected | Izvēlēti | Выбрано |
| dashboard.noPanelsSelectedAddSomeBelow | No panels selected. Add some below. | Nav izvēlēts neviens panelis. Pievienojiet tos zemāk. | Панели не выбраны. Добавьте их ниже. |
| dashboard.addPanel | Add panel | Pievienot paneli | Добавить панель |
| dashboard.searchPanels | Search panels... | Meklēt paneļus... | Поиск панелей... |
| dashboard.unknown | unknown | nezināms | неизвестно |
| dashboard.setLimits | Set limits | Iestatīt robežas | Задать границы |
| dashboard.lowerLimit | Lower limit | Apakšējā robeža | Нижняя граница |
| dashboard.upperLimit | Upper limit | Augšējā robeža | Верхняя граница |
| dashboard.target | Target | Mērķis | Цель |
| dashboard.none | none | nav | нет |
| dashboard.theUpperLimitMustBeGreater | The upper limit must be greater than the lower — until then the gauge uses its default range. | Augšējai robežai jābūt lielākai par apakšējo — līdz tam mērītājs izmanto noklusējuma diapazonu. | Верхняя граница должна быть больше нижней — до тех пор шкала использует диапазон по умолчанию. |
| dashboard.aGaugeWithoutATargetIs | A gauge without a target is just a reading — it gets no colour, because no value is then good or bad. | Mērītājs bez mērķa ir tikai rādījums — tam nav krāsas, jo tad neviena vērtība nav ne laba, ne slikta. | Шкала без цели — это просто показание: она не окрашивается, потому что ни одно значение тогда не хорошее и не плохое. |
| dashboard.higherIsBetter | Higher is better. | Jo augstāk, jo labāk. | Чем выше, тем лучше. |
| dashboard.lowerIsBetter | Lower is better. | Jo zemāk, jo labāk. | Чем ниже, тем лучше. |
| dashboard.noData3 | no data | nav datu | нет данных |
| dashboard.target2 | target | mērķis | цель |
| dashboard.thisCannotBeCalculatedForThis | This cannot be calculated for this period. | Šim periodam to nevar aprēķināt. | Для этого периода это нельзя рассчитать. |
| dashboard.moneyAndProfit | Money and profit | Nauda un peļņa | Деньги и прибыль |
| dashboard.unitEconomics | Unit economics | Vienības ekonomika | Экономика на единицу |
| dashboard.productionAndDueDates | Production and due dates | Ražošana un termiņi | Производство и сроки |
| dashboard.clientsAndPeople | Clients and people | Klienti un cilvēki | Клиенты и люди |
| dashboard.funFacts | Fun facts | Interesanti fakti | Интересные факты |
| dashboard.gauges | Gauges | Mērītāji | Шкалы |
| dashboard.profit | Profit | Peļņa | Прибыль |
| dashboard.jobPricesMinusLabourInclTaxes | Job prices minus labour incl. taxes, materials, fixed costs and overheads | Darbu cenas mīnus darbaspēks ar nodokļiem, materiāli, fiksētās un pieskaitāmās izmaksas | Цены работ минус оплата труда с налогами, материалы, постоянные и накладные расходы |
| dashboard.fourCostLinesSeparatelyLabourTaxes | Four cost lines separately: labour + taxes, materials, fixed, overheads | Četras izmaksu rindas atsevišķi: darbaspēks + nodokļi, materiāli, fiksētās, pieskaitāmās | Четыре статьи расходов отдельно: оплата труда + налоги, материалы, постоянные, накладные |
| dashboard.grossAndNetMargin | Gross and net margin | Bruto un neto marža | Валовая и чистая маржа |
| dashboard.invoicedMinusDirectCostsNetMargin | Invoiced minus direct costs; net margin also minus overheads | Izrakstītais mīnus tiešās izmaksas; neto marža arī mīnus pieskaitāmās izmaksas | Выставлено минус прямые расходы; чистая маржа — ещё и минус накладные |
| dashboard.jobPricesPlusRevisionChargesEach | Job prices plus revision charges, each on its own date | Darbu cenas plus maksa par pārtaisījumiem, katra savā datumā | Цены работ плюс плата за переделки, каждая на свою дату |
| dashboard.putOnInvoicesExclVAT | Put on invoices, excl. VAT | Iekļauts rēķinos, bez PVN | Выставлено в счетах, без НДС |
| dashboard.moneyThatActuallyCameInDuring | Money that actually came in during the period | Nauda, kas periodā patiešām ienāca | Деньги, которые реально поступили за период |
| dashboard.issuedAndNotPaidWorkDone | Issued and not paid. Work done without an invoice does not show here | Izrakstīts un nav apmaksāts. Darbs, kas paveikts bez rēķina, šeit netiek rādīts | Выставлено и не оплачено. Работа без счёта здесь не показывается |
| dashboard.finishedWorkWithNoInvoiceThe | Finished work with no invoice — the cost is booked, the income is not | Pabeigts darbs bez rēķina — izmaksas ir uzskaitītas, ienākumi nav | Завершённая работа без счёта — расходы учтены, доход нет |
| dashboard.labourCostTaxes | Labour cost + taxes | Darbaspēka izmaksas + nodokļi | Оплата труда + налоги |
| dashboard.grossNetContractsGrossedUpEmployer | Gross (net contracts grossed up) + employer taxes + contractor invoices | Bruto (neto līgumi pārrēķināti uz bruto) + darba devēja nodokļi + līgumdarbinieku rēķini | Брутто (договоры нетто пересчитаны в брутто) + налоги работодателя + счета подрядчиков |
| dashboard.earnedVsPaidOut | Earned vs paid out | Nopelnīts un izmaksāts | Заработано и выплачено |
| dashboard.whatThePeriodEarnedAndWhat | What the period earned and what has already been paid out | Ko periodā nopelnīja un kas jau ir izmaksāts | Что заработано за период и что уже выплачено |
| dashboard.revenueByMonth2 | Revenue by month | Ieņēmumi pa mēnešiem | Выручка по месяцам |
| dashboard.recentMonthsAsBars | Recent months as bars | Pēdējie mēneši stabiņos | Последние месяцы столбцами |
| dashboard.cashCardBankTransferWithShares | Cash, card, bank transfer — with shares | Skaidra nauda, karte, pārskaitījums — ar daļām | Наличные, карта, банковский перевод — с долями |
| dashboard.netLossFromRemakesByReason | Net loss from remakes, by reason | Neto zaudējumi no pārtaisījumiem pēc iemesla | Чистый убыток от переделок, по причинам |
| dashboard.debtorsTotal | Debtors total | Debitori kopā | Задолженность всего |
| dashboard.valueOfUnpaidJobsOverAll | Value of unpaid jobs over all time, and how much of it is overdue | Neapmaksāto darbu vērtība par visu laiku un cik no tās ir nokavēts | Стоимость неоплаченных работ за всё время и сколько из неё просрочено |
| dashboard.whoOwes | Who owes | Kas ir parādā | Кто должен |
| dashboard.clientOrPatientUnpaidAmountAnd | Client or patient, unpaid amount and days overdue | Klients vai pacients, neapmaksātā summa un nokavētās dienas | Клиент или пациент, неоплаченная сумма и дни просрочки |
| dashboard.debtAge | Debt age | Parāda vecums | Возраст долга |
| dashboard.overdueAmountsByAgeFromThe | Overdue amounts by age — from the invoice due date, not from today | Nokavētās summas pēc vecuma — no rēķina apmaksas termiņa, nevis no šodienas | Просроченные суммы по возрасту — от срока оплаты счёта, а не от сегодняшнего дня |
| dashboard.pricePerTooth | Price per tooth | Cena par zobu | Цена за зуб |
| dashboard.revenueDividedByTeethBothIncluding | Revenue divided by teeth — both including revisions | Ieņēmumi, dalīti ar zobiem — abi ieskaitot pārtaisījumus | Выручка, делённая на зубы — и то и другое с учётом переделок |
| dashboard.revenueDividedByTheSameUnit | Revenue divided by the same unit count the job counter uses | Ieņēmumi, dalīti ar to pašu vienību skaitu, ko izmanto darbu skaitītājs | Выручка, делённая на то же число единиц, что и в счётчике работ |
| dashboard.rushJobPayoff | Rush job payoff | Steidzamo darbu atdeve | Окупаемость срочных работ |
| dashboard.rushJobsShareOfRevenueCompared | Rush jobs’ share of revenue compared with their share of the job count | Steidzamo darbu daļa ieņēmumos salīdzinājumā ar to daļu darbu skaitā | Доля срочных работ в выручке по сравнению с их долей в количестве работ |
| dashboard.incomeCostLabourMaterialsAndMargin | Income, cost, labour, materials and margin for each work type | Ienākumi, izmaksas, darbaspēks, materiāli un marža katram darba veidam | Доход, расходы, оплата труда, материалы и маржа по каждому типу работы |
| dashboard.lossMakingWorkTypes | Loss-making work types | Zaudējumus nesoši darba veidi | Убыточные типы работ |
| dashboard.typesWithANegativeMarginWorst | Types with a negative margin, worst first — a number nobody goes looking for | Veidi ar negatīvu maržu, sliktākie vispirms — skaitlis, ko neviens nemeklē | Типы с отрицательной маржой, худшие первыми — цифра, которую никто не ищет |
| dashboard.jobsAndRevisionsWithTheSplit | Jobs and revisions, with the split shown | Darbi un pārtaisījumi, ar sadalījumu | Работы и переделки, с разбивкой |
| dashboard.originalAndRevisionSeparately | Original and revision separately | Oriģināli un pārtaisījumi atsevišķi | Первичные и переделки отдельно |
| dashboard.overdue3 | Overdue | Nokavēti | Просрочено |
| dashboard.unfinishedJobsPastTheirDueDate | Unfinished jobs past their due date — as of now | Nepabeigti darbi, kuru termiņš pagājis — uz šo brīdi | Незавершённые работы с прошедшим сроком — на текущий момент |
| dashboard.daysFromReceiptToActualCompletion | Days from receipt to actual completion | Dienas no saņemšanas līdz faktiskai pabeigšanai | Дни от получения до фактического завершения |
| dashboard.shareOfAllJobsThatHad | Share of all jobs that had a revision | Visu darbu daļa, kam bija pārtaisījums | Доля всех работ, у которых была переделка |
| dashboard.inProgressByStage | In progress by stage | Procesā pa posmiem | В работе по этапам |
| dashboard.jobsInProgressRightNowBy | Jobs in progress right now, by stage — as of now, not the period | Darbi procesā tieši tagad, pa posmiem — uz šo brīdi, nevis par periodu | Работы в процессе прямо сейчас, по этапам — на текущий момент, а не за период |
| dashboard.throughputAsALine | Throughput as a line | Caurlaidspēja kā līkne | Пропускная способность линией |
| dashboard.twoReasonsOnOneRevisionBoth | Two reasons on one revision both count — the bars add up to more than the number of revisions | Divi iemesli vienam pārtaisījumam tiek skaitīti abi — stabiņi kopā dod vairāk nekā pārtaisījumu skaits | Две причины у одной переделки учитываются обе — столбцы в сумме больше числа переделок |
| dashboard.whatWeMakeMost | What we make most | Ko izgatavojam visvairāk | Что мы делаем чаще всего |
| dashboard.workTypesByNumberOfJobs | Work types by number of jobs done, with the tooth count — not by revenue | Darba veidi pēc paveikto darbu skaita, ar zobu skaitu — nevis pēc ieņēmumiem | Типы работ по количеству выполненных работ, с числом зубов — не по выручке |
| dashboard.unitsByWorkType | Units by work type | Vienības pēc darba veida | Единицы по типам работ |
| dashboard.howManyCrownsBridgesAndDentures | How many crowns, bridges and dentures were actually made — counted by work item, not by job | Cik kronīšu, tiltu un protēžu patiešām izgatavots — skaitot pēc pozīcijām, nevis darbiem | Сколько коронок, мостов и протезов действительно сделано — по позициям, а не по работам |
| dashboard.countPerMaterial | Count per material | Skaits katram materiālam | Количество по материалам |
| dashboard.machineLoad | Machine load | Iekārtu noslodze | Загрузка машин |
| dashboard.jobsPerPrinter | Jobs per printer | Darbi katram printerim | Работы по принтерам |
| dashboard.jobsTeethEarnedAndPaidOut | Jobs, teeth, earned and paid out per person | Darbi, zobi, nopelnītais un izmaksātais katram cilvēkam | Работы, зубы, заработано и выплачено по людям |
| dashboard.employeeWorkload | Employee workload | Darbinieku noslodze | Нагрузка сотрудников |
| dashboard.jobsAndTeethPerPersonNo | Jobs and teeth per person — no money | Darbi un zobi katram cilvēkam — bez naudas | Работы и зубы по людям — без денег |
| dashboard.dataCoverage | Data coverage | Datu pilnīgums | Полнота данных |
| dashboard.howManyFinishedJobsLackAn | How many finished jobs lack an assignee or a cost price — how far each margin figure can be trusted | Cik pabeigtiem darbiem trūkst izpildītāja vai pašizmaksas — cik lielā mērā var uzticēties katram maržas skaitlim | Скольким завершённым работам не хватает исполнителя или себестоимости — насколько можно доверять каждой цифре маржи |
| dashboard.totalNewReturning | Total, new, returning | Kopā, jauni, atkārtoti | Всего, новые, повторные |
| dashboard.totalNoShowsAverageLength | Total, no-shows, average length | Kopā, neierašanās, vidējais ilgums | Всего, неявки, средняя длительность |
| dashboard.byRevenue | By revenue | Pēc ieņēmumiem | По выручке |
| dashboard.outstandingByAge | Outstanding by age | Nesamaksātais pēc vecuma | Задолженность по возрасту |
| dashboard.unpaidAmountByHowLongIt | Unpaid amount by how long it has been overdue | Neapmaksātā summa pēc tā, cik ilgi tā ir nokavēta | Неоплаченная сумма по длительности просрочки |
| dashboard.averageTimeToPayment | Average time to payment | Vidējais laiks līdz apmaksai | Среднее время до оплаты |
| dashboard.daysFromIssuingAnInvoiceTo | Days from issuing an invoice to the money. Only invoices paid in full in the period | Dienas no rēķina izrakstīšanas līdz naudai. Tikai periodā pilnībā apmaksātie rēķini | Дни от выставления счёта до поступления денег. Только счета, полностью оплаченные за период |
| dashboard.vATInThePeriod | VAT in the period | PVN periodā | НДС за период |
| dashboard.vATOnIssuedInvoicesOwedTo | VAT on issued invoices — owed to the state, not income | PVN izrakstītajos rēķinos — pienākas valstij, nav ienākumi | НДС с выставленных счетов — причитается государству, это не доход |
| dashboard.averageInvoice | Average invoice | Vidējais rēķins | Средний счёт |
| dashboard.averageNetAmountOfInvoicesIssued | Average net amount of invoices issued in the period | Periodā izrakstīto rēķinu vidējā neto summa | Средняя сумма без НДС по счетам, выставленным за период |
| dashboard.profitPerJob | Profit per job | Peļņa uz darbu | Прибыль на работу |
| dashboard.profitDividedByJOBSNotBy | Profit divided by JOBS — not by work items or revisions | Peļņa, dalīta ar DARBIEM — nevis ar pozīcijām vai pārtaisījumiem | Прибыль, делённая на РАБОТЫ — не на позиции и не на переделки |
| dashboard.marginPerTooth | Margin per tooth | Marža uz zobu | Маржа на зуб |
| dashboard.incomeMinusCostDividedByTeeth | Income minus cost, divided by teeth | Ienākumi mīnus izmaksas, dalīti ar zobiem | Доход минус расходы, делённое на зубы |
| dashboard.costPerTooth | Cost per tooth | Izmaksas uz zobu | Расходы на зуб |
| dashboard.totalCostDividedByTeeth | Total cost divided by teeth | Kopējās izmaksas, dalītas ar zobiem | Все расходы, делённые на зубы |
| dashboard.costsAsAShareOfIncome | Costs as a share of income | Izmaksas kā daļa no ienākumiem | Расходы как доля дохода |
| dashboard.labourMaterialsAndOverheadsAsA | Labour, materials and overheads as a percentage of job value | Darbaspēks, materiāli un pieskaitāmās izmaksas procentos no darbu vērtības | Оплата труда, материалы и накладные в процентах от стоимости работ |
| dashboard.incomePerWorkingDay | Income per working day | Ienākumi uz darba dienu | Доход за рабочий день |
| dashboard.revenueDividedByWorkingDaysSo | Revenue divided by working days so far (Mon–Fri) | Ieņēmumi, dalīti ar līdz šim nostrādātajām darba dienām (pirmd.–piektd.) | Выручка, делённая на прошедшие рабочие дни (пн–пт) |
| dashboard.doneOnTime | Done on time | Paveikts laikā | Сделано в срок |
| dashboard.shareOfJobsFinishedByTheir | Share of jobs finished by their due date. Jobs with no due date count for neither side | Darbu daļa, kas pabeigti līdz termiņam. Darbi bez termiņa netiek skaitīti nevienā pusē | Доля работ, завершённых к сроку. Работы без срока не учитываются ни в одну сторону |
| dashboard.turnaroundSpread | Turnaround spread | Izpildes laika izkliede | Разброс сроков выполнения |
| dashboard.median90thPercentileFastestAndSlowest | Median, 90th percentile, fastest and slowest — an average alone hides the tail | Mediāna, 90. procentile, ātrākais un lēnākais — vidējais vien slēpj asti | Медиана, 90-й процентиль, самые быстрые и самые медленные — одно среднее скрывает хвост |
| dashboard.deliveryStatus | Delivery status | Piegādes statuss | Статус доставки |
| dashboard.inTheLabOnTheWay | In the lab, on the way, handed over — finished work is not yet delivered work | Laboratorijā, ceļā, nodots — pabeigts darbs vēl nav piegādāts darbs | В лаборатории, в пути, передано — завершённая работа ещё не значит доставленная |
| dashboard.deliveryTime | Delivery time | Piegādes laiks | Время доставки |
| dashboard.daysFromCompletionToHandover | Days from completion to handover | Dienas no pabeigšanas līdz nodošanai | Дни от завершения до передачи |
| dashboard.loadByWeekday | Load by weekday | Noslodze pa nedēļas dienām | Нагрузка по дням недели |
| dashboard.whichDayWorkArrivesAndWhich | Which day work arrives and which day it is finished | Kurā dienā darbs ienāk un kurā tiek pabeigts | В какой день работа поступает и в какой завершается |
| dashboard.topClients | Top clients | Top klienti | Топ клиентов |
| dashboard.whichPracticeBringsWorkAndMoney | Which practice brings work and money. Jobs without a client are under “Unassigned” | Kura prakse atnes darbu un naudu. Darbi bez klienta ir sadaļā „Nav piešķirts” | Какая практика приносит работу и деньги. Работы без клиента — в «Не назначено» |
| dashboard.clientsInThePeriod | Clients in the period | Klienti periodā | Клиенты за период |
| dashboard.activeAndNew | Active and new | Aktīvie un jaunie | Активные и новые |
| dashboard.dormantClients | Dormant clients | Neaktīvie klienti | Неактивные клиенты |
| dashboard.noOrdersIn90DaysA | No orders in 90 days — a list to ring round | Nav pasūtījumu 90 dienās — saraksts, kam piezvanīt | Нет заказов за 90 дней — список для обзвона |
| dashboard.clientPaymentDiscipline | Client payment discipline | Klientu maksājumu disciplīna | Платёжная дисциплина клиентов |
| dashboard.averageDaysFromInvoiceToPayment | Average days from invoice to payment, per client | Vidējais dienu skaits no rēķina līdz apmaksai katram klientam | Среднее число дней от счёта до оплаты, по клиентам |
| dashboard.teethTotal | Teeth total | Zobi kopā | Всего зубов |
| dashboard.allTimeRemakesIncludedAndHow | All time, remakes included — and how many mouthfuls that makes | Par visu laiku, ieskaitot pārtaisījumus — un cik pilnu muti tas sanāk | За всё время, с переделками — и сколько это полных комплектов зубов |
| dashboard.records | Records | Rekordi | Рекорды |
| dashboard.biggestJobBusiestDayFastestAnd | Biggest job, busiest day, fastest and slowest turnaround | Lielākais darbs, noslogotākā diena, ātrākais un lēnākais izpildes laiks | Самая большая работа, самый загруженный день, самое быстрое и самое медленное выполнение |
| dashboard.longestCleanStreak | Longest clean streak | Garākā sērija bez pārtaisījumiem | Самая длинная серия без переделок |
| dashboard.howManyFinishedJobsInA | How many finished jobs in a row without a single revision | Cik pabeigtu darbu pēc kārtas bez neviena pārtaisījuma | Сколько завершённых работ подряд без единой переделки |
| dashboard.favourites | Favourites | Iecienītākie | Чаще всего |
| dashboard.mostCommonShadeNumberOfMaterials | Most common shade, number of materials, tooth chart coverage, most loyal patient | Biežākais tonis, materiālu skaits, zobu shēmas pārklājums, uzticīgākais pacients | Самый частый цвет, число материалов, охват зубной карты, самый постоянный пациент |
| dashboard.pace | Pace | Temps | Темп |
| dashboard.jobsFinishedAtTheWeekendAnd | Jobs finished at the weekend and the share of rush jobs | Nedēļas nogalē pabeigtie darbi un steidzamo darbu daļa | Работы, завершённые в выходные, и доля срочных работ |
| dashboard.howLongWeVeBeenAt | How long we’ve been at it | Cik ilgi jau to darām | Сколько мы уже работаем |
| dashboard.fromTheFirstJobToToday | From the first job to today | No pirmā darba līdz šodienai | С первой работы до сегодня |
| dashboard.gauge | Gauge: {label} | Mērītājs: {label} | Шкала: {label} |
| dashboard.jobPricesMinusAllCosts | Job prices minus all costs | Darbu cenas mīnus visas izmaksas | Цены работ минус все расходы |
| dashboard.profitMargin | Profit margin | Peļņas norma | Рентабельность |
| dashboard.profitAsAPercentageOfIncome | Profit as a percentage of income | Peļņa procentos no ienākumiem | Прибыль в процентах от дохода |
| dashboard.jobPricesPlusRevisionCharges | Job prices plus revision charges | Darbu cenas plus maksa par pārtaisījumiem | Цены работ плюс плата за переделки |
| dashboard.moneyFromInvoicesThatActuallyReached | Money from invoices that actually reached the account | Nauda no rēķiniem, kas patiešām nonākusi kontā | Деньги по счетам, которые реально поступили на банковский счёт |
| dashboard.totalOwed | Total owed | Parādā kopā | Общий долг |
| dashboard.unpaidInvoicesAllTimeNotJust | Unpaid invoices, all time — not just the selected period | Neapmaksātie rēķini par visu laiku — ne tikai izvēlētajā periodā | Неоплаченные счета за всё время — не только за выбранный период |
| dashboard.doneOnTime2 | Done on time | Paveikts laikā | Сделано в срок |
| dashboard.shareOfJobsFinishedByTheir2 | Share of jobs finished by their due date | Darbu daļa, kas pabeigti līdz termiņam | Доля работ, завершённых к сроку |
| dashboard.turnaroundMedian | Turnaround (median) | Izpildes laiks (mediāna) | Срок выполнения (медиана) |
| dashboard.medianDaysFromArrivalToCompletion | Median days from arrival to completion | Dienu mediāna no saņemšanas līdz pabeigšanai | Медиана дней от поступления до завершения |
| dashboard.finishedJobs | Finished jobs | Pabeigtie darbi | Завершённые работы |
| dashboard.numberOfJobsInTheSelected | Number of jobs in the selected period | Darbu skaits izvēlētajā periodā | Количество работ за выбранный период |
| dashboard.teeth2 | Teeth | Zobi | Зубы |
| dashboard.teethProducedInTheSelectedPeriod | Teeth produced in the selected period | Izvēlētajā periodā izgatavotie zobi | Зубы, изготовленные за выбранный период |
| dashboard.profitDividedByTheNumberOf | Profit divided by the number of jobs | Peļņa, dalīta ar darbu skaitu | Прибыль, делённая на число работ |
| dashboard.incomeMinusCostPerTooth | Income minus cost, per tooth | Ienākumi mīnus izmaksas uz zobu | Доход минус расходы, на зуб |
| dashboard.d3 | {value} d | {value} d. | {value} дн. |
| dashboard.manager | Manager | Vadītājs | Руководитель |
| dashboard.areWeMakingMoneyAndIs | Are we making money, and is the work moving | Vai pelnām un vai darbs virzās | Зарабатываем ли мы и движется ли работа |
| dashboard.financeManager | Finance manager | Finanšu vadītājs | Финансовый менеджер |
| dashboard.whereTheMoneyIsAndWhere | Where the money is and where it leaks | Kur ir nauda un kur tā aizplūst | Где деньги и где они утекают |
| dashboard.productionManager | Production manager | Ražošanas vadītājs | Руководитель производства |
| dashboard.isTheBenchKeepingUp | Is the bench keeping up | Vai darbnīca tiek līdzi | Успевает ли производство |
| dashboard.technician | Technician | Zobu tehniķis | Техник |
| dashboard.myWorkNoMoney | My work — no money | Mans darbs — bez naudas | Моя работа — без денег |
| dashboard.fun | Fun | Izklaide | Для интереса |
| dashboard.numbersNobodyChangesAnyPlansOver | Numbers nobody changes any plans over | Skaitļi, kuru dēļ neviens nemaina plānus | Цифры, из-за которых никто не меняет планы |
| dashboard.theOldProductionTab | The old Production tab | Vecā cilne Ražošana | Старая вкладка «Производство» |
| dashboard.theOldFinanceTab | The old Finance tab | Vecā cilne Finanses | Старая вкладка «Финансы» |
| dashboard.noData4 | No data. | Nav datu. | Нет данных. |
| dashboard.margin3 | Margin {profitPct} | Marža {profitPct} | Маржа {profitPct} |
| dashboard.noOverheadsEnteredThisIsMargin | No overheads entered — this is margin, not profit. Settings → Prices → Overheads. | Pieskaitāmās izmaksas nav ievadītas — tā ir marža, nevis peļņa. Iestatījumi → Cenas → Pieskaitāmās izmaksas. | Накладные расходы не введены — это маржа, а не прибыль. Настройки → Цены → Накладные расходы. |
| dashboard.grossMargin | Gross margin | Bruto marža | Валовая маржа |
| dashboard.ofInvoicedNetMargin | {grossMarginPct} of invoiced · net margin {netMargin} ({netMarginPct}) | {grossMarginPct} no izrakstītā · neto marža {netMargin} ({netMarginPct}) | {grossMarginPct} от выставленного · чистая маржа {netMargin} ({netMarginPct}) |
| dashboard.overdue4 | {overdue} overdue | {overdue} nokavēts | {overdue} просрочено |
| dashboard.issuedInvoicesOnlyWorkWithoutAn | Issued invoices only. Work without an invoice is under “Not invoiced”. | Tikai izrakstītie rēķini. Darbs bez rēķina ir sadaļā „Nav rēķina”. | Только выставленные счета. Работа без счёта — в «Без счёта». |
| dashboard.finishedWithoutAnInvoiceJobJobs2 | `({ ctx }: Params) => `${ctx.fin.unbilledJobs} finished ${ctx.fin.unbilledJobs === 1 ? 'job' : 'jobs'} without an invoice`` | `({ ctx }: Params) => `${count(ctx.fin.unbilledJobs, 'pabeigts darbs', 'pabeigti darbi')} bez rēķina`` | `({ ctx }: Params) => `${ctx.fin.unbilledJobs} ${ruPlural(ctx.fin.unbilledJobs, 'завершённая работа', 'завершённые работы', 'завершённых работ')} без счёта`` |
| dashboard.gross2 | Gross {labourEmployeeGross} | Bruto {labourEmployeeGross} | Брутто {labourEmployeeGross} |
| dashboard.taxes2 | Taxes {employerTax} | Nodokļi {employerTax} | Налоги {employerTax} |
| dashboard.contractorInvoices2 | Contractor invoices {labourContractor} | Līgumdarbinieku rēķini {labourContractor} | Счета подрядчиков {labourContractor} |
| dashboard.paidOutUnpaid | Paid out {labourPaid} · unpaid {eur} | Izmaksāts {labourPaid} · neizmaksāts {eur} | Выплачено {labourPaid} · не выплачено {eur} |
| dashboard.howTheMoneyActuallyComesIn | How the money actually comes in | Kā nauda patiešām ienāk | Как деньги на самом деле поступают |
| dashboard.totalNetLoss | Total net loss {revisionLossTotal} | Neto zaudējumi kopā {revisionLossTotal} | Чистый убыток всего {revisionLossTotal} |
| dashboard.nobodyOwesAnythingAllTime | Nobody owes anything · all time | Neviens nav neko parādā · par visu laiku | Никто ничего не должен · за всё время |
| dashboard.overdueAllTimeDebtorDebtors | `({ ctx, eur }: Params) => `${ctx.debt.count} ${ctx.debt.count === 1 ? 'debtor' : 'debtors'} · overdue ${eur(ctx.debt.overdue)} · all time`` | `({ ctx, eur }: Params) => `${count(ctx.debt.count, 'parādnieks', 'parādnieki')} · nokavēts ${eur(ctx.debt.overdue)} · par visu laiku`` | `({ ctx, eur }: Params) => `${ctx.debt.count} ${ruPlural(ctx.debt.count, 'должник', 'должника', 'должников')} · просрочено ${eur(ctx.debt.overdue)} · за всё время`` |
| dashboard.allTimeNotInvoicedIsNot | All time · {uninvoiced} not invoiced is not overdue — no invoice has been sent | Par visu laiku · {uninvoiced} bez rēķina nav nokavēts — rēķins nav nosūtīts | За всё время · {uninvoiced} без счёта не считается просрочкой — счёт не отправлен |
| dashboard.noJobIsUnpaid | No job is unpaid. | Nav neapmaksātu darbu. | Неоплаченных работ нет. |
| dashboard.dOverdue |  · {daysLate} d overdue |  · nokavēts {daysLate} d. |  · просрочено на {daysLate} дн. |
| dashboard.partlyPaid |  · partly paid |  · daļēji apmaksāts |  · частично оплачено |
| dashboard.fromTheInvoiceDueDateNot | From the invoice due date, not the job date | No rēķina apmaksas termiņa, nevis no darba datuma | От срока оплаты счёта, а не от даты работы |
| dashboard.noSentInvoiceIsOverdue | No sent invoice is overdue. | Neviens nosūtīts rēķins nav nokavēts. | Просроченных отправленных счетов нет. |
| dashboard.toothTeeth3 | `({ ctx, teethSplitLabel }: Params) => `${ctx.m.hambad} ${ctx.m.hambad === 1 ? 'tooth' : 'teeth'} · ${teethSplitLabel(ctx.m)}`` | `({ ctx, teethSplitLabel }: Params) => `${count(ctx.m.hambad, 'zobs', 'zobi')} · ${teethSplitLabel(ctx.m)}`` | `({ ctx, teethSplitLabel }: Params) => `${ctx.m.hambad} ${ruPlural(ctx.m.hambad, 'зуб', 'зуба', 'зубов')} · ${teethSplitLabel(ctx.m)}`` |
| dashboard.jobJobs3 | `({ ctx }: Params) => `${ctx.stats.kiirtooJobs.length} ${ctx.stats.kiirtooJobs.length === 1 ? 'job' : 'jobs'}`` | `({ ctx }: Params) => count(ctx.stats.kiirtooJobs.length, 'darbs', 'darbi')` | `({ ctx }: Params) => `${ctx.stats.kiirtooJobs.length} ${ruPlural(ctx.stats.kiirtooJobs.length, 'работа', 'работы', 'работ')}`` |
| dashboard.ofRevenue2 | {kiirtooRevenue} · {pct} of revenue | {kiirtooRevenue} · {pct} no ieņēmumiem | {kiirtooRevenue} · {pct} выручки |
| dashboard.revenue3 | {kiirtooRevenue} revenue | {kiirtooRevenue} ieņēmumi | {kiirtooRevenue} выручки |
| dashboard.theUnitIsTheWorkItem | The unit is the work item, not the job: a case with several types counts in each | Vienība ir darba pozīcija, nevis darbs: gadījums ar vairākiem veidiem tiek skaitīts katrā no tiem | Единица — позиция, а не работа: работа с несколькими типами учитывается в каждом |
| dashboard.noFinishedJobs | No finished jobs. | Nav pabeigtu darbu. | Нет завершённых работ. |
| dashboard.aTypeCanShowALoss | A type can show a loss simply because its work has not been invoiced | Veids var uzrādīt zaudējumus vienkārši tāpēc, ka par tā darbu vēl nav izrakstīts rēķins | Тип может показывать убыток просто потому, что на его работы ещё не выставлен счёт |
| dashboard.noWorkTypeHasANegative | No work type has a negative margin. | Nevienam darba veidam nav negatīvas maržas. | Ни у одного типа работы нет отрицательной маржи. |
| dashboard.allTime | all time | par visu laiku | за всё время |
| dashboard.unfinishedPastDueDate | unfinished, past due date | nepabeigti, termiņš pagājis | не завершено, срок прошёл |
| dashboard.rightNow | right now | tieši tagad | прямо сейчас |
| dashboard.ofJobJobs | `({ ctx }: Params) => `${ctx.stats.withRevision.length} of ${ctx.stats.filtered.length} ${ctx.stats.filtered.length === 1 ? 'job' : 'jobs'}`` | `({ ctx }: Params) => `${ctx.stats.withRevision.length} no ${count(ctx.stats.filtered.length, 'darba', 'darbiem')}`` | `({ ctx }: Params) => `${ctx.stats.withRevision.length} из ${ctx.stats.filtered.length} ${ruPlural(ctx.stats.filtered.length, 'работы', 'работ', 'работ')}`` |
| dashboard.currentStateNotAFigureFor | Current state, not a figure for the period | Pašreizējais stāvoklis, nevis rādītājs par periodu | Текущее состояние, а не показатель за период |
| dashboard.noJobsInProgress | No jobs in progress. | Nav darbu procesā. | Нет работ в процессе. |
| dashboard.aRevisionWithTwoReasonsCounts | A revision with two reasons counts in both — the bars add up to more than the number of revisions | Pārtaisījums ar diviem iemesliem tiek skaitīts abos — stabiņi kopā dod vairāk nekā pārtaisījumu skaits | Переделка с двумя причинами учитывается в обеих — столбцы в сумме больше числа переделок |
| dashboard.numberOfJobsPerTypeIn | Number of jobs per type, in the period | Darbu skaits katram veidam periodā | Количество работ по типам за период |
| dashboard.jobJobsToothTeeth | `({ type }: Params) => `${type.count} ${type.count === 1 ? 'job' : 'jobs'} · ${type.teeth} ${type.teeth === 1 ? 'tooth' : 'teeth'}`` | `({ type }: Params) => `${count(type.count, 'darbs', 'darbi')} · ${count(type.teeth, 'zobs', 'zobi')}`` | `({ type }: Params) => `${type.count} ${ruPlural(type.count, 'работа', 'работы', 'работ')} · ${type.teeth} ${ruPlural(type.teeth, 'зуб', 'зуба', 'зубов')}`` |
| dashboard.teethByWorkItemNotBy | Teeth by work item, not by job | Zobi pēc darba pozīcijas, nevis pēc darba | Зубы по позициям, а не по работам |
| dashboard.pcsToothTeeth | `({ type }: Params) => `${type.teeth} ${type.teeth === 1 ? 'tooth' : 'teeth'} · ${type.items} pcs`` | `({ type }: Params) => `${count(type.teeth, 'zobs', 'zobi')} · ${type.items} gab.`` | `({ type }: Params) => `${type.teeth} ${ruPlural(type.teeth, 'зуб', 'зуба', 'зубов')} · ${type.items} шт.`` |
| dashboard.remadeTeethAreNotIncludedHere | Remade teeth are not included here: | Pārtaisītie zobi šeit nav iekļauti: | Переделанные зубы здесь не учтены: |
| dashboard.remadeCouldNotBeLinkedTo | `({ unplacedRedone }: Params) => `${unplacedRedone} remade ${unplacedRedone === 1 ? 'tooth' : 'teeth'} could not be linked to a type (the revision names no teeth).`` | `({ unplacedRedone }: Params) => `${count(unplacedRedone, 'pārtaisītu zobu', 'pārtaisītus zobus')} nevarēja piesaistīt veidam (pārtaisījumā nav norādīti zobi).`` | `({ unplacedRedone }: Params) => `${unplacedRedone} ${ruPlural(unplacedRedone, 'переделанный зуб не удалось', 'переделанных зуба не удалось', 'переделанных зубов не удалось')} связать с типом (в переделке не указаны зубы).`` |
| dashboard.noMaterialsRecorded | No materials recorded. | Nav reģistrētu materiālu. | Материалы не записаны. |
| dashboard.noMachinesRecorded | No machines recorded | Nav reģistrētu iekārtu | Машины не записаны |
| dashboard.earnedIsWhatThisPeriodEarned | Earned is what this period earned, whether or not it has been paid out yet | Nopelnīts ir tas, ko šis periods nopelnīja, neatkarīgi no tā, vai tas jau izmaksāts | Заработано — это то, что заработано за этот период, выплачено это уже или нет |
| dashboard.gross3 | Gross | Bruto | Брутто |
| dashboard.jobsAndTeethPerPerson | Jobs and teeth per person | Darbi un zobi katram cilvēkam | Работы и зубы по людям |
| dashboard.jobJobs4 | `({ w }: Params) => `${w.name} · ${w.jobs} ${w.jobs === 1 ? 'job' : 'jobs'}`` | `({ w }: Params) => `${w.name} · ${count(w.jobs, 'darbs', 'darbi')}`` | `({ w }: Params) => `${w.name} · ${w.jobs} ${ruPlural(w.jobs, 'работа', 'работы', 'работ')}`` |
| dashboard.toothTeeth4 | `({ w }: Params) => `${w.teeth} ${w.teeth === 1 ? 'tooth' : 'teeth'}`` | `({ w }: Params) => count(w.teeth, 'zobs', 'zobi')` | `({ w }: Params) => `${w.teeth} ${ruPlural(w.teeth, 'зуб', 'зуба', 'зубов')}`` |
| dashboard.jobsHaveAnAssigneeCostPrice | jobs have an assignee · cost price {covered}/{total} | darbiem ir izpildītājs · pašizmaksa {covered}/{total} | работ с исполнителем · себестоимость {covered}/{total} |
| dashboard.newReturning | {newPatients} new · {repeatPatients} returning | {newPatients} jauni · {repeatPatients} atkārtoti | {newPatients} новых · {repeatPatients} повторных |
| dashboard.noShowsMin | No-shows {noShowRate} · Ø {avgKestus} min | Neierašanās {noShowRate} · Ø {avgKestus} min | Неявки {noShowRate} · Ø {avgKestus} мин |
| dashboard.overdueNotYetDue | Overdue {agingTotal} · not yet due {notDue} | Nokavēts {agingTotal} · termiņš vēl nav pienācis {notDue} | Просрочено {agingTotal} · срок ещё не наступил {notDue} |
| dashboard.noInvoiceIsOverdue | No invoice is overdue. | Neviens rēķins nav nokavēts. | Просроченных счетов нет. |
| dashboard.invoiceInvoices | `({ b }: Params) => `${b.label} · ${b.count} ${b.count === 1 ? 'invoice' : 'invoices'}`` | `({ b }: Params) => `${b.label} · ${count(b.count, 'rēķins', 'rēķini')}`` | `({ b }: Params) => `${b.label} · ${b.count} ${ruPlural(b.count, 'счёт', 'счёта', 'счетов')}`` |
| dashboard.d4 | {daysToPay} d | {daysToPay} d. | {daysToPay} дн. |
| dashboard.noInvoiceWasPaidInFull | No invoice was paid in full in the period | Periodā neviens rēķins netika apmaksāts pilnībā | За период ни один счёт не оплачен полностью |
| dashboard.basedOnInvoiceToMoneyInvoice | `({ ctx }: Params) => `Based on ${ctx.invoices.daysToPaySample} ${ctx.invoices.daysToPaySample === 1 ? 'invoice' : 'invoices'} · invoice to money`` | `({ ctx }: Params) => `Pēc ${count(ctx.invoices.daysToPaySample, 'rēķina', 'rēķiniem')} · no rēķina līdz naudai`` | `({ ctx }: Params) => `По ${ctx.invoices.daysToPaySample} ${ruPlural(ctx.invoices.daysToPaySample, 'счёту', 'счетам', 'счетам')} · от счёта до денег`` |
| dashboard.onIssuedInvoicesOwedToThe | on issued invoices — owed to the state, not income | izrakstītajos rēķinos — pienākas valstij, nav ienākumi | с выставленных счетов — причитается государству, это не доход |
| dashboard.totalInvoiceInvoices | `({ ctx, eur }: Params) => `${ctx.invoices.issuedCount} ${ctx.invoices.issuedCount === 1 ? 'invoice' : 'invoices'} · ${eur(ctx.invoices.issued)} total`` | `({ ctx, eur }: Params) => `${count(ctx.invoices.issuedCount, 'rēķins', 'rēķini')} · kopā ${eur(ctx.invoices.issued)}`` | `({ ctx, eur }: Params) => `${ctx.invoices.issuedCount} ${ruPlural(ctx.invoices.issuedCount, 'счёт', 'счёта', 'счетов')} · всего ${eur(ctx.invoices.issued)}`` |
| dashboard.revisionsAreNotSeparateJobsJob | `({ ctx }: Params) => `${ctx.m.tood} ${ctx.m.tood === 1 ? 'job' : 'jobs'} · revisions are not separate jobs`` | `({ ctx }: Params) => `${count(ctx.m.tood, 'darbs', 'darbi')} · pārtaisījumi nav atsevišķi darbi`` | `({ ctx }: Params) => `${ctx.m.tood} ${ruPlural(ctx.m.tood, 'работа', 'работы', 'работ')} · переделки не считаются отдельными работами`` |
| dashboard.incomeCost | Income {revenuePerTooth} − cost {costPerTooth} | Ienākumi {revenuePerTooth} − izmaksas {costPerTooth} | Доход {revenuePerTooth} − расходы {costPerTooth} |
| dashboard.toothTeeth5 | `({ ctx }: Params) => `${ctx.m.hambad} ${ctx.m.hambad === 1 ? 'tooth' : 'teeth'}`` | `({ ctx }: Params) => count(ctx.m.hambad, 'zobs', 'zobi')` | `({ ctx }: Params) => `${ctx.m.hambad} ${ruPlural(ctx.m.hambad, 'зуб', 'зуба', 'зубов')}`` |
| dashboard.ofJobValueNotOfInvoiced | Of job value, not of invoiced | No darbu vērtības, nevis no izrakstītā | От стоимости работ, а не от выставленного |
| dashboard.theRestIsMarginTheMaterial | The rest is margin. The material share assumes cost prices have been entered — {covered}/{total} jobs have them. | Pārējais ir marža. Materiālu daļa pieņem, ka pašizmaksas ir ievadītas — tās ir {covered}/{total} darbiem. | Остальное — маржа. Доля материалов предполагает, что себестоимость введена — она есть у {covered}/{total} работ. |
| dashboard.workingSoFarMonFriDay | `({ ctx }: Params) => `${ctx.unit.workingDays} working ${ctx.unit.workingDays === 1 ? 'day' : 'days'} so far (Mon–Fri)`` | `({ ctx }: Params) => `${count(ctx.unit.workingDays, 'darba diena', 'darba dienas')} līdz šim (pirmd.–piektd.)`` | `({ ctx }: Params) => `${ctx.unit.workingDays} ${ruPlural(ctx.unit.workingDays, 'рабочий день', 'рабочих дня', 'рабочих дней')} на данный момент (пн–пт)`` |
| dashboard.noFinishedJobHasADue | No finished job has a due date | Nevienam pabeigtam darbam nav termiņa | Ни у одной завершённой работы нет срока |
| dashboard.onTimeLateD | `({ ctx }: Params) => `${ctx.onTime.onTime} on time · ${ctx.onTime.late} late${ ctx.onTime.averageDaysLate ? ` (Ø ${ctx.onTime.averageDaysLate} d)` : '' }`` | `({ ctx }: Params) => `${ctx.onTime.onTime} laikā · ${ctx.onTime.late} nokavēti${ctx.onTime.averageDaysLate ? ` (Ø ${ctx.onTime.averageDaysLate} d.)` : ''}`` | `({ ctx }: Params) => `${ctx.onTime.onTime} в срок · ${ctx.onTime.late} с опозданием${ctx.onTime.averageDaysLate ? ` (Ø ${ctx.onTime.averageDaysLate} дн.)` : ''}`` |
| dashboard.jobsHaveADueDate | jobs have a due date | darbiem ir termiņš | работ со сроком |
| dashboard.anAverageAloneHidesTheTail | An average alone hides the tail — the median and 90th percentile do not | Vidējais vien slēpj asti — mediāna un 90. procentile to neslēpj | Одно среднее скрывает хвост — медиана и 90-й процентиль нет |
| dashboard.median | Median | Mediāna | Медиана |
| dashboard.d5 | {median} d | {median} d. | {median} дн. |
| dashboard.average | Average | Vidēji | Среднее |
| dashboard.d6 | {average} d | {average} d. | {average} дн. |
| dashboard.n9JobsIn10FasterThan | 9 jobs in 10 faster than | 9 darbi no 10 ātrāk nekā | 9 работ из 10 быстрее, чем |
| dashboard.d7 | {p90} d | {p90} d. | {p90} дн. |
| dashboard.fastest | Fastest | Ātrākais | Самая быстрая |
| dashboard.d8 | {days} d · {label} | {days} d. · {label} | {days} дн. · {label} |
| dashboard.slowest | Slowest | Lēnākais | Самая медленная |
| dashboard.finishedNoCompletionDateJobHas | `({ ctx }: Params) => `${ctx.turnaround.coverage.missing} finished ${ctx.turnaround.coverage.missing === 1 ? 'job has' : 'jobs have'} no completion date.`` | `({ ctx }: Params) => `${count(ctx.turnaround.coverage.missing, 'pabeigtam darbam', 'pabeigtiem darbiem')} nav pabeigšanas datuma.`` | `({ ctx }: Params) => `${ctx.turnaround.coverage.missing} ${ruPlural(ctx.turnaround.coverage.missing, 'завершённая работа не имеет', 'завершённые работы не имеют', 'завершённых работ не имеют')} даты завершения.`` |
| dashboard.d9 | {averageLagDays} d | {averageLagDays} d. | {averageLagDays} дн. |
| dashboard.fromCompletionToHandover | from completion to handover | no pabeigšanas līdz nodošanai | от завершения до передачи |
| dashboard.jobsArrivedAndFinished | Jobs arrived and finished | Saņemtie un pabeigtie darbi | Поступившие и завершённые работы |
| dashboard.arrived | Arrived | Saņemti | Поступило |
| dashboard.finished | Finished | Pabeigti | Завершено |
| dashboard.byJobValue | By job value | Pēc darba vērtības | По стоимости работ |
| dashboard.jobJobs5 | `({ r }: Params) => `${r.name} · ${r.jobs} ${r.jobs === 1 ? 'job' : 'jobs'}`` | `({ r }: Params) => `${r.name} · ${count(r.jobs, 'darbs', 'darbi')}`` | `({ r }: Params) => `${r.name} · ${r.jobs} ${ruPlural(r.jobs, 'работа', 'работы', 'работ')}`` |
| dashboard.newDormant | {added} new · {dormantCount} dormant | {added} jauni · {dormantCount} neaktīvi | {added} новых · {dormantCount} неактивных |
| dashboard.noOrdersIn90Days | No orders in 90 days | Nav pasūtījumu 90 dienās | Нет заказов за 90 дней |
| dashboard.everyClientHasOrderedInThe | Every client has ordered in the last 90 days. | Katrs klients ir pasūtījis pēdējo 90 dienu laikā. | Каждый клиент делал заказ за последние 90 дней. |
| dashboard.neverOrdered | never ordered | nekad nav pasūtījis | ни разу не заказывал |
| dashboard.averageDaysFromInvoiceToPayment2 | Average days from invoice to payment | Vidēji dienas no rēķina līdz apmaksai | Среднее число дней от счёта до оплаты |
| dashboard.noInvoiceHasBeenPaidIn | No invoice has been paid in full yet. | Neviens rēķins vēl nav apmaksāts pilnībā. | Ни один счёт ещё не оплачен полностью. |
| dashboard.fullTeethPerJobMouthMouths | `({ ctx }: Params) => `≈ ${ctx.fun.mouthsAllTime} full ${ctx.fun.mouthsAllTime === 1 ? 'mouth' : 'mouths'} · Ø ${ctx.fun.teethPerJob ?? '—'} teeth per job`` | `({ ctx }: Params) => `≈ ${ctx.fun.mouthsAllTime} ${one(ctx.fun.mouthsAllTime) ? 'pilna mute' : 'pilnas mutes'} · Ø ${ctx.fun.teethPerJob ?? '—'} zobi uz darbu`` | `({ ctx }: Params) => `≈ ${ctx.fun.mouthsAllTime} ${ruPlural(ctx.fun.mouthsAllTime, 'полный комплект зубов', 'полных комплекта зубов', 'полных комплектов зубов')} · Ø ${ctx.fun.teethPerJob ?? '—'} зубов на работу`` |
| dashboard.allTime2 | All time | Visu laiku | За всё время |
| dashboard.biggestJob | Biggest job | Lielākais darbs | Самая большая работа |
| dashboard.toothTeeth6 | `({ ctx }: Params) => `${ctx.fun.biggestJob.value} ${ctx.fun.biggestJob.value === 1 ? 'tooth' : 'teeth'} · ${ctx.fun.biggestJob.label}`` | `({ ctx }: Params) => `${count(ctx.fun.biggestJob.value, 'zobs', 'zobi')} · ${ctx.fun.biggestJob.label}`` | `({ ctx }: Params) => `${ctx.fun.biggestJob.value} ${ruPlural(ctx.fun.biggestJob.value, 'зуб', 'зуба', 'зубов')} · ${ctx.fun.biggestJob.label}`` |
| dashboard.busiestDay | Busiest day | Noslogotākā diena | Самый загруженный день |
| dashboard.toothTeeth7 | `({ ctx }: Params) => `${ctx.fun.busiestDay.value} ${ctx.fun.busiestDay.value === 1 ? 'tooth' : 'teeth'} · ${ctx.fun.busiestDay.label}`` | `({ ctx }: Params) => `${count(ctx.fun.busiestDay.value, 'zobs', 'zobi')} · ${ctx.fun.busiestDay.label}`` | `({ ctx }: Params) => `${ctx.fun.busiestDay.value} ${ruPlural(ctx.fun.busiestDay.value, 'зуб', 'зуба', 'зубов')} · ${ctx.fun.busiestDay.label}`` |
| dashboard.fastestJobPeriod | Fastest job (period) | Ātrākais darbs (periodā) | Самая быстрая работа (период) |
| dashboard.d10 | {days} d | {days} d. | {days} дн. |
| dashboard.slowestJobPeriod | Slowest job (period) | Lēnākais darbs (periodā) | Самая медленная работа (период) |
| dashboard.finishedJobsInARowWithout | finished jobs in a row without a single revision | pabeigti darbi pēc kārtas bez neviena pārtaisījuma | завершённых работ подряд без единой переделки |
| dashboard.mostCommonShade | Most common shade | Biežākais tonis | Самый частый цвет |
| dashboard.differentMaterials | Different materials | Dažādi materiāli | Разных материалов |
| dashboard.toothChartCoverage | Tooth chart coverage | Zobu kartes pārklājums | Охват зубной карты |
| dashboard.n32Positions | {toothMapCoverage}/32 positions | {toothMapCoverage}/32 pozīcijas | {toothMapCoverage}/32 позиций |
| dashboard.mostLoyalPatient | Most loyal patient | Uzticīgākais pacients | Самый постоянный пациент |
| dashboard.jobJobs6 | `({ ctx }: Params) => `${ctx.fun.loyalPatient.value} ${ctx.fun.loyalPatient.value === 1 ? 'job' : 'jobs'}`` | `({ ctx }: Params) => `${count(ctx.fun.loyalPatient.value, 'darbs', 'darbi')}`` | `({ ctx }: Params) => `${ctx.fun.loyalPatient.value} ${ruPlural(ctx.fun.loyalPatient.value, 'работа', 'работы', 'работ')}`` |
| dashboard.mostCommonRevisionReason | Most common revision reason | Biežākais pārtaisījuma iemesls | Самая частая причина переделки |
| dashboard.atWeekends | {weekendJobs} at weekends | {weekendJobs} brīvdienās | {weekendJobs} в выходные |
| dashboard.rushJobsOfAllJobs | Rush jobs {rushPct} of all jobs | Steidzami darbi: {rushPct} no visiem darbiem | Срочные работы — {rushPct} всех работ |
| dashboard.d11 | {daysInBusiness} d | {daysInBusiness} d. | {daysInBusiness} дн. |
| dashboard.firstJob | First job {firstJobDate} | Pirmais darbs {firstJobDate} | Первая работа {firstJobDate} |
| dashboard.noJobsYet | No jobs yet | Vēl nav darbu | Работ пока нет |
| dashboard.unassigned | Unassigned | Nav piešķirts | Не назначено |
| dashboard.unknown2 | Unknown | Nezināms | Неизвестно |
| dashboard.other | Other | Cits | Другое |
| dashboard.unspecified | Unspecified | Nav norādīts | Не указано |
| dashboard.contributions | contributions {employerTax} € | sociālās iemaksas {employerTax} € | отчисления {employerTax} € |
| dashboard.invoicesCouldNotLoad | Invoices could not be loaded, so the money figures may be incomplete. | Rēķinus neizdevās ielādēt, tāpēc naudas rādītāji var būt nepilnīgi. | Не удалось загрузить счета, поэтому денежные показатели могут быть неполными. |

### 4.31. Database setup (`dbSetup.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| dbSetup.hint | Database updates can come from Wivo's signed list, each installed only when you approve it. This clinic's database was set up before that, so set it up once: Wivo checks that the database is exactly as expected and records it, changing nothing else. | Datubāzes atjauninājumi var nākt no Wivo parakstītā saraksta, un katrs tiek instalēts tikai pēc jūsu apstiprinājuma. Šīs klīnikas datubāze tika izveidota agrāk, tāpēc iestatiet to vienreiz: Wivo pārbauda, vai datubāze ir tieši tāda, kā sagaidīts, un to ieraksta, neko citu nemainot. |  |
| dbSetup.button | Set up database updates | Iestatīt datubāzes atjauninājumus |  |
| dbSetup.title | Set up database updates | Iestatīt datubāzes atjauninājumus |  |
| dbSetup.explanation | Wivo checks its signed list, then checks that this database is exactly as expected, and records it. Nothing else in the database changes. Enter a code to confirm it is you. | Wivo pārbauda savu parakstīto sarakstu, tad pārbauda, vai šī datubāze ir tieši tāda, kā sagaidīts, un to ieraksta. Nekas cits datubāzē nemainās. Ievadiet kodu, lai apstiprinātu, ka tas esat jūs. |  |
| dbSetup.done | Database updates are set up (version {version}). New ones appear here when Wivo publishes them. | Datubāzes atjauninājumi ir iestatīti (versija {version}). Jauni parādīsies šeit, kad Wivo tos publicēs. |  |
| dbSetup.notDone | Database updates weren't set up. | Datubāzes atjauninājumi netika iestatīti. |  |

### 4.32. Deadlines (`deadlines.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| deadlines.unspecifiedJob | Unspecified job | Nenorādīts darbs | Работа не указана |
| deadlines.revision | Revision {value}: {job} | Pārtaisījums {value}: {job} | Переделка {value}: {job} |

### 4.33. Debtors (`debtors.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| debtors.unknownClient | Unknown client | Nezināms klients | Неизвестный клиент |
| debtors.unnamed | Unnamed | Bez nosaukuma | Без имени |

### 4.34. Deleted jobs (`deletedJobs.*`, 11)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| deletedJobs.restore | Restore | Atjaunot | Восстановить |
| deletedJobs.deletedBy | deleted by {who}, {when} | dzēsa {who}, {when} | удалил(а) {who}, {when} |
| deletedJobs.none | No deleted jobs. | Nav dzēstu darbu. | Удалённых работ нет. |
| deletedJobs.intro | Deleting a job only hides it: the job, its files and revisions stay and can be restored here. Sharing with a partner ended when it was deleted and does not come back with it. | Darba dzēšana to tikai paslēpj: darbs, tā faili un versijas paliek, un tos var atjaunot šeit. Kopīgošana ar partneri beidzās, kad darbs tika dzēsts, un līdz ar atjaunošanu tā neatgriežas. | Удаление работы только скрывает её: работа, её файлы и версии остаются, и их можно восстановить здесь. Общий доступ с партнёром прекратился при удалении и не возвращается вместе с работой. |
| deletedJobs.deletedJobs | Deleted jobs | Dzēstie darbi | Удалённые работы |
| deletedJobs.fromOrder | Order from {client} | Pasūtījums no {client} |  |
| deletedJobs.purge | Delete for good | Dzēst neatgriezeniski |  |
| deletedJobs.purgeAsk | Type {code} to delete it for good: | Ierakstiet {code}, lai to dzēstu neatgriezeniski: |  |
| deletedJobs.purgeConfirm | Delete for good | Dzēst neatgriezeniski |  |
| deletedJobs.showOlder | Show older than 30 days ({n}) | Rādīt vecākus par 30 dienām ({n}) |  |
| deletedJobs.showRecent | Show the last 30 days | Rādīt pēdējās 30 dienas |  |

### 4.35. Deleting a job (`jobDelete.*`, 16)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobDelete.title | Delete job {code}? | Dzēst darbu {code}? |  |
| jobDelete.checking | Checking what this job is tied to… | Pārbauda, ar ko šis darbs ir saistīts… |  |
| jobDelete.tiedTo | Tied to this job: | Ar šo darbu saistīts: |  |
| jobDelete.tiedOrder | an order from {client} ({ref}) | pasūtījums no {client} ({ref}) |  |
| jobDelete.tiedInvoices | invoice lines: {n} | rēķinu rindas: {n} |  |
| jobDelete.tiedPayments | payments: {n} | maksājumi: {n} |  |
| jobDelete.tiedPayLines | pay lines: {n} | algu rindas: {n} |  |
| jobDelete.tiedFiles | files: {n} (they stay with the job) | faili: {n} (tie paliek pie darba) |  |
| jobDelete.blockedMoney | This job is on an invoice or has a payment, so it cannot be deleted. Correct the invoice or the payment first. | Šis darbs ir rēķinā vai tam ir maksājums, tāpēc to nevar dzēst. Vispirms izlabojiet rēķinu vai maksājumu. |  |
| jobDelete.blockedPay | This job is on a pay run, so it cannot be deleted. | Šis darbs ir algu aprēķinā, tāpēc to nevar dzēst. |  |
| jobDelete.orderWarning | This job belongs to an order from {client}. The client will see it as cancelled. | Šis darbs pieder pasūtījumam no {client}. Klients to redzēs kā atceltu. |  |
| jobDelete.reasonForClient | Reason (the client sees it) | Iemesls (klients to redz) |  |
| jobDelete.typeCode | Type the job code {code} to confirm | Lai apstiprinātu, ierakstiet darba kodu {code} |  |
| jobDelete.plainText | The job goes to Deleted jobs (Settings → Audit log), where it can be restored. | Darbs nonāk sadaļā Dzēstie darbi (Iestatījumi → Audita žurnāls), kur to var atjaunot. |  |
| jobDelete.delete | Delete | Dzēst |  |
| jobDelete.someNotDeleted | {n} of {total} jobs were not deleted: {e} | {n} no {total} darbiem netika dzēsti: {e} |  |

### 4.36. Delivery (`delivery.*`, 28)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| delivery.title | Delivery | Piegāde |  |
| delivery.receivedByPhone | Received (confirmed by phone) | Saņemts (apstiprināts pa tālruni) |  |
| delivery.receivedAsk | Mark this work as received? Fitted / Needs adjustment opens after it. | Atzīmēt šo darbu kā saņemtu? Pēc tam var norādīt Der / Vajag koriģēt. |  |
| delivery.markReceived | Mark received | Atzīmēt kā saņemtu |  |
| delivery.phoneNote | Note | Piezīme |  |
| delivery.phoneNoteHint | Who confirmed it, and when | Kas to apstiprināja un kad |  |
| delivery.sentOn | Sent {date} | Nosūtīts {date} |  |
| delivery.receivedOn | Received {date} | Saņemts {date} |  |
| delivery.receivedClient | Received {date}, confirmed by the client | Saņemts {date}, apstiprināja klients |  |
| delivery.receivedPhone | Received {date}, confirmed by phone | Saņemts {date}, apstiprināts pa tālruni |  |
| delivery.receivedPhoneNote | Received {date}, confirmed by phone: {note} | Saņemts {date}, apstiprināts pa tālruni: {note} |  |
| delivery.receivedHandedOver | Handed over {date} | Nodots {date} |  |
| delivery.notConfirmed | Not confirmed | Nav apstiprināts |  |
| delivery.problemBadge | Delivery problem | Problēma ar piegādi |  |
| delivery.problemTells | The technician and the owner are told at once. The job shows the problem until it is resolved. | Zobu tehniķis un īpašnieks to uzzina uzreiz. Darbā problēma redzama, līdz tā ir atrisināta. |  |
| delivery.resolve | Resolve… | Atrisināt… |  |
| delivery.howResolved | How was it resolved? | Kā tas tika atrisināts? |  |
| delivery.chooseResolution | Choose | Izvēlieties |  |
| delivery.resolveNote | Note | Piezīme |  |
| delivery.addRemake | Add a remake to the job | Pievienot darbam pārtaisījumu |  |
| delivery.addRemakeHelp | For damaged work or a wrong item: the job gets a remake at its first stage, as with any remake. | Bojātam vai nepareizam darbam: darbam tiek pievienots pārtaisījums no tā pirmā posma, tāpat kā jebkuram pārtaisījumam. |  |
| delivery.resolveTellsClient | The client sees it in the conversation and gets a notice. | Klients to redz sarakstē un saņem paziņojumu. |  |
| delivery.resolveTellsReporter | Whoever reported it is told. | Tas, kurš par to ziņoja, tiek informēts. |  |
| delivery.markResolved | Mark resolved | Atzīmēt kā atrisinātu |  |
| delivery.resolvedLine | {reason}: resolved ({resolution}) | {reason}: atrisināts ({resolution}) |  |
| delivery.clientReceived | The client received it | Klients to saņēma |  |
| delivery.clientProblem | Delivery problem: {reason} | Problēma ar piegādi: {reason} |  |
| delivery.weResolved | Delivery problem resolved: {resolution} | Piegādes problēma atrisināta: {resolution} |  |

### 4.37. Die shades (`dieShades.*`, 9)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| dieShades.veryLight | Very light | Ļoti gaišs | Очень светлый |
| dieShades.light | Light | Gaišs | Светлый |
| dieShades.lightYellowish | Light yellowish | Gaiši dzeltenīgs | Светло-желтоватый |
| dieShades.yellowish | Yellowish | Dzeltenīgs | Желтоватый |
| dieShades.yellowishBrown | Yellowish brown | Dzeltenīgi brūns | Желтовато-коричневый |
| dieShades.brown | Brown | Brūns | Коричневый |
| dieShades.brownishGrey | Brownish grey | Brūngani pelēks | Коричневато-серый |
| dieShades.greyEGNonVitalTooth | Grey — e.g. non-vital tooth | Pelēks — piem., devitāls zobs | Серый — напр. девитальный зуб |
| dieShades.darkGreyEGMetalPost | Dark grey — e.g. metal post | Tumši pelēks — piem., metāla tapa | Тёмно-серый — напр. металлический штифт |

### 4.38. Download pay (`payDownload.*`, 41)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payDownload.open | Download pay | Lejupielādēt algas |  |
| payDownload.title | Download pay | Lejupielādēt algas |  |
| payDownload.close | Close | Aizvērt |  |
| payDownload.who | Who | Kas |  |
| payDownload.everyone | Everyone | Visi |  |
| payDownload.period | Period | Periods |  |
| payDownload.thisMonth | This month | Šis mēnesis |  |
| payDownload.pickMonth | A month | Mēnesis |  |
| payDownload.onePayout | A payout | Viena izmaksa |  |
| payDownload.fromTo | From – to | No – līdz |  |
| payDownload.payoutLabel | {person} · {from} – {to} · {total} € | {person} · {from} – {to} · {total} € |  |
| payDownload.what | What | Ko |  |
| payDownload.slips | Pay slip with every line | Algas lapiņa ar visām rindām |  |
| payDownload.slipsHelp | One page per person: each line with job, work, quantity, rate and amount, the total and signature lines. To give to the worker. | Viena lapa katrai personai: katra rinda ar darbu, darba veidu, daudzumu, likmi un summu, kopsumma un paraksta rindas. Izsniegšanai darbiniekam. |  |
| payDownload.summary | Summary per person | Kopsavilkums pa personām |  |
| payDownload.summaryHelp | One line per person: total, paid, unpaid. For the owner. | Viena rinda katrai personai: kopā, izmaksāts, neizmaksāts. Īpašniekam. |  |
| payDownload.accountant | For the accountant | Grāmatvedim |  |
| payDownload.accountantHelp | Totals per person and period, no job details. | Kopsummas pa personām un periodiem, bez darbu detaļām. |  |
| payDownload.format | Format | Formāts |  |
| payDownload.xlsx | Excel (.xlsx) | Excel (.xlsx) |  |
| payDownload.codes | Show job codes instead of patient names | Rādīt darbu kodus pacientu vārdu vietā |  |
| payDownload.codesHelp | Recommended: a pay slip leaves Wivo, patient names should not. | Ieteicams: algas lapiņa atstāj Wivo, pacientu vārdiem to nevajadzētu darīt. |  |
| payDownload.totalsLine | {who} · {period} · {n} lines · {total} € | {who} · {period} · rindas: {n} · {total} € |  |
| payDownload.nothing | No payouts in this choice. | Šajā izvēlē nav izmaksu. |  |
| payDownload.download | Download {format} | Lejupielādēt {format} |  |
| payDownload.date | Date | Datums |  |
| payDownload.job | Job | Darbs |  |
| payDownload.lines | Lines | Rindas |  |
| payDownload.total | Total | Kopā |  |
| payDownload.paid | Paid | Izmaksāts |  |
| payDownload.unpaid | Unpaid | Neizmaksāts |  |
| payDownload.from | From | No |  |
| payDownload.to | To | Līdz |  |
| payDownload.slipTitle | Pay slip · {period} | Algas lapiņa · {period} |  |
| payDownload.summaryTitle | Pay per person · {period} | Samaksa pa personām · {period} |  |
| payDownload.accountantTitle | Pay for the accountant · {period} | Samaksa grāmatvedim · {period} |  |
| payDownload.totalLines | Total · {n} lines | Kopā · rindas: {n} |  |
| payDownload.signWorker | Worker's signature | Darbinieka paraksts |  |
| payDownload.signClinic | Clinic | Klīnika |  |
| payDownload.fileBase | pay | alga |  |
| payDownload.sheet | Pay | Alga |  |

### 4.39. Earnings (`earnings.*`, 36)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| earnings.workDone | Work done | Paveiktais darbs |  |
| earnings.design | Design | Dizains |  |
| earnings.revisionRemake | Revision (remake) | Pārtaisījums |  |
| earnings.model | Model | Modelis |  |
| earnings.hourlyRate | Hourly rate | Stundas likme |  |
| earnings.perTooth | Per tooth | Par zobu |  |
| earnings.perJobFixed | Per job (fixed) | Par darbu (fiksēti) |  |
| earnings.ofJobPrice | % of job price | % no darba cenas |  |
| earnings.monthlySalary | Monthly salary | Mēnešalga |  |
| earnings.multipliedByHoursCanAlsoBe | Multiplied by hours. Can also be filled in automatically from working days. | Reizina ar stundām. Var arī aizpildīt automātiski pēc darba dienām. |  |
| earnings.multipliedByTheNumberOfTeeth | Multiplied by the number of teeth on the job. | Reizina ar zobu skaitu darbā. |  |
| earnings.theSameAmountForEveryJob | The same amount for every job, whatever the number of teeth. | Viena un tā pati summa par katru darbu neatkarīgi no zobu skaita. |  |
| earnings.aPercentageOfTheJobPrice | A percentage of the job price (including the design price). | Procents no darba cenas (ieskaitot dizaina cenu). |  |
| earnings.aFixedAmountForEachPay | A fixed amount for each pay period. | Fiksēta summa par katru norēķinu periodu. |  |
| earnings.tooth | €/tooth | €/zobs |  |
| earnings.job | €/job | €/darbs |  |
| earnings.month | €/month | €/mēnesis |  |
| earnings.unspecifiedWorkItem | Unspecified work item | Nenorādīta darba pozīcija |  |
| earnings.doneButInAnotherPeriodPaid | Done, but in another period — paid there | Pabeigts, bet citā periodā — apmaksā tur |  |
| earnings.jobIsNotInTheDone | Job is not in the done stage yet — pay is counted only then | Darbs vēl nav posmā „Gatavs” — samaksu aprēķina tikai tad |  |
| earnings.alreadyCoveredByAnEarlierPayout | Already covered by an earlier payout | Jau iekļauts agrākā izmaksā |  |
| earnings.noCompletionDatePayWentInto | `({ job }: Params) => `No completion date — pay went into this month by the ${job.valmis_aeg ? 'due' : 'arrival'} ` + 'date. Open the job and mark when it was finished'` | `({ job }: Params) => `Nav pabeigšanas datuma — samaksa iekļauta šajā mēnesī pēc ${job.valmis_aeg ? 'termiņa' : 'saņemšanas'} ` + 'datuma. Atveriet darbu un atzīmējiet, kad tas tika pabeigts'` | `({ job }: Params) => `Нет даты завершения — оплата попала в этот месяц по дате ${job.valmis_aeg ? 'срока' : 'поступления'}. ` + 'Откройте работу и отметьте, когда она была завершена'` |
| earnings.noPayRuleMatchesThisJob | No pay rule matches this job (check "Pays for" and "Only for work types") | Šim darbam neatbilst neviens samaksas noteikums (pārbaudiet „Apmaksā par” un „Tikai darba veidiem”) |  |
| earnings.someWorkItemsGoUnpaidNo | Some work items go unpaid — no rule matches them: {value} | Dažas darba pozīcijas netiek apmaksātas — tām neatbilst neviens noteikums: {value} |  |
| earnings.theModelRuleIsLimitedTo | The model rule is limited to a "Model" work type, but the model is marked on the job with the flag next to Rush. Set the rule's "Pays for" to Model | Modeļa noteikums ir ierobežots ar darba veidu „Modelis”, bet modelis darbā atzīmēts ar karodziņu blakus „Steidzami”. Noteikumā iestatiet „Apmaksā par: Modelis” |  |
| earnings.theJobHasAModelBut | The job has a model, but no rule pays for models | Darbā ir modelis, bet neviens noteikums neapmaksā modeļus |  |
| earnings.theModelIsEnteredAsA | The model is entered as a work item, not with the Model flag next to Rush — model pay is not counted | Modelis ievadīts kā darba pozīcija, nevis ar karodziņu „Modelis” blakus „Steidzami” — samaksa par modeli netiek aprēķināta |  |
| earnings.payIsPerToothButNo | Pay is per tooth, but no teeth are selected on the work items | Samaksa ir par zobu, bet darba pozīcijās nav izvēlēts neviens zobs |  |
| earnings.payIsAPercentageOfThe | Pay is a percentage of the price, but the job has no price | Samaksa ir procents no cenas, bet darbam nav cenas |  |
| earnings.revisionJob | `({ i, job }: Params) => `Revision #${i + 1}: ${job.too?.trim() \|\| 'Job'} · ${job.patsient}`` | `({ i, job }: Params) => `Pārtaisījums #${i + 1}: ${job.too?.trim() \|\| 'Darbs'} · ${job.patsient}`` | `({ i, job }: Params) => `Переделка №${i + 1}: ${job.too?.trim() \|\| 'Работа'} · ${job.patsient}`` |
| earnings.revisionIsNotInTheDone | Revision is not in the done stage | Pārtaisījums nav posmā „Gatavs” |  |
| earnings.revisionsAreNotPaidAddA | Revisions are not paid — add a "Revision" rule or tick "Revisions paid" on the job rule | Pārtaisījumi netiek apmaksāti — pievienojiet noteikumu „Pārtaisījums” vai darba noteikumā atzīmējiet „Pārtaisījumi apmaksāti” |  |
| earnings.revisionPayIsPerToothBut | Revision pay is per tooth, but no teeth are selected | Samaksa par pārtaisījumu ir par zobu, bet zobi nav izvēlēti |  |
| earnings.revisionPayIsAPercentageOf | Revision pay is a percentage of the price, but the revision has no price | Samaksa par pārtaisījumu ir procents no cenas, bet pārtaisījumam nav cenas |  |
| earnings.assignedAsDesignerButNoRule | Assigned as designer, but no rule pays for design | Norīkots kā dizainers, bet neviens noteikums neapmaksā dizainu |  |
| earnings.designPayIsPerToothBut | Design pay is per tooth, but no teeth are selected on the job | Samaksa par dizainu ir par zobu, bet darbā nav izvēlēts neviens zobs |  |

### 4.40. Edit conflicts (`conflict.*`, 38)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| conflict.reloadHintSettings | Nothing was saved. Reload shows what is stored now; your unsaved changes here go. | Nekas netika saglabāts. „Pārlādēt” parāda to, kas saglabāts tagad; jūsu nesaglabātās izmaiņas šeit zudīs. |  |
| conflict.someoneElseChanged | Someone else changed this while you were editing | Kāds cits to mainīja, kamēr jūs rediģējāt |  |
| conflict.changedBoth | Changed by both of you: {items} | Mainījāt abi: {items} |  |
| conflict.reloadHint | Nothing was saved. Reload shows their version; your other changes stay in the form. | Nekas netika saglabāts. „Pārlādēt” parāda viņu versiju; pārējās jūsu izmaiņas paliek formā. |  |
| conflict.reload | Reload | Pārlādēt |  |
| conflict.gone | This was deleted meanwhile, or you can no longer see it. | Tas pa to laiku tika izdzēsts, vai arī jūs to vairs nevarat redzēt. |  |
| conflict.settingsKept | Their change was kept there; everything else you changed was saved. | Tur tika paturēta viņu izmaiņa; viss pārējais, ko mainījāt, ir saglabāts. |  |
| conflict.notSavedYet | Not saved to the clinic yet: no connection. Wivo tries again by itself. | Klīnikā vēl nav saglabāts: nav savienojuma. Wivo mēģinās vēlreiz pats. |  |
| conflict.fStage | Stage | Posms |  |
| conflict.fPatient | Patient | Pacients |  |
| conflict.fCustomer | Customer | Klients |  |
| conflict.fReceived | Received | Saņemts |  |
| conflict.fDeadline | Deadline | Termiņš |  |
| conflict.fFinished | Finished | Pabeigts |  |
| conflict.fWork | Work | Darbs |  |
| conflict.fTeeth | Teeth | Zobi |  |
| conflict.fMaterial | Material | Materiāls |  |
| conflict.fMachine | Machine | Iekārta |  |
| conflict.fShade | Shade | Tonis |  |
| conflict.fDescription | Description | Apraksts |  |
| conflict.fPrice | Price | Cena |  |
| conflict.fCosts | Costs | Izmaksas |  |
| conflict.fTechnician | Technician | Zobu tehniķis |  |
| conflict.fDesigner | Designer | Dizainers |  |
| conflict.fRevisions | Revisions | Pārtaisījumi |  |
| conflict.fNotes | Notes | Piezīmes |  |
| conflict.fPayment | Payment | Apmaksa |  |
| conflict.fDelivery | Delivery | Piegāde |  |
| conflict.fRush | Rush | Steidzami |  |
| conflict.fOther | Other details | Citi dati |  |
| conflict.sWorkTypes | Work types | Darba veidi |  |
| conflict.sPrices | Prices | Cenas |  |
| conflict.sMaterials | Materials | Materiāli |  |
| conflict.sMachines | Machines | Iekārtas |  |
| conflict.sStages | Stages | Posmi |  |
| conflict.sVisitTypes | Visit types | Vizīšu veidi |  |
| conflict.sCalendar | Calendar | Kalendārs |  |
| conflict.sPayroll | Payroll | Algas |  |

### 4.41. Edit job (`jobEdit.*`, 11)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobEdit.jobTitle | Job | Darbs |  |
| jobEdit.jobSub | Status, dates, patient and who ordered it. | Statuss, datumi, pacients un pasūtītājs. |  |
| jobEdit.whoTitle | Who makes it | Kas to izgatavo |  |
| jobEdit.whoSub | The people, the references and the description. | Cilvēki, atsauces un apraksts. |  |
| jobEdit.workTitle | Teeth & work | Zobi un darbs |  |
| jobEdit.flowAllDone | Every step is done | Visi posmi ir pabeigti |  |
| jobEdit.flowStatusHelp | `({ done, total }: Params) => `The status follows the steps (${done} of ${total} done). Steps are marked done on the job page.`` | `({ done, total }: Params) => `Statuss seko posmiem (pabeigti ${done} no ${total}). Posmus atzīmē kā pabeigtus darba lapā.`` |  |
| jobEdit.editFlowOnPage | Edit flow on the job page | Rediģēt plūsmu darba lapā |  |
| jobEdit.saveBeforeFlow | Save or cancel your changes first, then edit the flow. | Vispirms saglabājiet vai atceliet izmaiņas, tad rediģējiet plūsmu. |  |
| jobEdit.newItemsNotInFlow | `({ n }: Params) => `${n === 1 ? 'The new item has' : `${n} new items have`} no steps yet: after saving, give ${n === 1 ? 'it' : 'them'} steps with Edit flow on the job page.`` | `({ n }: Params) => `${n === 1 ? 'Jaunajai pozīcijai' : `Jaunajām pozīcijām (${n})`} vēl nav posmu: pēc saglabāšanas piešķiriet ${n === 1 ? 'tai' : 'tām'} posmus ar „Rediģēt plūsmu” darba lapā.`` |  |
| jobEdit.barNotInFlow | The bar's items changed: after saving, update the steps on the job page. | Karkasa pozīcijas mainījās: pēc saglabāšanas atjauniniet posmus darba lapā. |  |

### 4.42. Feedback after delivery (`feedback.*`, 21)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| feedback.title | How did it fit? | Kā tas derēja? |  |
| feedback.fittedOn | Fitted on {date} | Uzstādīts {date} |  |
| feedback.adjustAsked | Adjustment asked: {reason} | Lūgta korekcija: {reason} |  |
| feedback.adjustMakesRevision | This adds a remake to the job and tells its technician and designer. | Tas pievieno darbam pārtaisījumu un informē tā zobu tehniķi un dizaineri. |  |
| feedback.rateWork | Rate the work | Novērtēt darbu |  |
| feedback.rateInput | Rate the input (scan, information) | Novērtēt saņemtos datus (skenējums, informācija) |  |
| feedback.myTitle | Your feedback | Jūsu atsauksmes |  |
| feedback.myNone | No ratings yet. | Vērtējumu vēl nav. |  |
| feedback.myAverage | Average {average} from {n} ratings | Vidēji {average} · vērtējumi: {n} |  |
| feedback.myPrivacy | You see your own average and the comments, not who gave them or for which job. | Jūs redzat savu vidējo vērtējumu un komentārus, bet ne to, kas tos deva vai par kuru darbu. |  |
| feedback.statsTitle | Remakes and ratings by person | Pārtaisījumi un vērtējumi pa cilvēkiem |  |
| feedback.remakesByPerson | Remake rate by person | Pārtaisījumu īpatsvars pa cilvēkiem |  |
| feedback.ratingsByPerson | Ratings received | Saņemtie vērtējumi |  |
| feedback.noRatings | No ratings yet. | Vērtējumu vēl nav. |  |
| feedback.workAvg | Work ★ {average} ({n}) | Darbs ★ {average} ({n}) |  |
| feedback.inputAvg | Input ★ {average} ({n}) | Dati ★ {average} ({n}) |  |
| feedback.clientFitted | The client says it fitted | Klients saka, ka der |  |
| feedback.clientAdjust | The client asks for an adjustment | Klients lūdz korekciju |  |
| feedback.rateClient | Rate the client's input (scan, information) | Novērtēt klienta datus (skenējums, informācija) |  |
| feedback.oneAdjustment | 1 adjustment | 1 korekcija |  |
| feedback.nAdjustments | {n} adjustments | Korekcijas: {n} |  |

### 4.43. Files (`files.*`, 51)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| files.couldNotClean | Wivo could not read this file to remove its hidden data, so it was not uploaded. Export it again, or save it in another format. | Wivo nevarēja nolasīt šo failu, lai noņemtu tā slēptos datus, tāpēc tas netika augšupielādēts. Eksportējiet to vēlreiz vai saglabājiet citā formātā. |  |
| files.sharedWarnConfirm | Add the files anyway? | Vai tomēr pievienot failus? |  |
| files.sharedWarnXray | X-ray and CT: the file is stored exactly as it is, so the patient's name stays in its header and can be burned into the image. Check the file first. | Rentgens un DT: fails tiek saglabāts tieši tāds, kāds tas ir, tāpēc pacienta vārds paliek tā galvenē un var būt iededzināts attēlā. Vispirms pārbaudiet failu. |  |
| files.sharedWarnPhoto | Photo: a photo that shows the patient's face identifies them. Add only photos without the face. | Foto: fotoattēls, kurā redzama pacienta seja, ļauj viņu atpazīt. Pievienojiet tikai foto bez sejas. |  |
| files.sharedWarnPdf | PDF: documents such as referrals and orders often show the patient's name. Wivo cannot remove it from a PDF. | PDF: dokumentos, piemēram, nosūtījumos un pasūtījumos, bieži redzams pacienta vārds. Wivo nevar to noņemt no PDF. |  |
| files.sharedWarnIntro | This job is shared with a partner. They will see these files, and must not learn who the patient is. | Šis darbs ir kopīgots ar partneri. Partneris redzēs šos failus, un viņam nedrīkst kļūt zināms, kas ir pacients. |  |
| files.uploadedBy | {who}, {when} | {who}, {when} |  |
| files.deleteConfirm | Delete {name}? It disappears from the job; the file itself is kept, as all files are. | Dzēst {name}? Tas pazūd no darba; pats fails tiek saglabāts, tāpat kā visi faili. |  |
| files.delete | Delete | Dzēst |  |
| files.download | Download | Lejupielādēt |  |
| files.open | Open | Atvērt |  |
| files.zoomIn | Zoom in | Tuvināt |  |
| files.zoomOut | Zoom out | Tālināt |  |
| files.previous | Previous | Iepriekšējais |  |
| files.next | Next | Nākamais |  |
| files.closeViewer | Close (Esc) | Aizvērt (Esc) |  |
| files.opening | Opening… | Atver… |  |
| files.couldNotOpen | Could not open the file. | Failu neizdevās atvērt. |  |
| files.newVersion | New version | Jauna versija |  |
| files.olderVersions | Older versions | Vecākas versijas |  |
| files.noFilesYet | No files yet. Drop them here or use Add files. | Failu vēl nav. Ievelciet tos šeit vai izmantojiet „Pievienot failus“. |  |
| files.cancel | Cancel | Atcelt |  |
| files.retry | Retry | Mēģināt vēlreiz |  |
| files.preparing | Preparing | Sagatavo |  |
| files.waiting | Waiting | Gaida |  |
| files.failed | Failed | Neizdevās |  |
| files.cleaningNote | Before upload, photos lose all their hidden data (location, camera, dates), and 3D scans the name inside the file. X-ray and CT files are stored exactly as uploaded. The file is named after the job code. | Pirms augšupielādes no fotoattēliem tiek dzēsti visi slēptie dati (atrašanās vieta, kamera, datumi), bet no 3D skenējumiem — vārds faila iekšpusē. Rentgena un DT faili tiek saglabāti tieši tādi, kādi augšupielādēti. Failam tiek dots darba koda nosaukums. |  |
| files.addFiles | Add files | Pievienot failus |  |
| files.fileType | File type | Faila veids |  |
| files.newFilesAs | New files as | Jaunie faili kā |  |
| files.newFilesType | The type the files you add next get | Veids, ko saņems nākamie pievienotie faili |  |
| files.showType | Show files of one type | Rādīt viena veida failus |  |
| files.showAll | All | Visi |  |
| files.files | Files | Faili |  |
| files.typeAuto | Type: automatic | Veids: automātiski |  |
| files.typeOther | Other | Cits |  |
| files.typeDesign | Design | Dizains |  |
| files.typePrint | Print file | Drukas fails |  |
| files.typeXray | X-ray | Rentgens |  |
| files.typePhoto | Photo | Foto |  |
| files.typeScan | Scan | Skenējums |  |
| files.typeCt | CT scan | DT skenējums |  |
| files.typeProject | Project | Projekts |  |
| files.addFolder | Add folder | Pievienot mapi |  |
| files.folderTooBig | This folder is over 4 GB, which is too large for one ZIP. Split it and add the parts one by one. | Šī mape ir lielāka par 4 GB, kas ir par daudz vienam ZIP. Sadaliet to un pievienojiet daļas pa vienai. |  |
| files.folderTooMany | This folder has more than 65,535 files, which is too many for one ZIP. Split it and add the parts one by one. | Šajā mapē ir vairāk nekā 65 535 faili, kas ir par daudz vienam ZIP. Sadaliet to un pievienojiet daļas pa vienai. |  |
| files.showStep | Show the files of one step | Rādīt viena soļa failus |  |
| files.fromThread | from the {step} thread | no soļa „{step}“ sarunas |  |
| files.fromConversation | from the Conversation | no darba sarunas |  |
| files.fromClient | From client | No klienta |  |
| files.theClient | the client | klients |  |

### 4.44. Finance (`finance.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| finance.unnamed | Unnamed | Bez nosaukuma | Без имени |
| finance.unspecified | Unspecified | Nav norādīts | Не указано |

### 4.45. Frameworks (bars) (`framework.*`, 43)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| framework.typeToggle | Framework (one for several items) | Karkass (viens vairākiem darbiem) |  |
| framework.typeToggleSub | Its items are bars under other items of a job, priced once as their own line: per job, or per tooth of the bar. | Šī veida pozīcijas ir karkasi zem citām darba pozīcijām, un to cenu aprēķina vienreiz atsevišķā rindā: par darbu vai par katru karkasa zobu. |  |
| framework.needsPrice | A framework needs a price | Karkasam vajadzīga cena |  |
| framework.standsFor | Stands for option | Aizstāj opciju |  |
| framework.standsForNone | No option | Nav opcijas |  |
| framework.standsForHint | Choose the option (such as Metal bar) that becomes one shared bar when items pick it. | Izvēlieties opciju (piemēram, Metāla karkass), kas kļūst par vienu kopīgu karkasu, kad pozīcijas to izvēlas. |  |
| framework.standsForNote | Items that pick {option} will share one bar from now on. Jobs made before keep their price. | Pozīcijām, kas izvēlas {option}, turpmāk būs viens kopīgs karkass. Iepriekš izveidotie darbi saglabā savu cenu. |  |
| framework.optionUsedBy | {option} (used by {type}) | {option} (izmanto {type}) |  |
| framework.doneTitle | The bar's {step} is already done | Karkasa solis {step} jau ir pabeigts |  |
| framework.doneWhen | {step} done {when} | {step} pabeigts {when} |  |
| framework.doneBody | Changing which items are on it means making it again. | Mainot, kuras pozīcijas ir uz tā, karkass jāizgatavo no jauna. |  |
| framework.doneRemoveBody | Removing it leaves the work done on it behind. Its items stay. | Noņemot karkasu, tam jau paveiktais darbs paliek neizmantots. Tā pozīcijas paliek. |  |
| framework.remake | Remake the bar | Pārtaisīt karkasu |  |
| framework.newBar | Make a new bar | Izgatavot jaunu karkasu |  |
| framework.remakeNote | Remake the bar: {bar} | Pārtaisīt karkasu: {bar} |  |
| framework.oldBarLeft | The old bar is on no item now. Remove it too? | Vecais karkass tagad nav ne zem vienas pozīcijas. Noņemt arī to? |  |
| framework.noPrice | no price | nav cenas |  |
| framework.priceLine | The bar's price ({bar}): {before} → {after} ({units} units) | Karkasa cena ({bar}): {before} → {after} (vienības: {units}) |  |
| framework.useNewPrice | Use the new price | Izmantot jauno cenu |  |
| framework.priceUsed | The new price is used. | Tiek izmantota jaunā cena. |  |
| framework.billDifference | Bill the difference | Iekļaut starpību rēķinā |  |
| framework.differenceBilled | The difference ({amount}) is added as its own line when you save. | Starpība ({amount}) tiks pievienota kā atsevišķa rinda, kad saglabāsiet. |  |
| framework.billNote | Bar changed: {from} → {to} | Karkass mainīts: {from} → {to} |  |
| framework.invoicedUp | This job is on invoice {invoice}: its price there stays as it is. The difference, {amount}, can be billed as its own line. | Šis darbs ir rēķinā {invoice}: tā cena tur paliek nemainīga. Starpību {amount} var iekļaut rēķinā kā atsevišķu rindu. |  |
| framework.invoicedDown | This job is on invoice {invoice}. To give the difference ({amount}) back, make a credit note (Invoices → {invoice} → Create credit note). | Šis darbs ir rēķinā {invoice}. Lai atmaksātu starpību ({amount}), izveidojiet kredītrēķinu (Rēķini → {invoice} → Izveidot kredītrēķinu). |  |
| framework.oldTitle | The bar was changed in an older version of Wivo | Karkass tika mainīts vecākā Wivo versijā |  |
| framework.oldSpan | {stored} is stored, its items cover {span} | saglabāts {stored}, tā pozīcijas aptver {span} |  |
| framework.oldGoneItem | {bar} names an item that is no longer in the job | {bar} norāda pozīciju, kuras darbā vairs nav |  |
| framework.oldTwoBars | {bar} names an item that is on another bar too | {bar} norāda pozīciju, kas ir arī uz cita karkasa |  |
| framework.fixBar | Fix the bar | Labot karkasu |  |
| framework.stepsOff | The bar's items changed: update the steps. | Karkasa pozīcijas ir mainījušās: atjauniniet soļus. |  |
| framework.updateSteps | Update the steps | Atjaunināt soļus |  |
| framework.oneBarOffer | {option} is on {n} items ({items}). They can share one bar of {type}, priced once. | {option} ir {n} pozīcijās ({items}). Tām var būt viens kopīgs karkass ({type}) ar vienu cenu. |  |
| framework.makeOneBar | Make one bar | Izveidot vienu karkasu |  |
| framework.oneBarHintPage | Opens Edit job with the bar proposed and the price before and after. Nothing changes until you save. | Atver darba labošanu ar piedāvāto karkasu un cenu pirms un pēc. Nekas nemainās, kamēr nesaglabājat. |  |
| framework.oneBarHintEdit | The bar is proposed in the work below, with the price before and after under the price. Nothing changes until you save. | Karkass ir piedāvāts darbā zemāk, cena pirms un pēc ir zem cenas. Nekas nemainās, kamēr nesaglabājat. |  |
| framework.oneBarPriceLine | Now: {option} on {n} items, {before}. As one bar ({bar}): {after}. | Tagad: {option} {n} pozīcijās, {before}. Kā viens karkass ({bar}): {after}. |  |
| framework.oneBarBillNote | Made one bar: {option} on {n} items → {bar} | Izveidots viens karkass: {option} {n} pozīcijās → {bar} |  |
| framework.unit | Priced | Cena |  |
| framework.unitBar | Per bar | Par karkasu |  |
| framework.unitSpan | Per unit of its span | Par katru tā garuma vienību |  |
| framework.unitImplant | Per implant that carries it | Par katru implantu, uz kura tas balstās |  |
| framework.unitImplantNote | Counts the implants marked on the items on the bar. A bar with none gets no price: it is quoted by hand. | Skaita implantus, kas atzīmēti karkasa pozīcijās. Karkass bez tiem cenu nesaņem: to novērtē manuāli. |  |

### 4.46. Fresh authenticator code (`freshCode.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| freshCode.codeFromApp | Code from your authenticator app | Kods no jūsu autentifikatora lietotnes | Код из приложения-аутентификатора |
| freshCode.noAuthenticator | This account has no authenticator app set up, so it can't confirm this. Set one up in Settings → Security. | Šim kontam nav iestatīta autentifikatora lietotne, tāpēc to nevar apstiprināt. Iestatiet to sadaļā Iestatījumi → Drošība. | Для этой учётной записи не настроено приложение-аутентификатор, поэтому подтвердить это нельзя. Настройте его в Настройки → Безопасность. |
| freshCode.wrongCode | That code isn't right, or it has expired. Try the next one. | Šis kods nav pareizs vai ir beidzies tā derīgums. Mēģiniet nākamo. | Код неверный или истёк. Попробуйте следующий. |
| freshCode.failed | It couldn't be done. Try again in a moment. | To neizdevās izdarīt. Pēc brīža mēģiniet vēlreiz. | Не получилось. Попробуйте ещё раз через минуту. |
| freshCode.working | Working… | Notiek… | Выполняется… |

### 4.47. Fun facts (`funFacts.*`, 1)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| funFacts.job | Job | Darbs | Работа |

### 4.48. Invoice (words) (`invoice.*`, 8)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| invoice.draft | Draft | Melnraksts | Черновик |
| invoice.sent | Sent | Nosūtīts | Отправлен |
| invoice.paid | Paid | Apmaksāts | Оплачен |
| invoice.cancelled | Cancelled | Atcelts | Отменён |
| invoice.bankTransfer | Bank transfer | Bankas pārskaitījums | Банковский перевод |
| invoice.cash | Cash | Skaidra nauda | Наличные |
| invoice.card | Card | Karte | Карта |
| invoice.other | Other | Cits | Другое |

### 4.49. Invoice metrics (`invoiceMetrics.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| invoiceMetrics.n130D | 1–30 d | 1–30 d. | 1–30 дн. |
| invoiceMetrics.n3160D | 31–60 d | 31–60 d. | 31–60 дн. |
| invoiceMetrics.n6190D | 61–90 d | 61–90 d. | 61–90 дн. |
| invoiceMetrics.n90D | 90+ d | 90+ d. | 90+ дн. |

### 4.50. Invoices (`invoices.*`, 122)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| invoices.newInvoice | New invoice | Jauns rēķins | Новый счёт |
| invoices.billTo | Bill to | Maksātājs | Плательщик |
| invoices.client | Client | Klients | Клиент |
| invoices.patient | Patient | Pacients | Пациент |
| invoices.selectClient | Select client… | Izvēlieties klientu… | Выберите клиента… |
| invoices.date | Date | Datums | Дата |
| invoices.paymentDue | Payment due | Apmaksas termiņš | Срок оплаты |
| invoices.unbilledWork | Unbilled work | Neizrakstītie darbi | Работы без счёта |
| invoices.selectAPatientToSeeTheir | Select a patient to see their unbilled jobs. | Izvēlieties pacientu, lai redzētu viņa darbus bez rēķina. | Выберите пациента, чтобы увидеть его работы без счёта. |
| invoices.month | Month | Mēnesis |  |
| invoices.allMonths | All months | Visi mēneši |  |
| invoices.selectAll | Select all | Atlasīt visus |  |
| invoices.selectAllMonth | Select all of {month} | Atlasīt visus par {month} |  |
| invoices.selectAClientToSee | Select a client to see their unbilled work. | Izvēlieties klientu, lai redzētu viņa darbus bez rēķina. |  |
| invoices.noUnbilledJobsAllOfThis | No unbilled jobs. All of this patient's jobs are already invoiced. | Nav darbu bez rēķina. Visiem šī pacienta darbiem rēķini jau ir izrakstīti. | Работ без счёта нет. Все работы этого пациента уже включены в счета. |
| invoices.invoiceLines | Invoice lines | Rēķina rindas | Строки счёта |
| invoices.addLine | Add line | Pievienot rindu | Добавить строку |
| invoices.noLinesAddFromAboveOr | No lines. Add from above or by hand. | Nav rindu. Pievienojiet no augšas vai ar roku. | Строк нет. Добавьте их сверху или вручную. |
| invoices.description | Description | Apraksts | Описание |
| invoices.qty | Qty | Daudz. | Кол-во |
| invoices.price | Price | Cena | Цена |
| invoices.removeLine | Remove line | Noņemt rindu | Удалить строку |
| invoices.splitIntoInstalments | Split into instalments | Sadalīt iemaksās | Разделить на взносы |
| invoices.invoicesOneAMonthEach | {instalments} invoices, one a month, {value} € each | {instalments} rēķini, pa vienam mēnesī, katrs {value} € | Счетов: {instalments}, по одному в месяц, по {value} € каждый |
| invoices.months1OneInvoice | months (1 = one invoice) | mēneši (1 = viens rēķins) | мес. (1 = один счёт) |
| invoices.invoiceDay | Invoice day | Rēķina diena | День выставления счёта |
| invoices.d | d | d. | дн. |
| invoices.upTo28SoTheDate | Up to 28, so the date also exists in February. | Līdz 28, lai šāds datums būtu arī februārī. | Не больше 28, чтобы такая дата была и в феврале. |
| invoices.due | due | termiņš | срок оплаты |
| invoices.allInvoicesAreCreatedNowDated | All invoices are created now, dated a month apart — nothing runs on the desktop while Wivo is closed, so a "create next month" rule would never fire. | Visi rēķini tiek izveidoti tagad, ar mēneša starpību datumos — kamēr Wivo ir aizvērts, datorā nekas nedarbojas, tāpēc noteikums „izveidot nākamā mēneša rēķinu“ nekad neizpildītos. | Все счета создаются сразу, с датами через месяц друг от друга — пока Wivo закрыт, на компьютере ничего не выполняется, поэтому правило «создать в следующем месяце» никогда бы не сработало. |
| invoices.eachInstalmentLinksTheWorkTo | Each instalment links the work to its share | Katra iemaksa piesaista darbu tā daļai | Каждый взнос связывает работу с её долей |
| invoices.soOutstandingGoesDownWithEvery | , so "Outstanding" goes down with every payment. The last invoice takes the rounding remainder. | , tāpēc „Atlikums“ samazinās ar katru maksājumu. Pēdējā rēķinā tiek ieskaitīts noapaļošanas atlikums. | , поэтому «Остаток» уменьшается с каждым платежом. Последний счёт забирает разницу от округления. |
| invoices.noteOnInvoice | Note on invoice | Piezīme rēķinā | Примечание в счёте |
| invoices.shownOnTheInvoice | Shown on the invoice… | Tiek parādīta rēķinā… | Показывается в счёте… |
| invoices.vAT | VAT % | PVN % | НДС % |
| invoices.net | Net | Bez PVN | Без НДС |
| invoices.vAT2 | VAT | PVN | НДС |
| invoices.total | Total | Kopā | Итого |
| invoices.cancel | Cancel | Atcelt | Отмена |
| invoices.createInvoice | Create invoice | Izveidot rēķinu | Создать счёт |
| invoices.invoice | Invoice {number} | Rēķins {number} | Счёт {number} |
| invoices.printSavePDF | Print / save PDF | Drukāt / saglabāt PDF | Печать / сохранить PDF |
| invoices.close | Close | Aizvērt | Закрыть |
| invoices.missingFromTheClinicDetails | Missing from the clinic details: | Klīnikas datos trūkst: | В данных клиники не хватает: |
| invoices.fillThemInUnderSettingsClinic | . Fill them in under Settings → Clinic, or the invoice goes out with required details missing. | . Aizpildiet tos sadaļā Iestatījumi → Klīnika, citādi rēķins tiks izsūtīts bez obligātajiem rekvizītiem. | . Заполните их в разделе Настройки → Клиника, иначе счёт уйдёт без обязательных реквизитов. |
| invoices.all | All | Visi | Все |
| invoices.unpaid | Unpaid | Neapmaksāti | Неоплаченные |
| invoices.drafts | Drafts | Melnraksti | Черновики |
| invoices.sent | Sent | Nosūtīti | Отправленные |
| invoices.paid | Paid | Apmaksāti | Оплаченные |
| invoices.invoices | Invoices | Rēķini | Счета |
| invoices.searchByNumberOrName | Search by number or name… | Meklēt pēc numura vai vārda… | Поиск по номеру или имени… |
| invoices.exportToCSVInvoiceInvoices | `({ filtered }: Params) => `Export ${filtered.length} ${filtered.length === 1 ? 'invoice' : 'invoices'} to CSV`` | `({ filtered }: Params) => `Eksportēt ${count(filtered.length, 'rēķinu', 'rēķinus')} CSV formātā`` | `({ filtered }: Params) => `Экспортировать ${filtered.length} ${ruPlural(filtered.length, 'счёт', 'счёта', 'счетов')} в CSV`` |
| invoices.invoiced | Invoiced | Izrakstīts | Выставлено |
| invoices.received | Received | Saņemts | Получено |
| invoices.overdue | Overdue | Kavēts | Просрочено |
| invoices.noInvoicesYet | No invoices yet. | Vēl nav rēķinu. | Счетов пока нет. |
| invoices.noInvoicesMatchTheFilter | No invoices match the filter. | Filtram neatbilst neviens rēķins. | Нет счетов, подходящих под фильтр. |
| invoices.dueDate | Due date | Termiņš | Срок оплаты |
| invoices.amount | Amount | Summa | Сумма |
| invoices.status | Status | Statuss | Статус |
| invoices.autoEmailOnlySent | Automatic e-mail is on: an invoice goes out within the hour once it is marked Sent and its date has come. A draft is never sent. | Automātiskā e-pasta sūtīšana ir ieslēgta: rēķins tiek nosūtīts stundas laikā, kad tas atzīmēts kā Nosūtīts un pienācis tā datums. Melnraksts netiek nosūtīts nekad. | Автоматическая отправка по e-mail включена: счёт уходит в течение часа после того, как он отмечен как «Отправлен» и наступила его дата. Черновик никогда не отправляется. |
| invoices.autoEmailPlanInstalment | Automatic e-mail is on: this payment plan instalment goes out on its date. | Automātiskā e-pasta sūtīšana ir ieslēgta: šī nomaksas plāna iemaksa tiek nosūtīta tās datumā. | Автоматическая отправка по e-mail включена: этот взнос по графику платежей уходит в свою дату. |
| invoices.enterAnAmountGreaterThanZero | Enter an amount greater than zero. | Ievadiet summu, kas lielāka par nulli. | Введите сумму больше нуля. |
| invoices.invoice2 | Invoice | Rēķins | Счёт |
| invoices.lines | Lines | Rindas | Строки |
| invoices.vAT3 | VAT {vat_rate}% | PVN {vat_rate}% | НДС {vat_rate}% |
| invoices.payments | Payments | Maksājumi | Платежи |
| invoices.noPayments | No payments. | Nav maksājumu. | Платежей нет. |
| invoices.deletePayment | Delete payment | Dzēst maksājumu | Удалить платёж |
| invoices.reference | Reference | Atsauce | Номер платежа |
| invoices.addPayment | Add payment | Pievienot maksājumu | Добавить платёж |
| invoices.draftLabel | Draft | Melnraksts |  |
| invoices.draftNumberHint | A draft gets its invoice number when it is sent or issued, so a deleted draft leaves no gap in the numbers. | Melnraksts saņem rēķina numuru, kad to nosūta vai izraksta, tāpēc dzēsts melnraksts numerācijā neatstāj robu. |  |
| invoices.deleteDraft | Delete draft | Dzēst melnrakstu |  |
| invoices.deleteDraftAsk | Delete draft? | Dzēst melnrakstu? |  |
| invoices.deleteDraftText | The draft is deleted for good. It has no invoice number yet, so nothing is missing from the numbering. | Melnraksts tiks dzēsts neatgriezeniski. Tam vēl nav rēķina numura, tāpēc numerācijā nekas netrūks. |  |
| invoices.cancelInvoice | Cancel invoice | Anulēt rēķinu |  |
| invoices.cancelInvoiceAsk | Cancel invoice {number}? | Anulēt rēķinu {number}? |  |
| invoices.cancelInvoiceText | The invoice stays with its number and is marked Cancelled. It no longer counts as revenue. This cannot be undone. | Rēķins paliek ar savu numuru un tiek atzīmēts kā anulēts. Tas vairs netiek ieskaitīts ieņēmumos. To nevar atsaukt. |  |
| invoices.createCreditNote | Create credit note | Izveidot kredītrēķinu |  |
| invoices.creditNoteAsk | Create a credit note for {number}? | Izveidot kredītrēķinu rēķinam {number}? |  |
| invoices.creditNoteText | A credit note gets a new number, refers to this invoice and carries its lines with negative amounts. Use it when the invoice was already paid or booked. | Kredītrēķins saņem jaunu numuru, atsaucas uz šo rēķinu un ietver tā rindas ar negatīvām summām. Izmantojiet to, ja rēķins jau ir apmaksāts vai iegrāmatots. |  |
| invoices.reasonRequired | Reason (required) | Iemesls (obligāts) |  |
| invoices.deleting | Deleting… | Dzēš… |  |
| invoices.working | Working… | Apstrādā… |  |
| invoices.creditNoteFor | Credit note for invoice {number} | Kredītrēķins rēķinam {number} |  |
| invoices.creditedBy | Credited by credit note {number} | Kreditēts ar kredītrēķinu {number} |  |
| invoices.cancelledOn | Cancelled on {date} | Anulēts {date} |  |
| invoices.deleteUnreachable | The connection dropped before the answer came, and the invoice is still there. Check your connection and try again. | Savienojums pārtrūka, pirms pienāca atbilde, un rēķins joprojām ir vietā. Pārbaudiet savienojumu un mēģiniet vēlreiz. |  |
| invoices.language | Invoice language | Rēķina valoda |  |
| invoices.languageAbroadHint | English suggested: the client is in another country. Change it if needed. | Ieteikta angļu valoda: klients ir citā valstī. Ja vajag, mainiet to. |  |
| invoices.paymentPlans | Payment plans | Nomaksas plāni | Графики платежей |
| invoices.active | {activeCount} active | {activeCount} aktīvi | Активных: {activeCount} |
| invoices.ended |  · {value} ended |  · {value} beigušies |  · завершено: {value} |
| invoices.paid2 | {settledCount}/{osamakseid} paid | {settledCount}/{osamakseid} apmaksātas | Оплачено {settledCount}/{osamakseid} |
| invoices.overdue2 | {overdue} € overdue | {overdue} € kavēti | Просрочено {overdue} € |
| invoices.late | {overdueCount} late | {overdueCount} kavētas | С опозданием: {overdueCount} |
| invoices.instalmentInstalments | `({ plan }: Params) => `${plan.osamakseid} ${plan.osamakseid === 1 ? 'instalment' : 'instalments'}`` | `({ plan }: Params) => `${count(plan.osamakseid, 'iemaksa', 'iemaksas')}`` | `({ plan }: Params) => `${plan.osamakseid} ${ruPlural(plan.osamakseid, 'взнос', 'взноса', 'взносов')}`` |
| invoices.invoicedOnDay | invoiced on day {value} | rēķins mēneša {value}. datumā | счёт выставляется {value} числа |
| invoices.termD | term {maksetahtaeg_paevi} d | termiņš {maksetahtaeg_paevi} d. | срок {maksetahtaeg_paevi} дн. |
| invoices.outstanding | outstanding {outstanding} € | atlikums {outstanding} € | остаток {outstanding} € |
| invoices.next | next | nākamā | следующий |
| invoices.cancelled | cancelled | atcelta | отменён |
| invoices.paid3 | paid | apmaksāta | оплачен |
| invoices.cancelsUnpaidMoneyAlreadyReceivedIs | `({ unpaidCount }: Params) => `Cancels ${unpaidCount} unpaid ${unpaidCount === 1 ? 'instalment' : 'instalments'}. Money already received is not refunded.`` | `({ unpaidCount }: Params) => `Atceļ ${count(unpaidCount, 'neapmaksātu iemaksu', 'neapmaksātas iemaksas')}. Jau saņemtā nauda netiek atmaksāta.`` | `({ unpaidCount }: Params) => `Отменяет ${unpaidCount} ${ruPlural(unpaidCount, 'неоплаченный взнос', 'неоплаченных взноса', 'неоплаченных взносов')}. Уже полученные деньги не возвращаются.`` |
| invoices.cancelPlan | Cancel plan | Atcelt plānu | Отменить график |
| invoices.keepPlan | Keep plan | Paturēt plānu | Оставить график |
| invoices.stopPlan | Stop plan | Apturēt plānu | Остановить график |
| invoices.notAvailableInCountry | Invoices for this clinic's country aren't available in Wivo yet. Make invoices in your accounting software for now. | Rēķini šīs klīnikas valstij Wivo vēl nav pieejami. Pagaidām izrakstiet rēķinus savā grāmatvedības programmā. | Счета для страны этой клиники в Wivo пока недоступны. Пока выставляйте счета в своей бухгалтерской программе. |
| invoices.settings | Invoice settings | Rēķinu iestatījumi |  |
| invoices.serviceDate | Date of service (if different) | Pakalpojuma datums (ja atšķiras) |  |
| invoices.serviceDateHint | Printed only when it differs from the invoice date. | Tiek drukāts tikai tad, ja atšķiras no rēķina datuma. |  |
| invoices.buyerMissing | This client's record has no {fields}. An invoice to a company should carry them; add them under Clients. The invoice can still be made. | Šī klienta ierakstā nav: {fields}. Rēķinā uzņēmumam tiem jābūt; pievienojiet tos sadaļā Klienti. Rēķinu tomēr var izveidot. |  |
| invoices.buyerField_reg | registry code | reģistrācijas numurs |  |
| invoices.buyerField_vat | VAT number | PVN maksātāja numurs |  |
| invoices.buyerField_address | address | adrese |  |
| invoices.vatExempt | VAT exempt (no VAT on this invoice) | Atbrīvots no PVN (šajā rēķinā nav PVN) |  |
| invoices.vatExemptNote | Reason for the exemption | Atbrīvojuma pamatojums |  |
| invoices.vatExemptNoteHint | e.g. the article of the VAT law it falls under; printed on the invoice | piem., PVN likuma pants, uz kuru tas attiecas; tiek drukāts rēķinā |  |
| invoices.vatExemptNoteNeeded | An exempt invoice must say why: write the reason. | Rēķinā bez PVN jānorāda pamatojums: ierakstiet to. |  |
| invoices.couldNotLoad | Invoices could not be loaded. | Rēķinus neizdevās ielādēt. | Не удалось загрузить счета. |

### 4.51. Invoices (loading) (`useInvoices.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| useInvoices.noClinicTheInvoiceCannotBe | No clinic — the invoice cannot be created. | Nav klīnikas — rēķinu nevar izveidot. | Нет клиники — счёт нельзя создать. |
| useInvoices.noClinicThePaymentCannotBe | No clinic — the payment cannot be saved. | Nav klīnikas — maksājumu nevar saglabāt. | Нет клиники — платёж нельзя сохранить. |

### 4.52. Job board (`board.*`, 15)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| board.dMMM | d MMM | d. MMM |  |
| board.thisWeekTotal | this week · {totalCount} total | šonedēļ · kopā {totalCount} |  |
| board.empty | Empty | Tukšs |  |
| board.model | Model | Modelis |  |
| board.rushJob | Rush job | Steidzams darbs |  |
| board.revisions | Revisions | Pārtaisījumi |  |
| board.paid | {hind} € paid | {hind} · apmaksāts |  |
| board.unpaid | {hind} € unpaid | {hind} · neapmaksāts |  |
| board.bridge |  (bridge) |  (tilts) |  |
| board.revision | Revision | Pārtaisījums |  |
| board.original | Original | Oriģināls |  |
| board.unpaid2 | Unpaid | Neapmaksāts |  |
| board.planJobsFilter | From treatment plans · needs setup | No ārstēšanas plāniem · jāiestata |  |
| board.planJobsFilterOff | All jobs | Visi darbi |  |
| board.planJobsBadge | {n} jobs from treatment plans need setup | Darbi no ārstēšanas plāniem, kas jāiestata: {n} |  |

### 4.53. Job case (`jobCase.*`, 1)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobCase.items | Items: {n} | Pozīcijas: {n} |  |

### 4.54. Job conversation (`chat.*`, 1)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| chat.job | job | darbs | работа |

### 4.55. Job costs (`jobCosts.*`, 11)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobCosts.technician | Technician | Zobu tehniķis | Техник |
| jobCosts.designer | Designer | Dizainers | Дизайнер |
| jobCosts.material | Material | Materiāls | Материал |
| jobCosts.consumables | Consumables | Palīgmateriāli | Расходники |
| jobCosts.rush |  ×{m} rush |  ×{m} steidzami |  ×{m} срочность |
| jobCosts.model1 | Model: 1 × {amount} €{tRush} | Modelis: 1 × {amount} €{tRush} | Модель: 1 × {amount} €{tRush} |
| jobCosts.extraPay | Extra pay | Piemaksa | Доплата |
| jobCosts.teeth |  ({tc}/{hambad} teeth) |  ({tc}/{hambad} zobi) |  ({tc}/{hambad} зуб.) |
| jobCosts.capsuleCapsules | `({ mat }: Params) => `${mat.kapsleid} ${mat.kapsleid === 1 ? 'capsule' : 'capsules'}`` | `({ mat }: Params) => count(mat.kapsleid, 'kapsula', 'kapsulas')` | `({ mat }: Params) => `${mat.kapsleid} ${ruPlural(mat.kapsleid, 'капсула', 'капсулы', 'капсул')}`` |
| jobCosts.implantImplants | `({ implants }: Params) => ` (${implants} ${implants === 1 ? 'implant' : 'implants'})`` | `({ implants }: Params) => ` (${count(implants, 'implants', 'implanti')})`` | `({ implants }: Params) => ` (${implants} ${ruPlural(implants, 'имплант', 'импланта', 'имплантов')})`` |
| jobCosts.extraCost | Extra cost | Papildu izmaksas | Доп. расход |

### 4.56. Job page (`jobDetail.*`, 258)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobDetail.costDetails | Details | Sīkāk |  |
| jobDetail.payProjectionNote | What this job pays when it is finished, by the current pay rules. Revisions are paid separately. | Cik šis darbs dos atalgojumā, kad būs pabeigts, pēc pašreizējiem atalgojuma noteikumiem. Pārtaisījumi tiek apmaksāti atsevišķi. |  |
| jobDetail.designerPay | Designer pay | Dizainera atalgojums |  |
| jobDetail.technicianPay | Technician pay | Tehniķa atalgojums |  |
| jobDetail.screwAbutment | Screw / abutment | Skrūve / abatments |  |
| jobDetail.eGMISC1375 | E.g. MIS C1 3.75×11.5mm | piem., MIS C1 3.75×11.5mm |  |
| jobDetail.perTooth | Per tooth | Katram zobam |  |
| jobDetail.different | {differing} different | {differing} atšķiras |  |
| jobDetail.noCode | No code | Nav koda |  |
| jobDetail.costPriceLabCost | Cost price (lab cost) | Pašizmaksa (laboratorijas izmaksas) |  |
| jobDetail.manual | manual | manuāli |  |
| jobDetail.save | Save | Saglabāt |  |
| jobDetail.cancel | Cancel | Atcelt |  |
| jobDetail.editCostManually | Edit {label} cost manually | Labot izmaksas „{label}“ manuāli |  |
| jobDetail.edit | edit | labot |  |
| jobDetail.backToTheRules | Back to the rules | Atpakaļ pie noteikumiem |  |
| jobDetail.rule | rule | noteikums |  |
| jobDetail.technicianHourlyRate | Technician hourly rate | Tehniķa stundas likme |  |
| jobDetail.original | Original | Oriģināls |  |
| jobDetail.totalCost | Total cost | Kopējās izmaksas |  |
| jobDetail.revisions | Revisions | Pārtaisījumi |  |
| jobDetail.revision | Revision | Pārtaisījums |  |
| jobDetail.notPaid | not paid | nav apmaksāts |  |
| jobDetail.inProgress | in progress | procesā |  |
| jobDetail.labour | labour {labour} | darba izmaksas {labour} |  |
| jobDetail.material | material {value} | materiāls {value} |  |
| jobDetail.newConsumables | new consumables {tarvikud} | jauni palīgmateriāli {tarvikud} |  |
| jobDetail.extras | extras {extras} | papildus {extras} |  |
| jobDetail.margin | Margin | Peļņas marža |  |
| jobDetail.freeTextEGTitanium | Free text (e.g. titanium) | Brīvs teksts (piem., titāns) |  |
| jobDetail.client | Client | Klients |  |
| jobDetail.archived |  (archived) |  (arhivēts) |  |
| jobDetail.priceAndPayment | Price and payment | Cena un apmaksa |  |
| jobDetail.priceWasNotCalculatedAutomatically | Price was not calculated automatically | Cena netika aprēķināta automātiski |  |
| jobDetail.enterThePriceManuallyOrSet | Enter the price manually or set it under Settings → Prices. | Ievadiet cenu manuāli vai iestatiet to sadaļā Iestatījumi → Cenas. |  |
| jobDetail.autoCalculation | Auto calculation | Automātisks aprēķins |  |
| jobDetail.tooth | {teeth} × {unit} € / tooth | {teeth} × {unit} € / zobs |  |
| jobDetail.n1PricePerJobJob | `({ form }: Params) => `1 × ${form.too?.trim() \|\| 'job'} (price per job)`` | `({ form }: Params) => `1 × ${form.too?.trim() \|\| 'darbs'} (cena par darbu)`` | `({ form }: Params) => `1 × ${form.too?.trim() \|\| 'работа'} (цена за работу)`` |
| jobDetail.volumePriceFrom | volume price from {alates} | apjoma cena no {alates} |  |
| jobDetail.fullPrice | Full price | Pilna cena |  |
| jobDetail.discountPrice | Discount price | Cena ar atlaidi |  |
| jobDetail.smallTooth | small tooth | mazs zobs |  |
| jobDetail.largeTooth | large tooth | liels zobs |  |
| jobDetail.design | Design | Dizains |  |
| jobDetail.added | Added | Pievienots |  |
| jobDetail.add | Add | Pievienot |  |
| jobDetail.total | Total | Kopā |  |
| jobDetail.copyToPriceField | Copy to price field | Kopēt uz cenas lauku |  |
| jobDetail.costName | Cost name | Izmaksu nosaukums |  |
| jobDetail.addCost | Add cost | Pievienot izmaksas |  |
| jobDetail.totalPrice | Total price (€) | Kopējā cena (€) |  |
| jobDetail.designPrice | Design price (€) | Dizaina cena (€) |  |
| jobDetail.paid | Paid | Apmaksāts |  |
| jobDetail.undo | undo | atsaukt |  |
| jobDetail.addPayment | Add payment | Pievienot maksājumu |  |
| jobDetail.markAsPaid | Mark as paid | Atzīmēt kā apmaksātu |  |
| jobDetail.partlyPaidReceived | Partly paid: {paidSoFar} € received | Daļēji apmaksāts: saņemti {paidSoFar} € |  |
| jobDetail.paymentDate | Payment date | Maksājuma datums |  |
| jobDetail.enterTheNumberOfCapsulesIs | Enter the number of capsules — {masina} is a capsule machine and a finished job's cost price goes into the month's costs. If no capsules were used, enter 0. | Ievadiet kapsulu skaitu — {masina} ir kapsulu iekārta, un pabeigta darba pašizmaksa tiek ieskaitīta mēneša izmaksās. Ja kapsulas netika izmantotas, ievadiet 0. |  |
| jobDetail.savingFailed | Saving failed | Neizdevās saglabāt |  |
| jobDetail.newJob | New job | Jauns darbs |  |
| jobDetail.editJob | Edit job | Labot darbu |  |
| jobDetail.readOnly | Read only: changing a job needs the permission "{perm}". | Tikai lasīšanai: darba mainīšanai vajadzīga atļauja „{perm}“. |  |
| jobDetail.job | Job | Darbs |  |
| jobDetail.revision2 | revision | pārtaisījums |  |
| jobDetail.toothTeeth | `({ n }: Params) => `${n} ${n === 1 ? 'tooth' : 'teeth'}`` | `({ n }: Params) => `${count(n, 'zobs', 'zobi')}`` | `({ n }: Params) => `${n} ${ruPlural(n, 'зуб', 'зуба', 'зубов')}`` |
| jobDetail.delete | Delete? | Dzēst? |  |
| jobDetail.yes | Yes | Jā |  |
| jobDetail.no | No | Nē |  |
| jobDetail.editRevision | Edit revision | Labot pārtaisījumu |  |
| jobDetail.edit2 | Edit | Labot |  |
| jobDetail.cancel2 | Cancel | Atcelt |  |
| jobDetail.createJob | Create job | Izveidot darbu |  |
| jobDetail.status | Status | Statuss |  |
| jobDetail.rushPrice | Rush — price {kiirtooKordaja}× | Steidzams — cena {kiirtooKordaja}× |  |
| jobDetail.rush | Rush | Steidzams |  |
| jobDetail.model | Model | Modelis |  |
| jobDetail.modelID | Model ID | Modeļa ID |  |
| jobDetail.modelJobNo | Model job no.… | Modeļa darba nr.… |  |
| jobDetail.date | Date | Datums |  |
| jobDetail.dueDate | Due date | Termiņš |  |
| jobDetail.time | Time | Laiks |  |
| jobDetail.clientReference | Client reference | Klienta atsauce |  |
| jobDetail.eGA2291 | e.g. A-2291 | piem., A-2291 |  |
| jobDetail.theClinicSOwnCaseNumber | The clinic's own case number. The only reference the tracking link shows. | Klīnikas pašas gadījuma numurs. Vienīgā atsauce, ko rāda izsekošanas saite. |  |
| jobDetail.done | Done | Gatavs |  |
| jobDetail.completionDate | Completion date | Pabeigšanas datums |  |
| jobDetail.whenTheJobWasActuallyFinished | When the job was actually finished. Pay is counted by this date, not by the due date. | Kad darbs faktiski tika pabeigts. Atalgojumu rēķina pēc šī datuma, nevis pēc termiņa. |  |
| jobDetail.delivery | Delivery | Piegāde |  |
| jobDetail.workTypeChooseOneOrMore | Work type (choose one or more) | Darba veids (izvēlieties vienu vai vairākus) |  |
| jobDetail.tooth2 | tooth | zobs |  |
| jobDetail.job2 | job | darbs |  |
| jobDetail.hide | Hide | Paslēpt |  |
| jobDetail.showAll | Show all ({tooTuubidCount}) | Rādīt visus ({tooTuubidCount}) |  |
| jobDetail.designer | Designer: {value} | Dizainers: {value} |  |
| jobDetail.removeBridgeMark | Remove bridge mark | Noņemt tilta atzīmi |  |
| jobDetail.markAsBridge | Mark as bridge | Atzīmēt kā tiltu |  |
| jobDetail.bridge | bridge | tilts |  |
| jobDetail.addAnother | Add another {too} | Pievienot vēl {too} |  |
| jobDetail.remove | Remove | Noņemt |  |
| jobDetail.clickTheTeeth | Click the teeth | Noklikšķiniet uz zobiem |  |
| jobDetail.chooseATypeToMarkTeeth | Choose a type to mark teeth | Izvēlieties veidu, lai atzīmētu zobus |  |
| jobDetail.description | Description | Apraksts |  |
| jobDetail.jobDescription | Job description… | Darba apraksts… |  |
| jobDetail.material2 | Material | Materiāls |  |
| jobDetail.mixedSeeItems | Mixed · see items | Dažādi · skatiet pozīcijas |  |
| jobDetail.mouthMap | Mouth map | Zobu karte |  |
| jobDetail.chooseAWorkItem | choose a work item | izvēlieties darba pozīciju |  |
| jobDetail.shade | Shade: | Tonis: |  |
| jobDetail.chooseAWorkItemFirst | Choose a work item first… | Vispirms izvēlieties darba pozīciju… |  |
| jobDetail.orTypeFreely | Or type freely… | Vai ierakstiet brīvi… |  |
| jobDetail.secondMaterial | Second material | Otrais materiāls |  |
| jobDetail.secondMaterialHint | e.g. a denture's teeth on its base | piem., protēzes zobi uz tās bāzes |  |
| jobDetail.machine | Machine | Iekārta |  |
| jobDetail.capsules | Capsules | Kapsulas |  |
| jobDetail.requiredOnAFinishedJob | Required on a finished job | Obligāti pabeigtam darbam |  |
| jobDetail.clear2 | clear | notīrīt |  |
| jobDetail.theCapsuleCountIsRequiredOn | The capsule count is required on a finished job — it goes into the month's costs. | Pabeigtam darbam obligāti jānorāda kapsulu skaits — tas tiek ieskaitīts mēneša izmaksās. |  |
| jobDetail.leftEmptyItIsCountedBy | Left empty, it is counted by tooth: {hammasteJargi} €. | Ja atstāj tukšu, aprēķina pēc zobiem: {hammasteJargi} €. |  |
| jobDetail.doneBy | Done by | Izpildītājs |  |
| jobDetail.designer2 | Designer | Dizainers |  |
| jobDetail.perWorkItem | per work item | pa darba pozīcijām |  |
| jobDetail.unnamed | Unnamed | Bez nosaukuma |  |
| jobDetail.sprintRayJobNo | SprintRay job no.… | SprintRay darba nr.… |  |
| jobDetail.designID | Design ID | Dizaina ID |  |
| jobDetail.designReference | Design reference… | Dizaina atsauce… |  |
| jobDetail.shadeVITA | Shade (VITA) | Tonis (VITA) |  |
| jobDetail.stumpShadeVITAND | Stump shade (VITA ND) | Celma tonis (VITA ND) |  |
| jobDetail.theShadeOfThePreparedStump | The shade of the prepared stump itself. Under translucent ceramics it shows through the crown — a dark stump needs a different ingot to reach the same final shade. | Paša sagatavotā celma tonis. Zem caurspīdīgas keramikas tas redzams caur kroni — tumšam celmam vajadzīga cita sagatave, lai panāktu to pašu gala toni. |  |
| jobDetail.workTypeAndTeeth | Work type and teeth | Darba veids un zobi |  |
| jobDetail.chooseAWorkTypeAboveTo | Choose a work type above to mark teeth | Izvēlieties darba veidu augšā, lai atzīmētu zobus |  |
| jobDetail.extraServices | Extra services | Papildu pakalpojumi |  |
| jobDetail.extraServicesTotal | Extra services total: | Papildu pakalpojumi kopā: |  |
| jobDetail.notes | Notes | Piezīmes |  |
| jobDetail.addNote | Add note | Pievienot piezīmi |  |
| jobDetail.noNotes | No notes. | Nav piezīmju. |  |
| jobDetail.delete2 | Delete | Dzēst |  |
| jobDetail.deleteNote | Delete note | Dzēst piezīmi |  |
| jobDetail.eGDistalContactPointSlightly | E.g. distal contact point slightly higher… | Piem., distālais kontaktpunkts nedaudz augstāk… |  |
| jobDetail.addRevision | Add revision | Pievienot pārtaisījumu |  |
| jobDetail.duplicateJob | Duplicate job | Dublēt darbu |  |
| jobDetail.duplicate | Duplicate | Dublēt |  |
| jobDetail.print | Print | Drukāt |  |
| jobDetail.rEVISIONDETAILS | REVISION DETAILS | PĀRTAISĪJUMA DATI |  |
| jobDetail.jOBDETAILS | JOB DETAILS | DARBA DATI |  |
| jobDetail.patient | Patient | Pacients |  |
| jobDetail.openProfile | Open profile | Atvērt profilu |  |
| jobDetail.workType | Work type | Darba veids |  |
| jobDetail.teethFDI | Teeth (FDI) | Zobi (FDI) |  |
| jobDetail.quantity | Quantity | Daudzums |  |
| jobDetail.toothTeeth2 | `({ teeth }: Params) => `${teeth} ${teeth === 1 ? 'tooth' : 'teeth'}`` | `({ teeth }: Params) => `${count(teeth, 'zobs', 'zobi')}`` | `({ teeth }: Params) => `${teeth} ${ruPlural(teeth, 'зуб', 'зуба', 'зубов')}`` |
| jobDetail.revisionTime | Revision time | Pārtaisījuma laiks |  |
| jobDetail.jobDate | Job date | Darba datums |  |
| jobDetail.belongsToJob | Belongs to job | Pieder darbam |  |
| jobDetail.pRODUCTIONDETAILS | PRODUCTION DETAILS | IZGATAVOŠANAS DATI |  |
| jobDetail.vITAShade | VITA shade | VITA tonis |  |
| jobDetail.stumpShade | Stump shade | Celma tonis |  |
| jobDetail.sameAsJob | same as job | kā darbā |  |
| jobDetail.pRICEANDPAYMENT | PRICE AND PAYMENT | CENA UN APMAKSA |  |
| jobDetail.jobPrice | Job price | Darba cena |  |
| jobDetail.remakeCostInternal | Remake cost (internal) | Pārtaisīšanas izmaksas (iekšējās) |  |
| jobDetail.allRevisions | All revisions ({revisionsCount}) | Visi pārtaisījumi ({revisionsCount}) |  |
| jobDetail.extraCosts | Extra costs | Papildu izmaksas |  |
| jobDetail.jobTotal | Job total | Darbs kopā |  |
| jobDetail.revisionCostInternal | Revision cost (internal) | Pārtaisījuma izmaksas (iekšējās) |  |
| jobDetail.partlyPaid | Partly paid | Daļēji apmaksāts |  |
| jobDetail.received | Received | Saņemts |  |
| jobDetail.balance | Balance | Atlikums |  |
| jobDetail.unpaid | Unpaid | Neapmaksāts |  |
| jobDetail.paymentCoversTheWholeJobRevision | Payment covers the whole job. Revision costs are the lab's own and are not added to the client's invoice. | Maksājums sedz visu darbu. Pārtaisījumu izmaksas ir pašas laboratorijas izmaksas un netiek pieskaitītas klienta rēķinam. |  |
| jobDetail.jOBHISTORY | JOB HISTORY | DARBA VĒSTURE |  |
| jobDetail.revision3 | Revision {n} | Pārtaisījums {n} |  |
| jobDetail.lastEdited | Last edited | Pēdējoreiz labots |  |
| jobDetail.jobCreated | Job created | Darbs izveidots |  |
| jobDetail.deletePayment | Delete payment | Dzēst maksājumu |  |
| jobDetail.unassignedNoPayCounted | unassigned — no pay counted | nav piešķirts — atalgojums netiek rēķināts |  |
| jobDetail.workItems | Work items | Darba pozīcijas |  |
| jobDetail.bridge2 | bridge | tilts |  |
| jobDetail.theDesignerDidTeethTheTechnician | The designer did teeth {item}; the technician did the rest | Dizainers modelēja zobus {item}; pārējos izgatavoja tehniķis |  |
| jobDetail.design2 | design | dizains |  |
| jobDetail.toothTeeth3 | `({ teethCount }: Params) => `${teethCount} ${teethCount === 1 ? 'tooth' : 'teeth'}`` | `({ teethCount }: Params) => `${count(teethCount, 'zobs', 'zobi')}`` | `({ teethCount }: Params) => `${teethCount} ${ruPlural(teethCount, 'зуб', 'зуба', 'зубов')}`` |
| jobDetail.due | due | termiņš |  |
| jobDetail.arrival | arrival | saņemšana |  |
| jobDetail.missingPayWentByTheDate | missing — pay went by the {fallback} date | nav — atalgojums rēķināts pēc datuma „{fallback}“ |  |
| jobDetail.editCompletionDate | Edit completion date | Labot pabeigšanas datumu |  |
| jobDetail.doneAtDdMMYyyyHH | `({ format, finishedAt }: Params) => `Done ${format(finishedAt, 'dd.MM.yyyy')} at ${format(finishedAt, 'HH:mm')}`` | `({ format, finishedAt }: Params) => `Pabeigts ${format(finishedAt, 'dd.MM.yyyy')} plkst. ${format(finishedAt, 'HH:mm')}`` | `({ format, finishedAt }: Params) => `Готово ${format(finishedAt, 'dd.MM.yyyy')} в ${format(finishedAt, 'HH:mm')}`` |
| jobDetail.jobs | {count} jobs | Darbi: {count} |  |
| jobDetail.alreadyReceived | already received | jau saņemts |  |
| jobDetail.balance2 | balance | atlikums |  |
| jobDetail.payment | Payment | Maksājums |  |
| jobDetail.amount | Amount | Summa |  |
| jobDetail.reference | Reference | Atsauce |  |
| jobDetail.optional | Optional | Nav obligāti |  |
| jobDetail.paymentMethod | Payment method | Maksājuma veids |  |
| jobDetail.addAnotherPaymentMethod | Add another payment method | Pievienot vēl vienu maksājuma veidu |  |
| jobDetail.totalPaid | Total paid | Kopā samaksāts |  |
| jobDetail.partPaymentTheJobStays | Part payment. The job stays  | Daļējs maksājums. Darbs paliek  |  |
| jobDetail.unpaid2 | unpaid | neapmaksāts |  |
| jobDetail.andTheBalanceOf |  and the balance of | , un atlikums |  |
| jobDetail.isStillOwed | is still owed. | vēl jāsamaksā. |  |
| jobDetail.savePartPayment | Save part payment | Saglabāt daļējo maksājumu |  |
| jobDetail.savePayments | Save payments | Saglabāt maksājumus |  |
| jobDetail.selectedToothTeeth | `({ count, selected }: Params) => `${count} ${count === 1 ? 'tooth' : 'teeth'} selected: ${[...selected].join(', ')}`` | `({ count, selected }: Params) => `${count} ${one(count) ? 'zobs izvēlēts' : 'zobi izvēlēti'}: ${[...selected].join(', ')}`` | `({ count, selected }: Params) => `${count} ${ruPlural(count, 'зуб выбран', 'зуба выбрано', 'зубов выбрано')}: ${[...selected].join(', ')}`` |
| jobDetail.clickToSelectTeeth | Click to select teeth | Noklikšķiniet, lai izvēlētos zobus |  |
| jobDetail.noRevisionsAdded | No revisions added | Nav pievienotu pārtaisījumu |  |
| jobDetail.notPaid2 | Not paid | Nav apmaksāts |  |
| jobDetail.broken | Broken: | Salūzis: |  |
| jobDetail.delete3 | Delete? | Dzēst? |  |
| jobDetail.cancelEditing | Cancel editing | Atcelt labošanu |  |
| jobDetail.price | Price: | Cena: |  |
| jobDetail.newShade | New shade: | Jauns tonis: |  |
| jobDetail.newDueDate | New due date: | Jauns termiņš: |  |
| jobDetail.description2 | Description * | Apraksts * |  |
| jobDetail.describeTheChangesNeeded | Describe the changes needed… | Aprakstiet vajadzīgās izmaiņas… |  |
| jobDetail.reason | Reason | Iemesls |  |
| jobDetail.newDueDate2 | New due date | Jauns termiņš |  |
| jobDetail.aRevisionHasItsOwnDue | A revision has its own due date — the calendar shows it on that day, not on the original job's. | Pārtaisījumam ir savs termiņš — kalendārs to rāda tajā dienā, nevis sākotnējā darba dienā. |  |
| jobDetail.price2 | Price (€) | Cena (€) |  |
| jobDetail.sprintRayJobNumber | SprintRay job number… | SprintRay darba numurs… |  |
| jobDetail.newMaterial | New material | Jauns materiāls |  |
| jobDetail.materialForWorkItem | Material for work item | Darba pozīcijas materiāls |  |
| jobDetail.chooseAWorkItemAboveTo | Choose a work item above to set its material | Izvēlieties darba pozīciju augšā, lai norādītu tās materiālu |  |
| jobDetail.sameAsJob2 | Same as job | Kā darbā |  |
| jobDetail.newShade2 | New shade | Jauns tonis |  |
| jobDetail.workTypeAndTeeth2 | Work type and teeth | Darba veids un zobi |  |
| jobDetail.tooth3 | {teethCount} × {amount} €/tooth | {teethCount} × {amount} €/zobs |  |
| jobDetail.job3 | {amount} €/job | {amount} €/darbs |  |
| jobDetail.paid2 | Paid | Apmaksāts |  |
| jobDetail.markBrokenTeeth | Mark broken teeth | Atzīmēt salūzušos zobus |  |
| jobDetail.designFileReference | Design file reference… | Dizaina faila atsauce… |  |
| jobDetail.remakeCost | Remake cost | Pārtaisīšanas izmaksas |  |
| jobDetail.technician | Technician: | Tehniķis: |  |
| jobDetail.design3 | Design: | Dizains: |  |
| jobDetail.noTechnicianAssigned | No technician assigned | Tehniķis nav piešķirts |  |
| jobDetail.technicianHasNoPayRule | Technician has no pay rule | Tehniķim nav atalgojuma noteikuma |  |
| jobDetail.material3 | Material: | Materiāls: |  |
| jobDetail.capsuleCapsules | `({ matDetail }: Params) => ` (${matDetail.kapsleid} ${matDetail.kapsleid === 1 ? 'capsule' : 'capsules'})`` | `({ matDetail }: Params) => ` (${count(matDetail.kapsleid, 'kapsula', 'kapsulas')})`` | `({ matDetail }: Params) => ` (${matDetail.kapsleid} ${ruPlural(matDetail.kapsleid, 'капсула', 'капсулы', 'капсул')})`` |
| jobDetail.newConsumables2 | New consumables: | Jauni palīgmateriāli: |  |
| jobDetail.extraCosts2 | Extra costs: | Papildu izmaksas: |  |
| jobDetail.rush2 | rush | steidzams |  |
| jobDetail.notPaidLabourNotCounted | Not paid — labour not counted | Nav apmaksāts — darba izmaksas netiek rēķinātas |  |
| jobDetail.leftEmptyItIsCountedBy2 | Left empty, it is counted by tooth: | Ja atstāj tukšu, aprēķina pēc zobiem: |  |
| jobDetail.abutmentsConsumables | Abutments / consumables | Abatmenti / palīgmateriāli |  |
| jobDetail.sameOnesReused | Same ones, reused | Tie paši, atkārtoti izmantoti |  |
| jobDetail.newOnesOrdered | New ones ordered | Pasūtīti jauni |  |
| jobDetail.reusedAbutmentsAreInThePatient | Reused abutments are in the patient's mouth and cost nothing. The unit price comes from Settings → Prices → | Atkārtoti izmantotie abatmenti jau ir pacienta mutē un neko nemaksā. Vienības cena tiek ņemta no Iestatījumi → Cenas → |  |
| jobDetail.workType2 | work type | darba veids |  |
| jobDetail.tooth4 | /tooth. | /zobs. |  |
| jobDetail.nameEGScrew | Name (e.g. screw) | Nosaukums (piem., skrūve) |  |
| jobDetail.freeTextEGBleach1 | Free text (e.g. Bleach 1) | Brīvs teksts (piem., Bleach 1) |  |
| jobDetail.tooth5 | / tooth | / zobs |  |
| jobDetail.job4 | / job | / darbs |  |
| jobDetail.addWorkType | Add work type ({typesCount}) | Pievienot darba veidu ({typesCount}) |  |
| jobDetail.chooseAWorkItemToMark | Choose a work item to mark teeth | Izvēlieties darba pozīciju, lai atzīmētu zobus |  |
| jobDetail.teeth | Teeth | Zobi |  |
| jobDetail.emptyNotPaid | Empty (not paid) | Tukšs (nav apmaksāts) |  |
| jobDetail.missingTeeth | Missing teeth | Trūkstošie zobi |  |
| jobDetail.howMade | How it is made | Kā tas tiek izgatavots |  |

### 4.57. Jobs (`jobs.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobs.paidThroughPlan | Paid by the patient through treatment plan v{version} | Apmaksā pacients saskaņā ar ārstēšanas plānu v{version} |  |
| jobs.planLabCost | The lab's cost of this job: {cost} | Šī darba izmaksas laboratorijai: {cost} |  |

### 4.58. Licence banner (`licenseBanner.*`, 8)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| licenseBanner.licenceExpired | Licence expired. | Licences derīguma termiņš beidzies. | Срок действия лицензии истёк. |
| licenseBanner.theAppKeepsWorkingForMore | `({ status }: Params) => `The app keeps working for ${status.graceLeft} more ${status.graceLeft === 1 ? 'day' : 'days'}, then becomes read-only — you can still view everything.`` | `({ status }: Params) => `Lietotne darbosies vēl ${count(status.graceLeft, 'dienu', 'dienas')}, pēc tam tā būs tikai lasīšanai — visu joprojām varēs apskatīt.`` | `({ status }: Params) => `Приложение будет работать ещё ${status.graceLeft} ${ruPlural(status.graceLeft, 'день', 'дня', 'дней')}, затем перейдёт в режим только для чтения — вы по-прежнему сможете всё просматривать.`` |
| licenseBanner.enterANewKey | Enter a new key | Ievadiet jaunu atslēgu | Ввести новый ключ |
| licenseBanner.dismiss | Dismiss | Aizvērt | Скрыть |
| licenseBanner.noLicenceKey | No licence key. | Nav licences atslēgas. | Нет лицензионного ключа. |
| licenseBanner.licenceKeyIsNotValid | Licence key is not valid. | Licences atslēga nav derīga. | Лицензионный ключ недействителен. |
| licenseBanner.theAppIsReadOnlyAll | The app is read-only — all data is visible, but nothing can be changed. | Lietotne ir tikai lasīšanai — visi dati ir redzami, bet neko nevar mainīt. | Приложение работает только для чтения — все данные видны, но ничего нельзя изменить. |
| licenseBanner.enterKey | Enter key | Ievadīt atslēgu | Ввести ключ |

### 4.59. Licence updated (`licenceUpdated.*`, 9)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| licenceUpdated.title | Licence updated. | Licence atjaunināta. | Лицензия обновлена. |
| licenceUpdated.modulesAdded | Added: {modules} | Pievienoti: {modules} | Добавлено: {modules} |
| licenceUpdated.modulesRemoved | Removed: {modules} | Noņemti: {modules} | Убрано: {modules} |
| licenceUpdated.seats | Users: {from} → {to} | Lietotāji: {from} → {to} | Пользователи: {from} → {to} |
| licenceUpdated.validUntil | Valid until: {from} → {to} | Derīga līdz: {from} → {to} | Действует до: {from} → {to} |
| licenceUpdated.plan | Plan: {from} → {to} | Plāns: {from} → {to} | Тариф: {from} → {to} |
| licenceUpdated.none | none | nav | нет |
| licenceUpdated.sameTerms | The same modules, users and dates, newly issued. | Tie paši moduļi, lietotāji un datumi, izsniegti no jauna. | Те же модули, пользователи и сроки, выдана заново. |
| licenceUpdated.open | See the licence | Skatīt licenci | Посмотреть лицензию |

### 4.60. Notifications (`notifications.*`, 55)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| notifications.channelSaveFailed | Could not save. Try again. | Neizdevās saglabāt. Mēģiniet vēlreiz. | Не удалось сохранить. Попробуйте снова. |
| notifications.pushHelp | On every phone where notifications are turned on in the Wivo phone app (Settings). | Katrā tālrunī, kurā Wivo tālruņa lietotnē (Iestatījumi) ir ieslēgti paziņojumi. | На каждый телефон, где в приложении Wivo для телефона включены уведомления (Настройки). |
| notifications.pushMe | Push to my phones | Sūtīt uz maniem tālruņiem | Push-уведомления на мои телефоны |
| notifications.channelsHelp | Everything always appears in the bell. Choose where else it reaches you. | Viss vienmēr parādās zem zvaniņa. Izvēlieties, kur vēl tas jūs sasniedz. | Всё всегда появляется в колокольчике. Выберите, куда ещё будут приходить уведомления. |
| notifications.channelsTitle | My notifications | Mani paziņojumi | Мои уведомления |
| notifications.assignedDesigner | You are the designer on job {code} | Jūs esat dizainers darbā {code} | Вы дизайнер в работе {code} |
| notifications.assignedTechnician | You are the technician on job {code} | Jūs esat zobu tehniķis darbā {code} | Вы техник в работе {code} |
| notifications.remakeReachedStage | A remake on job {code} is now in {stage} | Darba {code} pārtaisījums tagad ir posmā {stage} | Переделка по работе {code} теперь на этапе {stage} |
| notifications.reachedStage | Job {code} is now in {stage} | Darbs {code} tagad ir posmā {stage} | Работа {code} теперь на этапе {stage} |
| notifications.stageProgress | Job {code} moved to {stage} | Darbs {code} pārvietots uz posmu {stage} | Работа {code} перешла на этап {stage} |
| notifications.newJobOnStage | New job {code}: you are on {stage} | Jauns darbs {code}: jūs esat posmā {stage} | Новая работа {code}: вы на этапе {stage} |
| notifications.putOnStage | You were put on {stage} of job {code} | Jūs norīkoja darba {code} posmā {stage} | Вас назначили на этап {stage} работы {code} |
| notifications.newJobOnStages | New job {code}: you are on its stages {stages} | Jauns darbs {code}: jūs esat tā posmos {stages} | Новая работа {code}: вы на её этапах {stages} |
| notifications.putOnStages | You were put on job {code}'s stages {stages} | Jūs norīkoja darba {code} posmos {stages} | Вас назначили на этапы {stages} работы {code} |
| notifications.filesAdded | New files on job {code} | Jauni faili darbā {code} | Новые файлы в работе {code} |
| notifications.emailHelp | The e-mail contains only the job code and a link, never patient details. | E-pastā ir tikai darba kods un saite, nekad pacienta dati. | В письме только код работы и ссылка, никогда — данные пациента. |
| notifications.emailMe | E-mail me the same notifications | Sūtīt man tos pašus paziņojumus e-pastā | Присылать мне те же уведомления по эл. почте |
| notifications.emailNoAddress | This account has no e-mail address, so notifications reach you in the bell and by push only. Add one to get them by e-mail too and to reset your own password. | Šim kontam nav e-pasta adreses, tāpēc paziņojumi jūs sasniedz tikai zem zvaniņa un kā push paziņojumi. Pievienojiet adresi, lai tos saņemtu arī e-pastā un varētu pats atiestatīt savu paroli. | У этой учётной записи нет адреса эл. почты, поэтому уведомления приходят только в колокольчик и push-уведомлениями. Добавьте адрес, чтобы получать их и по эл. почте, а также самостоятельно сбрасывать пароль. |
| notifications.question | New question on job {code} | Jauns jautājums darbā {code} | Новый вопрос по работе {code} |
| notifications.handedOver | Job {code} was handed over to you | Darbs {code} tika nodots jums | Работа {code} передана вам |
| notifications.jobShared | {from} shared job {code} with you | {from} kopīgoja ar jums darbu {code} | {from} поделился(ась) с вами работой {code} |
| notifications.none | Nothing new. | Nekā jauna. | Ничего нового. |
| notifications.markAllRead | Mark all read | Atzīmēt visus kā izlasītus | Отметить всё прочитанным |
| notifications.notifications | Notifications | Paziņojumi | Уведомления |
| notifications.mfaRemoved | Authenticator "{name}" was removed from your account | Autentifikators „{name}“ tika noņemts no jūsu konta | Аутентификатор «{name}» удалён из вашей учётной записи |
| notifications.mfaRemovedLast | Your last authenticator was removed and you were signed out everywhere | Jūsu pēdējais autentifikators tika noņemts, un jūs tikāt izrakstīts visur | Ваш последний аутентификатор удалён, и выполнен выход на всех устройствах |
| notifications.mfaReset | {by} reset your two-factor sign-in: {reason} | {by} atiestatīja jūsu divu faktoru pieteikšanos: {reason} | {by} сбросил(а) ваш двухфакторный вход: {reason} |
| notifications.updateInstalled | Wivo was updated to {version} | Wivo atjaunināts uz {version} | Wivo обновлён до версии {version} |
| notifications.updateFailed | The update to Wivo {version} failed. Nothing was changed. | Atjaunināšana uz Wivo {version} neizdevās. Nekas netika mainīts. | Обновление до Wivo {version} не удалось. Ничего не изменено. |
| notifications.updateStale | Wivo can't confirm that this clinic has the latest updates | Wivo nevar apstiprināt, ka šai klīnikai ir jaunākie atjauninājumi | Wivo не может подтвердить, что у этой клиники установлены последние обновления |
| notifications.mailQuotaDaily | Today's e-mail limit is reached. Notification e-mails wait, and invites and password links cannot be sent until it resets. The bell and phone notifications still work. | Šodienas e-pastu limits ir sasniegts. Paziņojumu e-pasti gaida, un ielūgumus un paroles saites nevar nosūtīt, līdz limits atjaunosies. Paziņojumi zem zvaniņa un tālrunī joprojām darbojas. | Дневной лимит писем исчерпан. Письма-уведомления ждут, а приглашения и ссылки для пароля нельзя отправить, пока лимит не обновится. Колокольчик и уведомления на телефон работают. |
| notifications.mailQuotaMonthly | This month's e-mail limit is reached. Notification e-mails wait, and invites and password links cannot be sent until it resets. The bell and phone notifications still work. | Šī mēneša e-pastu limits ir sasniegts. Paziņojumu e-pasti gaida, un ielūgumus un paroles saites nevar nosūtīt, līdz limits atjaunosies. Paziņojumi zem zvaniņa un tālrunī joprojām darbojas. | Месячный лимит писем исчерпан. Письма-уведомления ждут, а приглашения и ссылки для пароля нельзя отправить, пока лимит не обновится. Колокольчик и уведомления на телефон работают. |
| notifications.clientOrder | A new order from outside | Jauns pasūtījums no ārpuses |  |
| notifications.clientRequest | Someone asks to connect through Wivo Network | Kāds lūdz savienoties caur Wivo Network |  |
| notifications.jobAdjust | Job {code} needs adjustment | Darbu {code} vajag koriģēt |  |
| notifications.clientFitted | The client says {ref} fitted | Klients ziņo, ka {ref} ir uzstādīts |  |
| notifications.clientAdjust | The client says {ref} needs adjustment | Klients ziņo, ka {ref} vajag koriģēt |  |
| notifications.clientMessage | A client wrote on order {ref} | Klients rakstīja par pasūtījumu {ref} |  |
| notifications.clientApproved | The client approved {ref} | Klients apstiprināja {ref} |  |
| notifications.clientChanges | The client asks for changes on {ref} | Klients lūdz izmaiņas: {ref} |  |
| notifications.invoiceReady | Invoice ready to check: {client} | Rēķins gaida pārbaudi: {client} |  |
| notifications.invoiceReadyWhy | Invoice ready to check: {client} ({why}) | Rēķins gaida pārbaudi: {client} ({why}) |  |
| notifications.autoInvoiceFailed | An automatic invoice could not be made. Make it by hand from Clients. | Automātisko rēķinu neizdevās izveidot. Izveidojiet to manuāli sadaļā Klienti. |  |
| notifications.clientPriceApproved | The client approved the price for {ref} ({price}): the job has started | Klients apstiprināja cenu pasūtījumam {ref} ({price}): darbs ir sākts |  |
| notifications.clientPriceDeclined | The client declined the price for {ref} ({price}) | Klients noraidīja cenu pasūtījumam {ref} ({price}) |  |
| notifications.deliveryProblemOrder | Delivery problem on {ref}: {reason} | Piegādes problēma pasūtījumam {ref}: {reason} |  |
| notifications.deliveryProblem | Delivery problem on job {code}: {reason} | Piegādes problēma darbam {code}: {reason} |  |
| notifications.problemResolved | The delivery problem on job {code} was resolved | Darba {code} piegādes problēma ir atrisināta |  |
| notifications.receivedReminder | Did job {code} arrive? Mark it received | Vai darbs {code} ir pienācis? Atzīmējiet to kā saņemtu |  |
| notifications.everyStage | E-mail me for every stage of jobs I am on | Sūtīt man e-pastu par katru to darbu posmu, kuros piedalos | Присылать мне письмо о каждом этапе работ, в которых я участвую |
| notifications.everyStageHelp | One e-mail each time such a job moves to another stage. Without this, only your own turn is e-mailed. | Viens e-pasts katru reizi, kad šāds darbs pāriet uz citu posmu. Bez šī e-pastu saņemat tikai tad, kad pienāk jūsu kārta. | Одно письмо каждый раз, когда такая работа переходит на другой этап. Без этого по эл. почте приходит только ваша очередь. |
| notifications.optionAssigned | You make {options} on job {code} | Jūs izgatavojat {options} darbā {code} |  |
| notifications.stepOverdue | {stage} on job {code} is past its due date | Darba {code} posmam {stage} ir nokavēts termiņš |  |
| notifications.planJob | New job from plan: {patient}, {work}, due {due} | Jauns darbs no plāna: {patient}, {work}, termiņš {due} |  |
| notifications.planJobNoDue | New job from plan: {patient}, {work} | Jauns darbs no plāna: {patient}, {work} |  |

### 4.61. Online booking services (`publicServices.*`, 3)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| publicServices.visitCount | {n} visits | Vizītes: {n} | Визитов: {n} |
| publicServices.exclVat | excl. VAT | bez PVN | без НДС |
| publicServices.inclVat | incl. VAT | ar PVN | с НДС |

### 4.62. Option doers (`optionDoers.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| optionDoers.title | Options and who makes them | Opcijas un kas tās izgatavo |  |
| optionDoers.technician | the technician | zobu tehniķis |  |
| optionDoers.madeBy | Made by {name}. Click to change. | Izgatavo {name}. Noklikšķiniet, lai mainītu. |  |
| optionDoers.madeByTechnician | Made by the job's technician ({name}). Click to choose someone else. | Izgatavo darba zobu tehniķis ({name}). Noklikšķiniet, lai izvēlētos kādu citu. |  |
| optionDoers.whoMakes | Who makes {option}? | Kas izgatavo {option}? |  |
| optionDoers.technicianDefault | The job's technician ({name}) | Darba zobu tehniķis ({name}) |  |

### 4.63. Overview (`overview.*`, 58)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| overview.noDentistSet | No dentist set | Zobārsts nav norādīts | Стоматолог не указан |
| overview.unnamed | Unnamed | Bez nosaukuma | Без имени |
| overview.todaySPlan | Today's plan | Šodienas plāns | План на сегодня |
| overview.dayPlan | Day plan | Dienas plāns | План дня |
| overview.dMMMMYyyy | d MMMM yyyy | d MMMM yyyy | d MMMM yyyy |
| overview.noDueDatesOrVisitsOn | No due dates or visits on this day | Šajā dienā nav termiņu vai vizīšu | В этот день нет сроков и визитов |
| overview.dueJobJobs | `({ totalJobs }: Params) => `${totalJobs} ${totalJobs === 1 ? 'job' : 'jobs'} due`` | `({ totalJobs }: Params) => `Termiņš: ${count(totalJobs, 'darbs', 'darbi')}`` | `({ totalJobs }: Params) => `${totalJobs} ${ruPlural(totalJobs, 'работа', 'работы', 'работ')} к сдаче`` |
| overview.visitVisits | `({ totalVisits }: Params) => `${totalVisits} ${totalVisits === 1 ? 'visit' : 'visits'}`` | `({ totalVisits }: Params) => `${count(totalVisits, 'vizīte', 'vizītes')}`` | `({ totalVisits }: Params) => `${totalVisits} ${ruPlural(totalVisits, 'визит', 'визита', 'визитов')}`` |
| overview.openCalendar | Open calendar | Atvērt kalendāru | Открыть календарь |
| overview.previousDay | Previous day | Iepriekšējā diena | Предыдущий день |
| overview.unspecified | Unspecified | Nenorādīts | Не указано |
| overview.jobJobs | `({ s }: Params) => `${s.jobs.length} ${s.jobs.length === 1 ? 'job' : 'jobs'}`` | `({ s }: Params) => count(s.jobs.length, 'darbs', 'darbi')` | `({ s }: Params) => `${s.jobs.length} ${ruPlural(s.jobs.length, 'работа', 'работы', 'работ')}`` |
| overview.unspecifiedType | Unspecified type | Nenorādīts veids | Вид не указан |
| overview.clickToOpenTheCalendar | Click to open the calendar | Noklikšķiniet, lai atvērtu kalendāru | Нажмите, чтобы открыть календарь |
| overview.clickToOpenTheRevision | Click to open the revision | Noklikšķiniet, lai atvērtu pārtaisījumu | Нажмите, чтобы открыть переделку |
| overview.clickToOpenTheFirstJob | Click to open the first job | Noklikšķiniet, lai atvērtu pirmo darbu | Нажмите, чтобы открыть первую работу |
| overview.nothingOnThisDay | Nothing on this day. | Šajā dienā nekā nav. | В этот день ничего нет. |
| overview.nextDay | Next day | Nākamā diena | Следующий день |
| overview.hello | Hello | Sveiki | Здравствуйте |
| overview.goodMorning | Good morning | Labrīt | Доброе утро |
| overview.goodAfternoon | Good afternoon | Labdien | Добрый день |
| overview.goodEvening | Good evening | Labvakar | Добрый вечер |
| overview.searchResults | search results | meklēšanas rezultāti | результаты поиска |
| overview.allTime | all time | viss laiks | за всё время |
| overview.revisionAdded | Revision added — {value} | Pievienots pārtaisījums — {value} | Переделка добавлена — {value} |
| overview.noteAdded | Note added — {value} | Pievienota piezīme — {value} | Заметка добавлена — {value} |
| overview.markedDone | {value} marked done | {value} atzīmēts kā pabeigts | {value} — отмечено как готово |
| overview.eEEEDMMMMYyyy | EEEE, d MMMM yyyy | EEEE, d. MMMM yyyy | EEEE, d MMMM yyyy |
| overview.jobsTotal | Jobs total | Darbi kopā | Всего работ |
| overview.comparedWithLastWeek | compared with last week | salīdzinot ar iepriekšējo nedēļu | по сравнению с прошлой неделей |
| overview.dueToday | Due today | Termiņš šodien | Срок сегодня |
| overview.overdueJobIsJobsAre | `({ stats }: Params) => `${stats.overdue.length} ${stats.overdue.length === 1 ? 'job is' : 'jobs are'} overdue`` | `({ stats }: Params) => `${count(stats.overdue.length, 'darbam', 'darbiem')} pārsniegts termiņš`` | `({ stats }: Params) => `${stats.overdue.length} ${ruPlural(stats.overdue.length, 'работа просрочена', 'работы просрочены', 'работ просрочено')}`` |
| overview.goodWorkEveryDueDateHas | Good work! Every due date has been met. | Labs darbs! Visi termiņi ir ievēroti. | Отличная работа! Все сроки соблюдены. |
| overview.teethProduced | Teeth produced | Izgatavotie zobi | Изготовлено зубов |
| overview.outstanding | Outstanding | Nesamaksāts | Остаток к оплате |
| overview.ofTotalValueReceived | of {billedTotal} € total value, {paidTotal} € received | no {billedTotal} € kopvērtības saņemti {paidTotal} € | из общей суммы {billedTotal} €, получено {paidTotal} € |
| overview.paidPartlyUnpaid | {paidCount} paid · {partialCount} partly · {untouchedCount} unpaid | {paidCount} apmaksāti · {partialCount} daļēji · {untouchedCount} neapmaksāti | {paidCount} оплачено · {partialCount} частично · {untouchedCount} не оплачено |
| overview.jOBSTATUS | JOB STATUS | DARBU STATUSS | СТАТУС РАБОТ |
| overview.seeAllJobs | See all jobs | Skatīt visus darbus | Все работы |
| overview.loading | Loading… | Ielādē… | Загрузка… |
| overview.jobJobs2 | `({ stats }: Params) => stats.total === 1 ? 'job' : 'jobs'` | `({ stats }: Params) => one(stats.total) ? 'darbs' : 'darbi'` | `({ stats }: Params) => ruPlural(stats.total, 'работа', 'работы', 'работ')` |
| overview.dUETODAY | DUE TODAY | TERMIŅŠ ŠODIEN | СРОК СЕГОДНЯ |
| overview.noJobsDueToday | No jobs due today. | Šodien nav neviena darba ar termiņu. | Сегодня нет работ со сроком. |
| overview.rECENTACTIVITY | RECENT ACTIVITY | PĒDĒJĀS DARBĪBAS | ПОСЛЕДНИЕ ДЕЙСТВИЯ |
| overview.noActivity | No activity. | Nav darbību. | Действий нет. |
| overview.todayHHMm | `({ format, d }: Params) => `Today ${format(d, 'HH:mm')}`` | `({ format, d }: Params) => `Šodien ${format(d, 'HH:mm')}`` | `({ format, d }: Params) => `Сегодня ${format(d, 'HH:mm')}`` |
| overview.machines | Machines | Iekārtas | Машины |
| overview.noMachineAssigned | No machine assigned | Iekārta nav piešķirta | Машина не назначена |
| overview.jobsInProgressPerMachine | jobs in progress per machine | darbi procesā katrā iekārtā | работы в процессе по машинам |
| overview.materials | Materials | Materiāli | Материалы |
| overview.materialMaterials | `({ settings }: Params) => `${Object.keys(settings.materialPrices).length} ${Object.keys(settings.materialPrices).length === 1 ? 'material' : 'materials'}`` | `({ settings }: Params) => count(Object.keys(settings.materialPrices).length, 'materiāls', 'materiāli')` | `({ settings }: Params) => `${Object.keys(settings.materialPrices).length} ${ruPlural(Object.keys(settings.materialPrices).length, 'материал', 'материала', 'материалов')}`` |
| overview.inThePriceListSettingsPrices | in the price list — Settings → Prices | cenrādī — Iestatījumi → Cenas | в прайс-листе — Настройки → Цены |
| overview.inProduction | In production | Izgatavošanā | В производстве |
| overview.inProgressJobJobs | `({ stats }: Params) => `${stats.inProduction} ${stats.inProduction === 1 ? 'job' : 'jobs'} in progress`` | `({ stats }: Params) => `${count(stats.inProduction, 'darbs', 'darbi')} procesā`` | `({ stats }: Params) => `${stats.inProduction} ${ruPlural(stats.inProduction, 'работа', 'работы', 'работ')} в процессе`` |
| overview.done | {value} done | Pabeigti: {value} | {value} готово |
| overview.todaySDueDates | Today’s due dates | Šodienas termiņi | Сроки на сегодня |
| overview.jobJobs3 | `({ stats }: Params) => `${stats.dueToday.length} ${stats.dueToday.length === 1 ? 'job' : 'jobs'}`` | `({ stats }: Params) => count(stats.dueToday.length, 'darbs', 'darbi')` | `({ stats }: Params) => `${stats.dueToday.length} ${ruPlural(stats.dueToday.length, 'работа', 'работы', 'работ')}`` |
| overview.noChange | No change | Bez izmaiņām | Без изменений |

### 4.64. Owner claim (`claim.*`, 24)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| claim.title | Create the owner account | Izveidojiet īpašnieka kontu |  |
| claim.intro | This clinic has no owner yet. Create the owner's account with the claim code you received with the licence. Only you will know the password: Wivo never sees it. | Šai klīnikai vēl nav īpašnieka. Izveidojiet īpašnieka kontu ar īpašnieka kodu, ko saņēmāt kopā ar licenci. Paroli zināsiet tikai jūs: Wivo to nekad neredz. |  |
| claim.email | Owner's e-mail address | Īpašnieka e-pasta adrese |  |
| claim.password | Password | Parole |  |
| claim.passwordAgain | The password again | Parole vēlreiz |  |
| claim.passwordHelp | At least 10 characters. | Vismaz 10 rakstzīmes. |  |
| claim.code | Claim code | Īpašnieka kods |  |
| claim.codeHelp | 16 letters and digits, like K7QM-3VXA-P9DT-HW2C. It works once, for 14 days after the clinic was set up. | 16 burti un cipari, piemēram, K7QM-3VXA-P9DT-HW2C. Tas darbojas vienreiz, 14 dienas pēc klīnikas iestatīšanas. |  |
| claim.create | Create the owner account | Izveidot īpašnieka kontu |  |
| claim.afterHelp | Next, Wivo signs you in and asks you to add an authenticator app on your phone. Nobody can use the clinic's Wivo without it. | Pēc tam Wivo jūs piesaka un lūdz pievienot autentifikatora lietotni jūsu tālrunī. Bez tās neviens nevar izmantot klīnikas Wivo. |  |
| claim.haveAccount | This clinic already has its owner? Sign in | Šai klīnikai jau ir īpašnieks? Pieteikties |  |
| claim.createOwnerLink | New clinic? Create the owner account | Jauna klīnika? Izveidojiet īpašnieka kontu |  |
| claim.badEmail | Enter a valid e-mail address. | Ierakstiet derīgu e-pasta adresi. |  |
| claim.weakPassword | The password must be 10 to 72 characters long. | Parolei jābūt 10 līdz 72 rakstzīmes garai. |  |
| claim.passwordsDiffer | The two passwords are not the same. | Abas paroles nesakrīt. |  |
| claim.badCode | This is not a claim code. It has 16 letters and digits, like K7QM-3VXA-P9DT-HW2C. | Šis nav īpašnieka kods. Tajā ir 16 burti un cipari, piemēram, K7QM-3VXA-P9DT-HW2C. |  |
| claim.wrongCode | That claim code is not right. Tries left before a one-hour lock: {n}. | Šis īpašnieka kods nav pareizs. Atlikušie mēģinājumi līdz bloķēšanai uz stundu: {n}. |  |
| claim.locked | Too many wrong claim codes. Creating the owner account is locked for an hour: try again after {time}. | Pārāk daudz nepareizu īpašnieka kodu. Īpašnieka konta izveide ir bloķēta uz stundu: mēģiniet vēlreiz pēc {time}. |  |
| claim.expired | This claim code has expired: a code works for 14 days. Contact Wivo support for the next step. | Šī īpašnieka koda derīgums ir beidzies: kods darbojas 14 dienas. Sazinieties ar Wivo atbalstu, lai uzzinātu, kā rīkoties tālāk. |  |
| claim.owned | This clinic already has an owner. Sign in, or ask the owner to add you. | Šai klīnikai jau ir īpašnieks. Piesakieties vai palūdziet īpašniekam jūs pievienot. |  |
| claim.emailTaken | This e-mail address already has an account here. Use another address. | Ar šo e-pasta adresi šeit jau ir konts. Izmantojiet citu adresi. |  |
| claim.failed | The owner account could not be created. Try again. | Īpašnieka kontu neizdevās izveidot. Mēģiniet vēlreiz. |  |
| claim.noAnswer | Wivo could not reach your clinic's database. Check the internet connection and try again. | Wivo nevarēja sazināties ar jūsu klīnikas datubāzi. Pārbaudiet interneta savienojumu un mēģiniet vēlreiz. |  |
| claim.readySignIn | The owner account is ready. Sign in with it. | Īpašnieka konts ir gatavs. Piesakieties ar to. |  |

### 4.65. Partners (`partners.*`, 94)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| partners.shareStockSwitchHelp | {name} then sees its own goods on your shelf (quantities, lot, expiry), never your own stock and never which job used them. Changes are logged. | Tad {name} redz savas preces jūsu plauktā (daudzumus, partiju, derīguma termiņu), nekad jūsu pašu krājumus un nekad to, kurā darbā tās izlietotas. Izmaiņas tiek reģistrētas. | Тогда {name} видит свои товары на вашей полке (количество, партия, срок годности), но никогда — ваш собственный склад и в какой работе они использованы. Изменения записываются в журнал. |
| partners.shareStockSwitch | Share stock with this partner | Kopīgot krājumus ar šo partneri | Делиться складом с этим партнёром |
| partners.neverPatientIdentity | Partners see the work, never who the patient is: no name, contacts, birth date or prices. | Partneri redz darbu, nekad to, kas ir pacients: ne vārdu, ne kontaktus, ne dzimšanas datumu, ne cenas. | Партнёры видят работу, но никогда — кто пациент: ни имени, ни контактов, ни даты рождения, ни цен. |
| partners.revisionN | Revision {n} | Pārtaisījums {n} | Переделка {n} |
| partners.revisions | Revisions | Pārtaisījumi | Переделки |
| partners.attachFile | Attach a file | Pievienot failu | Прикрепить файл |
| partners.removeAttachment | Remove the file from the comment | Noņemt failu no komentāra | Убрать файл из комментария |
| partners.attachmentFailed | The file did not upload. Retry it under the job's files, or remove it from the comment. | Fails netika augšupielādēts. Mēģiniet vēlreiz darba failos vai noņemiet to no komentāra. | Файл не загрузился. Повторите в файлах работы или уберите его из комментария. |
| partners.endConfirm | End this partnership? No new jobs can be shared; jobs already shared stay read-only for the partner for 90 days. | Beigt šo sadarbību? Jaunus darbus kopīgot vairs nevarēs; jau kopīgotie darbi partnerim paliek pieejami tikai lasīšanai 90 dienas. | Завершить это партнёрство? Новыми работами делиться будет нельзя; уже общие работы остаются доступными партнёру только для чтения в течение 90 дней. |
| partners.end | End | Beigt | Завершить |
| partners.resume | Resume | Atsākt | Возобновить |
| partners.pause | Pause | Apturēt | Приостановить |
| partners.confirmTerms | Confirm terms | Apstiprināt noteikumus | Подтвердить условия |
| partners.stockShared | stock shared | krājumi kopīgoti | склад общий |
| partners.acceptTerms | Accept these terms | Pieņemt šos noteikumus | Принять эти условия |
| partners.dpaPlaceholder | e.g. DPA-2026-11, signed 1.11.2026 | piem., DPA-2026-11, parakstīts 1.11.2026 | напр. DPA-2026-11, подписан 1.11.2026 |
| partners.dpaReference | Signed data processing agreement (reference) | Parakstīts datu apstrādes līgums (atsauce) | Подписанный договор об обработке данных (номер) |
| partners.roles | Roles | Lomas | Роли |
| partners.shareStock | Share stock (consignment goods in each other's stores) | Kopīgot krājumus (konsignācijas preces vienam otra noliktavās) | Общий склад (консигнационные товары на складах друг друга) |
| partners.invitedBy | Invited by {name} ({country}), registry code {reg}. | Uzaicināja {name} ({country}), reģistrācijas numurs {reg}. | Приглашение от {name} ({country}), регистрационный код {reg}. |
| partners.check | Check | Pārbaudīt | Проверить |
| partners.inviteCode | Invite code | Uzaicinājuma kods | Код приглашения |
| partners.haveACode | Have a code from another clinic? | Vai jums ir kods no citas klīnikas? | Есть код от другой клиники? |
| partners.acceptedWaiting | Accepted. The inviting clinic confirms next, then Wivo approves. | Pieņemts. Tālāk apstiprina uzaicinātāja klīnika, pēc tam Wivo. | Принято. Далее подтверждает приглашающая клиника, затем одобряет Wivo. |
| partners.codeNotValid | This code is not valid, has expired or was already used. | Šis kods nav derīgs, tam beidzies termiņš vai tas jau izmantots. | Этот код недействителен, истёк или уже использован. |
| partners.createInviteCode | Create invite code | Izveidot uzaicinājuma kodu | Создать код приглашения |
| partners.shownOnce | Shown only now — it is not stored. | Redzams tikai tagad — tas netiek saglabāts. | Показывается только сейчас — он не сохраняется. |
| partners.copy | Copy | Kopēt | Копировать |
| partners.inviteHelp | Creates a one-time code, valid for 7 days. Give it to the other clinic outside Wivo — by phone or e-mail. | Izveido vienreizēju kodu, kas derīgs 7 dienas. Nododiet to otrai klīnikai ārpus Wivo — pa tālruni vai e-pastu. | Создаёт одноразовый код, действующий 7 дней. Передайте его другой клинике вне Wivo — по телефону или e-mail. |
| partners.inviteAPartner | Invite a partner | Uzaicināt partneri | Пригласить партнёра |
| partners.noPartnershipsYet | No partnerships yet. | Sadarbību vēl nav. | Партнёрств пока нет. |
| partners.yourPartnerships | Your partnerships | Jūsu sadarbības | Ваши партнёрства |
| partners.partnershipsIntro | A partnership lets you share chosen jobs with another clinic. A code alone grants nothing: both admins confirm the terms, Wivo approves, and no data moves until you share a specific job. | Sadarbība ļauj kopīgot izvēlētus darbus ar citu klīniku. Kods vien neko nepiešķir: abu klīniku administratori apstiprina noteikumus, Wivo dod atļauju, un nekādi dati netiek nodoti, kamēr nekopīgojat konkrētu darbu. | Партнёрство позволяет делиться выбранными работами с другой клиникой. Один код ничего не даёт: оба администратора подтверждают условия, Wivo одобряет, и никакие данные не передаются, пока вы не поделитесь конкретной работой. |
| partners.partnerships | Partnerships | Sadarbības | Партнёрства |
| partners.tooManyCodes | Too many wrong codes. Try again in an hour. | Pārāk daudz nepareizu kodu. Mēģiniet vēlreiz pēc stundas. | Слишком много неверных кодов. Попробуйте снова через час. |
| partners.needMfa | Two-factor sign-in is required. Sign out and in again with your authenticator code. If Wivo did not ask for a code, two-factor sign-in is not switched on for this project yet. | Nepieciešama divpakāpju pieteikšanās. Izejiet un piesakieties vēlreiz ar autentifikatora kodu. Ja Wivo neprasīja kodu, divpakāpju pieteikšanās šim projektam vēl nav ieslēgta. | Требуется двухфакторный вход. Выйдите и войдите снова с кодом из аутентификатора. Если Wivo не запросил код, двухфакторный вход для этого проекта ещё не включён. |
| partners.statusEnded | Ended | Beigusies | Завершено |
| partners.statusSuspended | Paused | Apturēta | Приостановлено |
| partners.statusActive | Active | Aktīva | Активно |
| partners.statusAwaitingWivo | Waiting for Wivo to approve | Gaida Wivo apstiprinājumu | Ожидает одобрения Wivo |
| partners.statusAwaitingInviter | Waiting for the inviting clinic to confirm | Gaida uzaicinātājas klīnikas apstiprinājumu | Ожидает подтверждения приглашающей клиники |
| partners.partnerJobs | Partner jobs | Partneru darbi | Работы партнёров |
| partners.changesGoThroughQuestions | You cannot edit a shared job. Ask in the thread below if something needs to change. | Kopīgotu darbu nevar labot. Ja kaut kas jāmaina, jautājiet sarakstē zemāk. | Общую работу нельзя редактировать. Если что-то нужно изменить, спросите в обсуждении ниже. |
| partners.workItems | Work items | Darba pozīcijas | Позиции работы |
| partners.description | Description | Apraksts | Описание |
| partners.yourPrice | Your price | Jūsu cena | Ваша цена |
| partners.patientAge | Patient age | Pacienta vecums | Возраст пациента |
| partners.shade | Shade | Tonis | Цвет |
| partners.material | Material | Materiāls | Материал |
| partners.close | Close | Aizvērt | Закрыть |
| partners.job | Job | Darbs | Работа |
| partners.openQuestionsCount | `({ n }: Params) => `${n} open ${n === 1 ? 'question' : 'questions'}`` | `({ n }: Params) => count(Number(n), 'atvērts jautājums', 'atvērti jautājumi')` | `({ n }: Params) => `${n} ${ruPlural(n, 'открытый вопрос', 'открытых вопроса', 'открытых вопросов')}`` |
| partners.handOverTo | Hand over to {next} | Nodot: {next} | Передать: {next} |
| partners.due | Due | Termiņš | Срок |
| partners.stage | Stage | Posms | Этап |
| partners.teethHeader | Teeth | Zobi | Зубы |
| partners.work | Work | Darbs | Работа |
| partners.from | From | No | От |
| partners.code | Code | Kods | Код |
| partners.nothingSharedYet | No partner has shared a job with you yet. | Neviens partneris vēl nav kopīgojis ar jums darbu. | Ни один партнёр ещё не поделился с вами работой. |
| partners.noJobMatches | No shared job has that code. | Nevienam kopīgotam darbam nav šāda koda. | Нет общей работы с таким кодом. |
| partners.searchByJobCode | Search by job code | Meklēt pēc darba koda | Поиск по коду работы |
| partners.sharedWithUs | Shared with us | Kopīgoti ar mums | Переданные нам |
| partners.send | Send | Nosūtīt | Отправить |
| partners.askAsQuestion | Ask as a question (shows a flag on the card) | Uzdot kā jautājumu (kartītē parādās karodziņš) | Задать как вопрос (на карточке появится флажок) |
| partners.writeAComment | Write a comment… | Rakstiet komentāru… | Напишите комментарий… |
| partners.markAnswered | Mark answered | Atzīmēt kā atbildētu | Отметить как отвеченный |
| partners.openQuestion | Open question | Atvērts jautājums | Открытый вопрос |
| partners.answered | Answered | Atbildēts | Отвечен |
| partners.noCommentsYet | No comments yet. | Komentāru vēl nav. | Комментариев пока нет. |
| partners.loading | Loading… | Ielādē… | Загрузка… |
| partners.commentsAndQuestions | Comments and questions | Komentāri un jautājumi | Комментарии и вопросы |
| partners.jobCreatedShareFailed | The job was created, but sharing it with the partner failed: {e}. Share it again from the job. | Darbs tika izveidots, bet to neizdevās kopīgot ar partneri: {e}. Kopīgojiet to vēlreiz no darba. | Работа создана, но поделиться ею с партнёром не удалось: {e}. Поделитесь ею снова из работы. |
| partners.shareIncomplete | Finish the partner assignment, or untick it. | Pabeidziet partnera norīkošanu vai noņemiet atzīmi. | Завершите назначение партнёра или снимите отметку. |
| partners.partnerPriceHelp | What you pay the partner for this job. The partner sees this, never the patient's price. | Ko jūs maksājat partnerim par šo darbu. Partneris redz šo cenu, nekad pacienta cenu. | Сколько вы платите партнёру за эту работу. Партнёр видит эту сумму, но никогда — цену для пациента. |
| partners.partnerPrice | Partner's price (€) | Partnera cena (€) | Цена партнёра (€) |
| partners.consentRequired | A referral cannot be sent without this mark. | Nosūtījumu nevar nosūtīt bez šīs atzīmes. | Без этой отметки направление отправить нельзя. |
| partners.consentHelp | Saved with your name and the time. | Tiek saglabāts ar jūsu vārdu un laiku. | Сохраняется с вашим именем и временем. |
| partners.patientInformedAndAgreed | Patient informed and agreed | Pacients informēts un piekrīt | Пациент проинформирован и согласен |
| partners.chooseAtLeastOneStage | Choose at least one stage. | Izvēlieties vismaz vienu posmu. | Выберите хотя бы один этап. |
| partners.stagesForPartner | Stages the partner does | Posmi, ko veic partneris | Этапы, которые делает партнёр |
| partners.referralHelp | The patient goes to the partner, who still sees only the work, never the patient's name or contacts. The patient brings their own records ("Export for the patient" on their patient card). Needs the patient's consent. | Pacients dodas pie partnera, kurš joprojām redz tikai darbu, nekad pacienta vārdu vai kontaktus. Pacients ņem līdzi savus dokumentus („Eksports pacientam” viņa pacienta kartē). Nepieciešama pacienta piekrišana. | Пациент идёт к партнёру, который по-прежнему видит только работу и никогда не видит имя или контакты пациента. Пациент приносит свои документы сам («Экспорт для пациента» в его карточке пациента). Нужно согласие пациента. |
| partners.labWorkHelp | The partner sees the work, the teeth and the patient's age — not the name, contacts or prices. | Partneris redz darbu, zobus un pacienta vecumu — ne vārdu, kontaktus vai cenas. | Партнёр видит работу, зубы и возраст пациента — но не имя, контакты и цены. |
| partners.referral | Referral | Nosūtījums | Направление |
| partners.labWork | Lab work | Laboratorijas darbs | Лабораторная работа |
| partners.caseType | Case type | Gadījuma veids | Тип случая |
| partners.role | Role | Loma | Роль |
| partners.choose | Choose… | Izvēlieties… | Выберите… |
| partners.choosePartner | Choose the partner. | Izvēlieties partneri. | Выберите партнёра. |
| partners.partner | Partner | Partneris | Партнёр |
| partners.assignStagesToAPartner | Assign stages to a partner | Norīkot posmus partnerim | Передать этапы партнёру |
| partners.roleSupplier | Supplier | Piegādātājs | Поставщик |
| partners.roleSurgery | Surgery | Ķirurģija | Хирургия |
| partners.roleDesign | Design | Dizains | Дизайн |

### 4.66. Patient (words) (`patient.*`, 3)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| patient.allowed | Allowed | Atļauts | Разрешено |
| patient.declined | Declined | Atteikts | Отказано |
| patient.notAsked | Not asked | Nav jautāts | Не спрашивали |

### 4.67. Patients and the patient card (`patients.*`, 282)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| patients.exportHelp | A PDF of their record and jobs, and their files, in one ZIP. The export is logged. | PDF ar pacienta ierakstu un darbiem, kā arī pacienta faili vienā ZIP. Eksports tiek reģistrēts. | PDF с картой и работами пациента и его файлы — в одном ZIP. Экспорт записывается в журнал. |
| patients.exportForPatient | Export for the patient | Eksports pacientam | Экспорт для пациента |
| patients.iNVOICES | INVOICES | RĒĶINI | СЧЕТА |
| patients.invoiced | Invoiced | Izrakstīts | Выставлено |
| patients.paid | Paid | Apmaksāts | Оплачено |
| patients.unpaid | Unpaid | Neapmaksāts | Не оплачено |
| patients.unpaidInvoiceInvoices | `({ stats }: Params) => `${stats.unpaidCount} unpaid ${stats.unpaidCount === 1 ? 'invoice' : 'invoices'}`` | `({ stats }: Params) => `${stats.unpaidCount} ${one(stats.unpaidCount) ? 'neapmaksāts rēķins' : 'neapmaksāti rēķini'}`` | `({ stats }: Params) => `${stats.unpaidCount} ${ruPlural(stats.unpaidCount, 'неоплаченный счёт', 'неоплаченных счёта', 'неоплаченных счетов')}`` |
| patients.partlyPaid |  · {partialCount} partly paid |  · {partialCount} daļēji apmaksāti |  · частично оплачено: {partialCount} |
| patients.paymentMethods | Payment methods | Maksājumu veidi | Способы оплаты |
| patients.recentPayments | Recent payments | Pēdējie maksājumi | Последние платежи |
| patients.showingTheLastOf | Showing the last {recentCount} of {paymentsCount}. | Rādīti pēdējie {recentCount} no {paymentsCount}. | Показаны последние {recentCount} из {paymentsCount}. |
| patients.noPaymentsRecordedYetOldPaid | No payments recorded yet. Old "paid" marks were made before payments were tracked and have no payment method. | Maksājumi vēl nav reģistrēti. Vecās atzīmes „apmaksāts” veiktas, pirms maksājumi tika uzskaitīti, un tām nav maksājuma veida. | Платежей пока не записано. Старые отметки «оплачено» сделаны до учёта платежей, и у них нет способа оплаты. |
| patients.jOBHISTORY | JOB HISTORY | DARBU VĒSTURE | ИСТОРИЯ РАБОТ |
| patients.jobJobs | `({ jobs }: Params) => `${jobs.length} ${jobs.length === 1 ? 'job' : 'jobs'}`` | `({ jobs }: Params) => count(jobs.length, 'darbs', 'darbi')` | `({ jobs }: Params) => `${jobs.length} ${ruPlural(jobs.length, 'работа', 'работы', 'работ')}`` |
| patients.revisionRevisions | `({ revisionCount }: Params) => ` · ${revisionCount} ${revisionCount === 1 ? 'revision' : 'revisions'}`` | `({ revisionCount }: Params) => ` · ${count(revisionCount, 'pārtaisījums', 'pārtaisījumi')}`` | `({ revisionCount }: Params) => ` · ${revisionCount} ${ruPlural(revisionCount, 'переделка', 'переделки', 'переделок')}`` |
| patients.thisPatientHasNoJobsYet | This patient has no jobs yet. | Šim pacientam vēl nav darbu. | У этого пациента пока нет работ. |
| patients.order | Order | Pasūtījums | Заказ |
| patients.job | Job | Darbs | Работа |
| patients.materialShade | Material / Shade | Materiāls / tonis | Материал / цвет |
| patients.teeth | Teeth | Zobi | Зубы |
| patients.price | Price | Cena | Цена |
| patients.revision | Revision | Pārtaisījums | Переделка |
| patients.unspecifiedJob | Unspecified job | Nenorādīts darbs | Работа не указана |
| patients.partlyLeft | Partly ({outstanding} € left) | Daļēji (atlikums {outstanding} €) | Частично (осталось {outstanding} €) |
| patients.unpaid2 | Unpaid | Neapmaksāts | Не оплачено |
| patients.indentRevisionTotal | indent = revision · total | atkāpe = pārtaisījums · kopā | отступ = переделка · итог |
| patients.lASTMODIFIED | LAST MODIFIED | PĒDĒJĀS IZMAIŅAS | ПОСЛЕДНЕЕ ИЗМЕНЕНИЕ |
| patients.noData | No data | Nav datu | Нет данных |
| patients.source | Source: | Avots: | Источник: |
| patients.forImportedJobsThisIsWhen | For imported jobs this is when the import ran, not the actual job date. | Importētajiem darbiem tas ir importēšanas laiks, nevis faktiskais darba datums. | Для импортированных работ это время импорта, а не фактическая дата работы. |
| patients.note | note | piezīme | заметка |
| patients.revision2 | revision | pārtaisījums | переделка |
| patients.job2 | job | darbs | работа |
| patients.patient | patient | pacients | пациент |
| patients.unknown | unknown | nezināms | неизвестно |
| patients.nOTES | NOTES | PIEZĪMES | ЗАМЕТКИ |
| patients.jobNoteNotes | `({ jobNoteCount }: Params) => `${jobNoteCount} job ${jobNoteCount === 1 ? 'note' : 'notes'}`` | `({ jobNoteCount }: Params) => count(jobNoteCount, 'darba piezīme', 'darba piezīmes')` | `({ jobNoteCount }: Params) => `${jobNoteCount} ${ruPlural(jobNoteCount, 'заметка', 'заметки', 'заметок')} к работам`` |
| patients.noNotes | No notes. | Nav piezīmju. | Заметок нет. |
| patients.openJob | `({ entry }: Params) => `Open ${entry.job.too ?? 'job'}`` | `({ entry }: Params) => `Atvērt ${entry.job.too ?? 'darbu'}`` | `({ entry }: Params) => `Открыть ${entry.job.too ?? 'работу'}`` |
| patients.delete | Delete | Dzēst | Удалить |
| patients.cancel | Cancel | Atcelt | Отмена |
| patients.deleteNote | Delete note | Dzēst piezīmi | Удалить заметку |
| patients.newNoteAboutThePatient | New note about the patient… | Jauna piezīme par pacientu… | Новая заметка о пациенте… |
| patients.addNote | Add note | Pievienot piezīmi | Добавить заметку |
| patients.taggedLinesAreJobNotesEdit | Tagged lines are job notes — edit and delete them on the job card. | Atzīmētās rindas ir darbu piezīmes — labojiet un dzēsiet tās darba kartītē. | Строки с меткой — это заметки к работам: изменяйте и удаляйте их в карточке работы. |
| patients.y | y | g. | г. |
| patients.name | Name | Vārds | Имя |
| patients.dateOfBirth | Date of birth | Dzimšanas datums | Дата рождения |
| patients.phone | Phone | Tālrunis | Телефон |
| patients.email | Email | E-pasts | Эл. почта |
| patients.referringDentist | Referring dentist | Nosūtošais zobārsts | Направивший стоматолог |
| patients.clinic | Clinic | Klīnika | Клиника |
| patients.marketingConsent | Marketing consent | Piekrišana mārketingam | Согласие на маркетинг |
| patients.save | Save | Saglabāt | Сохранить |
| patients.edit | Edit | Labot | Изменить |
| patients.deletePatient | Delete patient | Dzēst pacientu | Удалить пациента |
| patients.confirm | Confirm | Apstiprināt | Подтвердить |
| patients.patient2 | Patient | Pacients | Пациент |
| patients.linked | linked | piesaistīts | связан |
| patients.notLinked | not linked | nav piesaistīts | не связан |
| patients.nameOrID | Name or ID | Vārds vai ID | Имя или ID |
| patients.createPatient | Create patient "{name}" | Izveidot pacientu „{name}” | Создать пациента «{name}» |
| patients.allPatients | All patients | Visi pacienti | Все пациенты |
| patients.close | Close | Aizvērt | Закрыть |
| patients.searchByNameDentistClinicPhone | Search by name, dentist, clinic, phone or email… | Meklēt pēc vārda, zobārsta, klīnikas, tālruņa vai e-pasta… | Поиск по имени, стоматологу, клинике, телефону или эл. почте… |
| patients.clear | Clear | Notīrīt | Очистить |
| patients.noPatientHasGivenMarketingConsent | No patient has given marketing consent | Neviens pacients nav devis piekrišanu mārketingam | Ни один пациент не дал согласия на маркетинг |
| patients.leftOutContactContacts | `({ marketable, patients }: Params) => `${marketable.length} ${marketable.length === 1 ? 'contact' : 'contacts'} · ${patients.length - marketable.length} left out`` | `({ marketable, patients }: Params) => `${count(marketable.length, 'kontakts', 'kontakti')} · ${patients.length - marketable.length} izlaisti`` | `({ marketable, patients }: Params) => `${marketable.length} ${ruPlural(marketable.length, 'контакт', 'контакта', 'контактов')} · ${patients.length - marketable.length} не вошли`` |
| patients.marketingContacts | Marketing contacts | Mārketinga kontakti | Маркетинговые контакты |
| patients.newPatient | New patient | Jauns pacients | Новый пациент |
| patients.filters | Filters | Filtri | Фильтры |
| patients.allDentists | All dentists | Visi zobārsti | Все стоматологи |
| patients.allClinics | All clinics | Visas klīnikas | Все клиники |
| patients.unpaidOnly | Unpaid only | Tikai neapmaksātie | Только неоплаченные |
| patients.withoutJobs | Without jobs | Bez darbiem | Без работ |
| patients.sortName | Sort: name | Kārtot: vārds | Сортировка: имя |
| patients.sortTotalJobs | Sort: total jobs | Kārtot: darbi kopā | Сортировка: всего работ |
| patients.sortLatestJob | Sort: latest job | Kārtot: pēdējais darbs | Сортировка: последняя работа |
| patients.sortUnpaid | Sort: unpaid | Kārtot: neapmaksātie | Сортировка: неоплаченные |
| patients.createsPatientRecordsFromTheNames | Creates patient records from the names on existing jobs and links the jobs to them | Izveido pacientu ierakstus no esošo darbu vārdiem un piesaista darbus tiem | Создаёт карточки пациентов по именам в существующих работах и связывает работы с ними |
| patients.linkToPatientsJobJobs | `({ unlinkedCount }: Params) => `Link ${unlinkedCount} ${unlinkedCount === 1 ? 'job' : 'jobs'} to patients`` | `({ unlinkedCount }: Params) => `Piesaistīt pacientiem ${count(unlinkedCount, 'darbu', 'darbus')}`` | `({ unlinkedCount }: Params) => `Связать ${unlinkedCount} ${ruPlural(unlinkedCount, 'работу', 'работы', 'работ')} с пациентами`` |
| patients.patientPatients | `({ visible }: Params) => `${visible.length} ${visible.length === 1 ? 'patient' : 'patients'}`` | `({ visible }: Params) => count(visible.length, 'pacients', 'pacienti')` | `({ visible }: Params) => `${visible.length} ${ruPlural(visible.length, 'пациент', 'пациента', 'пациентов')}`` |
| patients.total |  ({patientsCount} total) |  (kopā {patientsCount}) |  (всего {patientsCount}) |
| patients.loading | Loading… | Ielādē… | Загрузка… |
| patients.noPatientsYet | No patients yet. | Pacientu vēl nav. | Пациентов пока нет. |
| patients.noPatientsMatchTheFilters | No patients match the filters. | Neviens pacients neatbilst filtriem. | Нет пациентов, подходящих под фильтры. |
| patients.youHaveWithPatientNamesClick | `({ unlinkedCount }: Params) => `You have ${unlinkedCount} ${unlinkedCount === 1 ? 'job' : 'jobs'} with patient names — click "Link jobs to patients".`` | `({ unlinkedCount }: Params) => `Jums ir ${count(unlinkedCount, 'darbs', 'darbi')} ar pacientu vārdiem — noklikšķiniet „Piesaistīt darbus pacientiem”.`` | `({ unlinkedCount }: Params) => `У вас ${unlinkedCount} ${ruPlural(unlinkedCount, 'работа', 'работы', 'работ')} с именами пациентов — нажмите «Связать работы с пациентами».`` |
| patients.dentistClinic | Dentist / clinic | Zobārsts / klīnika | Стоматолог / клиника |
| patients.jobs | Jobs | Darbi | Работы |
| patients.latestJob | Latest job | Pēdējais darbs | Последняя работа |
| patients.totalJobs | Total jobs | Darbi kopā | Всего работ |
| patients.latest | Latest: {lastLabel} | Pēdējais: {lastLabel} | Последняя: {lastLabel} |
| patients.teethWorkedOn | Teeth worked on | Apstrādātie zobi | Зубов с работами |
| patients.originalRevisionRevisions | `({ stats }: Params) => `${stats.originalTeeth} original · ${stats.revisionTeeth} ${stats.revisionTeeth === 1 ? 'revision' : 'revisions'}`` | `({ stats }: Params) => `${stats.originalTeeth} sākotnējie · ${count(stats.revisionTeeth, 'pārtaisījums', 'pārtaisījumi')}`` | `({ stats }: Params) => `${stats.originalTeeth} исходных · ${stats.revisionTeeth} ${ruPlural(stats.revisionTeeth, 'переделка', 'переделки', 'переделок')}`` |
| patients.invoiceInvoices | `({ stats }: Params) => `${stats.unpaidCount} ${stats.unpaidCount === 1 ? 'invoice' : 'invoices'}`` | `({ stats }: Params) => count(stats.unpaidCount, 'rēķins', 'rēķini')` | `({ stats }: Params) => `${stats.unpaidCount} ${ruPlural(stats.unpaidCount, 'счёт', 'счёта', 'счетов')}`` |
| patients.createdLinkedPatientPatientsJobJobs | `({ res }: Params) => `${res.created} ${res.created === 1 ? 'patient' : 'patients'} created · ${res.linked} ${res.linked === 1 ? 'job' : 'jobs'} linked`` | `({ res }: Params) => `${count(res.created, 'pacients izveidots', 'pacienti izveidoti')} · ${count(res.linked, 'darbs piesaistīts', 'darbi piesaistīti')}`` | `({ res }: Params) => `${res.created} ${ruPlural(res.created, 'пациент создан', 'пациента создано', 'пациентов создано')} · ${res.linked} ${ruPlural(res.linked, 'работа связана', 'работы связано', 'работ связано')}`` |
| patients.unsavedChangesWillBeLostContinue | Unsaved changes will be lost. Continue? | Nesaglabātās izmaiņas tiks zaudētas. Turpināt? | Несохранённые изменения будут потеряны. Продолжить? |
| patients.patientsTableNotFound | Patients table not found | Pacientu tabula nav atrasta | Таблица пациентов не найдена |
| patients.tREATMENTRECORD | TREATMENT RECORD | ĀRSTĒŠANAS IERAKSTS | КАРТА ЛЕЧЕНИЯ |
| patients.treatmentRecordDataIs | Treatment record data is | Ārstēšanas ieraksta dati ir | Данные карты лечения — |
| patients.healthData | health data | veselības dati | данные о здоровье |
| patients.gDPRArt9SpecialCategoryEnter | (GDPR Art. 9 special category). Enter only what the work requires. | (VDAR 9. panta īpašā kategorija). Ievadiet tikai to, kas nepieciešams darbam. | (особая категория по ст. 9 GDPR). Вводите только то, что нужно для работы. |
| patients.clinicalNotes | Clinical notes | Klīniskās piezīmes | Клинические заметки |
| patients.courseOfTreatmentWorkDoneObservations | Course of treatment, work done, observations… | Ārstēšanas gaita, veiktais darbs, novērojumi… | Ход лечения, выполненная работа, наблюдения… |
| patients.allergies | Allergies | Alerģijas | Аллергии |
| patients.knownAllergies | Known allergies… | Zināmās alerģijas… | Известные аллергии… |
| patients.materialPreferences | Material preferences | Materiālu vēlmes | Предпочтения по материалам |
| patients.preferredMaterialsWhatToAvoid | Preferred materials, what to avoid… | Vēlamie materiāli, no kā izvairīties… | Предпочитаемые материалы, чего избегать… |
| patients.shadePreferences | Shade preferences | Toņa vēlmes | Предпочтения по цвету |
| patients.eGA2A35 | e.g. A2, A3.5 | piem., A2, A3.5 | напр. A2, A3.5 |
| patients.bite | Bite | Sakodiens | Прикус |
| patients.angleClassContactsOcclusion | Angle class, contacts, occlusion… | Angla klase, kontakti, oklūzija… | Класс по Энглю, контакты, окклюзия… |
| patients.jawJointTMJ | Jaw joint (TMJ) | Žokļa locītava (TMJ) | Височно-нижнечелюстной сустав (ВНЧС) |
| patients.tMJComplaintsBruxismClicking | TMJ complaints, bruxism, clicking… | TMJ sūdzības, bruksisms, klikšķēšana… | Жалобы на ВНЧС, бруксизм, щелчки… |
| patients.additionalNotes | Additional notes | Papildu piezīmes | Дополнительные заметки |
| patients.generalNotesNotHealthData | General notes (not health data) | Vispārīgas piezīmes (nav veselības dati) | Общие заметки (не данные о здоровье) |
| patients.setManually |  — set manually |  — iestatīts manuāli |  — задано вручную |
| patients.tOOTHCHARTFDI | TOOTH CHART (FDI) | ZOBU KARTE (FDI) | ЗУБНАЯ ФОРМУЛА (FDI) |
| patients.editStates | Edit states | Labot stāvokļus | Изменить состояния |
| patients.oldJobsButton | Old jobs not linked to a patient: {n} | Veci darbi bez pacienta: {n} |  |
| patients.oldJobsTitle | Old jobs not linked to a patient | Veci darbi bez pacienta |  |
| patients.oldJobsHelp | Wivo never links these by name on its own. Open the patient and tick the jobs that are theirs. | Wivo nekad pats tos nesaista pēc vārda. Atveriet pacientu un atzīmējiet viņa darbus. |  |
| patients.oldJobsOne | {n} jobs · one patient with this name | Darbi: {n} · viens pacients ar šo vārdu |  |
| patients.oldJobsNone | {n} jobs · no patient with this name | Darbi: {n} · nav pacienta ar šo vārdu |  |
| patients.oldJobsMany | {n} jobs · {k} patients with this name: left unlinked, decide on each card | Darbi: {n} · pacienti ar šo vārdu: {k}; nav piesaistīti, izlemiet katrā kartītē |  |
| patients.openToLink | Open {name} | Atvērt {name} |  |
| patients.makePatient | Make a patient | Izveidot pacientu |  |
| patients.linkOldTitle | Old jobs with this name, linked to nobody: {n} | Veci darbi ar šo vārdu, kas nav piesaistīti nevienam: {n} |  |
| patients.linkOldHelp | Tick the jobs that are this patient's. Only the ticked jobs are linked, and it is recorded in the audit log. | Atzīmējiet šī pacienta darbus. Tiek piesaistīti tikai atzīmētie darbi, un tas tiek ierakstīts audita žurnālā. |  |
| patients.linkOldShared | Another patient has the same name. Tick only this patient's jobs. | Citam pacientam ir tāds pats vārds. Atzīmējiet tikai šī pacienta darbus. |  |
| patients.linkOldButton | Link old jobs | Piesaistīt vecos darbus |  |
| patients.linkTicked | Link ticked ({n}) | Piesaistīt atzīmētos ({n}) |  |
| patients.linkedN | Linked: {n}. Recorded in the audit log. | Piesaistīti: {n}. Ierakstīts audita žurnālā. |  |
| patients.teethWithWork | Teeth with work | Zobi ar darbiem |  |
| patients.tabsLabel | Patient card | Pacienta kartīte |  |
| patients.tabMouth | Mouth & history | Mute un vēsture |  |
| patients.tabDetails | Details & visits | Dati un vizītes |  |
| patients.mouthToday | Mouth today | Mute šodien |  |
| patients.mouthHint | Built from every job. Click a tooth for its history. | Veidots no visiem darbiem. Noklikšķiniet uz zoba, lai redzētu tā vēsturi. |  |
| patients.kindCrown | Crown | Kronis |  |
| patients.kindVeneer | Veneer | Venīrs |  |
| patients.kindInlay | Inlay / onlay | Ieliktnis / uzliktnis |  |
| patients.kindImplant | Implant | Implants |  |
| patients.kindBridge | Bridge | Tilts |  |
| patients.kindDenture | Denture | Protēze |  |
| patients.kindTreated | Treated (marked) | Ārstēts (atzīmēts) |  |
| patients.kindPlanned | In production | Izgatavošanā |  |
| patients.kindMissing | Missing | Trūkst |  |
| patients.toothTitle | Tooth {n} | Zobs {n} |  |
| patients.toothPick | Click a tooth on the map to see its history. | Noklikšķiniet uz zoba kartē, lai redzētu tā vēsturi. |  |
| patients.toothNothing | Nothing made on this tooth in Wivo yet. | Šim zobam Wivo vēl nekas nav izgatavots. |  |
| patients.jobFinished | Finished | Pabeigts |  |
| patients.jobInProduction | In production | Izgatavošanā |  |
| patients.toothToday | What it is today | Kas ir šodien |  |
| patients.toothFiles | Files for {n} | Zoba {n} faili |  |
| patients.newJobOnTooth | New job on {n} | Jauns darbs zobam {n} |  |
| patients.markByHand | Mark by hand | Atzīmēt manuāli |  |
| patients.markClear | No mark | Bez atzīmes |  |
| patients.markedByHand | Marked by hand: {status} | Atzīmēts manuāli: {status} |  |
| patients.filesFromJobs | Files from jobs | Faili no darbiem |  |
| patients.noJobFiles | No files on this patient's jobs yet. | Šī pacienta darbiem vēl nav failu. |  |
| patients.upperJaw | Upper jaw | Augšžoklis | Верхняя челюсть |
| patients.rPatientSRightSide | R = patient's right side | R = pacienta labā puse | R = правая сторона пациента |
| patients.lowerJaw | Lower jaw | Apakšžoklis | Нижняя челюсть |
| patients.clickAToothTreatedMissingHealthy | Click a tooth: Treated → Missing → Healthy → clear the manual setting. | Noklikšķiniet uz zoba: Ārstēts → Trūkst → Vesels → noņemt manuālo iestatījumu. | Нажмите на зуб: Лечён → Отсутствует → Здоров → снять ручную отметку. |
| patients.unsavedChangeChanges | `({ draft }: Params) => ` ${draft.size} unsaved ${draft.size === 1 ? 'change' : 'changes'}.`` | `({ draft }: Params) => ` ${draft.size} ${one(draft.size) ? 'nesaglabāta izmaiņa' : 'nesaglabātas izmaiņas'}.`` | `({ draft }: Params) => ` ${draft.size} ${ruPlural(draft.size, 'несохранённое изменение', 'несохранённых изменения', 'несохранённых изменений')}.`` |
| patients.setManuallyAManualSettingOverrides | `({ manualFdi }: Params) => `${manualFdi.size} ${manualFdi.size === 1 ? 'tooth is' : 'teeth are'} set manually — a manual setting overrides the state derived from job history.`` | `({ manualFdi }: Params) => `${manualFdi.size} ${one(manualFdi.size) ? 'zobs iestatīts' : 'zobi iestatīti'} manuāli — manuāls iestatījums aizstāj stāvokli, kas izriet no darbu vēstures.`` | `({ manualFdi }: Params) => `${manualFdi.size} ${ruPlural(manualFdi.size, 'зуб задан', 'зуба заданы', 'зубов задано')} вручную — ручная отметка важнее состояния, полученного из истории работ.`` |
| patients.vISITS | VISITS | VIZĪTES | ВИЗИТЫ |
| patients.addVisit | Add visit | Pievienot vizīti | Добавить визит |
| patients.noVisits | No visits. | Nav vizīšu. | Визитов нет. |
| patients.nextVisit | Next visit | Nākamā vizīte | Следующий визит |
| patients.noShow | {noShows}× no-show | {noShows}× neieradās | {noShows}× неявка |
| patients.unknownError | Unknown error | Nezināma kļūda | Неизвестная ошибка |
| patients.healthOnlyWithPermission | Health notes are shown only to people with the permission Health notes. | Veselības piezīmes redz tikai darbinieki ar atļauju „Veselības piezīmes”. |  |
| patients.healthLastChecked | Last checked by {name} on {date} | Pēdējo reizi pārbaudīja {name}, {date} |  |
| patients.healthLastCheckedNoName | Last checked on {date} | Pēdējo reizi pārbaudīts {date} |  |
| patients.healthNotChecked | Not checked yet | Vēl nav pārbaudīts |  |
| patients.healthMarkChecked | Mark checked | Atzīmēt kā pārbaudītu |  |
| patients.healthMarkCheckedHelp | Records that you went through the health notes with the patient today. | Reģistrē, ka šodien kopā ar pacientu pārskatījāt veselības piezīmes. |  |
| patients.personal | Personal | Personas dati |  |
| patients.age | {age} y | {age} g. |  |
| patients.sex | Sex | Dzimums |  |
| patients.sexFemale | Female | Sieviete |  |
| patients.sexMale | Male | Vīrietis |  |
| patients.sexOther | Other | Cits |  |
| patients.notRecorded | Not recorded | Nav norādīts |  |
| patients.language | Language | Valoda |  |
| patients.langEt | Estonian | Igauņu |  |
| patients.langLv | Latvian | Latviešu |  |
| patients.langLt | Lithuanian | Lietuviešu |  |
| patients.langRu | Russian | Krievu |  |
| patients.langEn | English | Angļu |  |
| patients.langFi | Finnish | Somu |  |
| patients.langDe | German | Vācu |  |
| patients.langUk | Ukrainian | Ukraiņu |  |
| patients.preferredDoctor | Preferred doctor | Vēlamais ārsts |  |
| patients.preferredDoctorHelp | A doctor of this clinic. The referring dentist is edited in the header. | Šīs klīnikas ārsts. Nosūtošo zobārstu labo galvenē. |  |
| patients.formerMember | Someone no longer in the clinic | Persona, kas vairs nav klīnikā |  |
| patients.personalEditInHeader | Name, date of birth, phone and e-mail are edited above. | Vārdu, dzimšanas datumu, tālruni un e-pastu labo augstāk. |  |
| patients.anticoagulants | Anticoagulants | Antikoagulanti |  |
| patients.anticoagulantsNote | Which medicine and dose | Kurš medikaments un kāda deva |  |
| patients.answerYes | Yes | Jā |  |
| patients.answerNo | No | Nē |  |
| patients.smoker | Smoker | Smēķētājs |  |
| patients.smokerFormer | Former smoker | Bijušais smēķētājs |  |
| patients.notAsked | Not asked | Nav jautāts |  |
| patients.consentTitle | Consent and contact | Piekrišanas un saziņa |  |
| patients.consentDataProcessing | Data processing | Datu apstrāde |  |
| patients.consentSms | SMS reminders | SMS atgādinājumi |  |
| patients.consentRecording | Recording consultations | Konsultāciju ierakstīšana |  |
| patients.consentMarketing | Marketing e-mails | Mārketinga e-pasti |  |
| patients.consentGivenOn | Given {date} | Dota {date} |  |
| patients.consentWithdrawnOn | Withdrawn {date} | Atsaukta {date} |  |
| patients.consentGiven | Given | Dota |  |
| patients.consentWithdrawn | Withdrawn | Atsaukta |  |
| patients.consentRecord | Record | Reģistrēt |  |
| patients.consentRecordFor | Record: {kind} | Reģistrēt: {kind} |  |
| patients.consentDate | Date | Datums |  |
| patients.consentMethod | How | Kā |  |
| patients.consentMethodPaper | On paper | Uz papīra |  |
| patients.consentMethodVerbal | Verbally | Mutiski |  |
| patients.consentMethodElectronic | Electronically | Elektroniski |  |
| patients.consentMethodNone | Not said | Nav norādīts |  |
| patients.consentHistory | History ({n}) | Vēsture ({n}) |  |
| patients.consentRecordedBy | recorded by {name}, {date} | reģistrēja {name}, {date} |  |
| patients.consentRecordedAt | recorded {date} | reģistrēts {date} |  |
| patients.consentKept | Nothing is ever changed or deleted here: a new entry is recorded, and the history proves each consent. | Šeit nekas netiek mainīts vai dzēsts: tiek reģistrēts jauns ieraksts, un vēsture pierāda katru piekrišanu. |  |
| patients.consentMarketingHint | Marketing is changed with Edit, above. | Mārketingu maina ar pogu „Labot” augstāk. |  |
| patients.consentNotAvailable | Data processing, SMS reminders and recording are not available yet. | Datu apstrāde, SMS atgādinājumi un ierakstīšana vēl nav pieejami. |  |
| patients.toothVisits | Visits on {n} | Vizītes: {n} |  |
| patients.visitOnTooth | + Visit on {n} | + Vizīte: {n} |  |
| patients.visitTeeth | Teeth {teeth} | Zobi {teeth} |  |
| patients.files | Files | Faili |  |
| patients.noPatientFiles | No files of the patient yet (an OPG, an X-ray, a signed consent). | Pacientam vēl nav failu (OPG, rentgenuzņēmums, parakstīta piekrišana). |  |
| patients.fileKindXray | X-ray | Rentgenuzņēmums |  |
| patients.fileKindOpg | OPG | OPG |  |
| patients.fileKindPhoto | Photo | Foto |  |
| patients.fileKindConsent | Signed consent | Parakstīta piekrišana |  |
| patients.fileKindOther | Other | Cits |  |
| patients.fileKind | What it is | Kas tas ir |  |
| patients.fileTakenOn | Taken or signed on | Uzņemts vai parakstīts |  |
| patients.fileTeeth | Teeth (optional) | Zobi (pēc izvēles) |  |
| patients.fileTeethHint | e.g. 21, 22 | piem., 21, 22 |  |
| patients.fileCleaningNote | Before upload, photos lose all their hidden data (location, camera, dates). X-ray and CT files are stored exactly as uploaded. The file is named after what it is and its day, never its name on this computer. | Pirms augšupielādes no fotoattēliem tiek noņemti visi slēptie dati (atrašanās vieta, kamera, datumi). Rentgena un DT faili tiek glabāti tieši tādi, kādi augšupielādēti. Faila nosaukums atbilst tā veidam un dienai, nevis nosaukumam šajā datorā. |  |
| patients.addPatientFile | Add file | Pievienot failu |  |
| patients.fileDownload | Download | Lejupielādēt |  |
| patients.fileDelete | Delete | Dzēst |  |
| patients.fileDeleteConfirm | Delete {name}? It is no longer shown, but the clinic keeps it, as it keeps a job's files. | Dzēst {name}? Tas vairs netiek rādīts, bet klīnika to glabā, tāpat kā darba failus. |  |
| patients.filesFromJobsMore | + {n} from jobs | + {n} no darbiem |  |
| patients.filesFromJobsHide | Hide the files from jobs | Paslēpt darbu failus |  |
| patients.mouthOn | Mouth on {date} | Mute {date} |  |
| patients.mouthOnHint | As it was at the end of that day: the jobs, history entries and hand marks by then. Today shows the mouth now. | Kā bija tās dienas beigās: darbi, vēstures ieraksti un manuālās atzīmes līdz tam brīdim. „Šodien” rāda muti tagad. |  |
| patients.timeSlider | Time slider: the mouth on a day | Laika slīdnis: mute noteiktā dienā |  |
| patients.timeToday | Today | Šodien |  |
| patients.timelineVisit | Visit | Vizīte |  |
| patients.toothThen | Then | Tad |  |
| patients.noteOnTooth | + Note on {n} | + Piezīme: {n} |  |
| patients.stateHealthy | Healthy | Vesels |  |
| patients.importedTag | imported | importēts |  |
| patients.toothEntryNote | Note | Piezīme |  |
| patients.toothEntryImported | From before Wivo | Pirms Wivo |  |
| patients.toothEntrySource | Kind of entry | Ieraksta veids |  |
| patients.toothEntryNew | New entry on {n} | Jauns ieraksts: {n} |  |
| patients.toothEntryCorrecting | Correction of an entry on {n} | Ieraksta labojums: {n} |  |
| patients.toothEntryDate | Date | Datums |  |
| patients.toothEntryPrecision | Date known to the | Datuma precizitāte |  |
| patients.precisionDay | Day | Diena |  |
| patients.precisionMonth | Month | Mēnesis |  |
| patients.precisionYear | Year only | Tikai gads |  |
| patients.toothEntryState | What the tooth had | Kas bija uz zoba |  |
| patients.toothEntryStateNone | Only a note | Tikai piezīme |  |
| patients.toothEntryMaterial | Material (optional) | Materiāls (pēc izvēles) |  |
| patients.toothEntryText | Text | Teksts |  |
| patients.toothEntryHint | An entry is never changed: a correction is added as a new entry, and the earlier version stays. | Ieraksts nekad netiek mainīts: labojums tiek pievienots kā jauns ieraksts, un iepriekšējā versija saglabājas. |  |
| patients.toothEntryNeedsText | Write a text or choose what the tooth had. | Ierakstiet tekstu vai izvēlieties, kas bija uz zoba. |  |
| patients.toothEntryCorrect | Correct | Labot |  |
| patients.toothEntryStrike | Mark as entered in error | Atzīmēt kā kļūdaini ievadītu |  |
| patients.toothEntryStrikeConfirm | Mark this entry as entered in error? It stays in the history, struck through. | Atzīmēt šo ierakstu kā kļūdaini ievadītu? Tas paliek vēsturē, pārsvītrots. |  |
| patients.toothEntryStruck | Entered in error | Ievadīts kļūdaini |  |
| patients.toothEntryCorrected | Corrected | Labots |  |
| patients.toothEntryEarlier | Earlier versions ({n}) | Iepriekšējās versijas ({n}) |  |
| patients.toothEntryBy | {name}, {date} | {name}, {date} |  |

### 4.68. Pay export (`payExport.*`, 31)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payExport.person | Person | Persona | Человек |
| payExport.engagement | Engagement | Nodarbinātība | Форма занятости |
| payExport.employee | Employee | Darbinieks | Работник |
| payExport.contractor | Contractor (invoices) | Pakalpojumu sniedzējs (rēķini) | Подрядчик (по счетам) |
| payExport.jobs | Jobs | Darbi | Работы |
| payExport.design | Design | Dizains | Дизайн |
| payExport.models | Models | Modeļi | Модели |
| payExport.revisions | Revisions | Pārtaisījumi | Переделки |
| payExport.extras | Extras | Piemaksas | Доп. услуги |
| payExport.hoursPay | Hours (pay) | Stundas (samaksa) | Часы (оплата) |
| payExport.salary | Monthly salary | Mēnešalga | Месячный оклад |
| payExport.other | Other | Cits | Другое |
| payExport.totalGross | Total gross | Kopā bruto | Итого брутто |
| payExport.hours | Hours | Stundas | Часы |
| payExport.jobCount | Jobs (count) | Darbi (skaits) | Работы (кол-во) |
| payExport.jobCode | Job code | Darba kods | Код работы |
| payExport.work | Work | Darbs | Работа |
| payExport.teeth | Teeth | Zobi | Зубы |
| payExport.kindOfPay | Kind of pay | Samaksas veids | Вид оплаты |
| payExport.calculation | Calculated | Aprēķins | Расчёт |
| payExport.perHour | Per hour | Par stundu | За час |
| payExport.perTooth | Per tooth | Par zobu | За зуб |
| payExport.perJob | Per job | Par darbu | За работу |
| payExport.percent | % of the job's price | % no darba cenas | % от цены работы |
| payExport.monthly | Monthly | Mēnesī | Ежемесячно |
| payExport.quantity | Quantity | Daudzums | Количество |
| payExport.rate | Rate | Likme | Ставка |
| payExport.amount | Amount (gross) | Summa (bruto) | Сумма (брутто) |
| payExport.zipName | pay-{month} | alga-{month} | pay-{month} |
| payExport.peopleFile | pay-{month}-people.csv | alga-{month}-personas.csv | pay-{month}-people.csv |
| payExport.linesFile | pay-{month}-lines.csv | alga-{month}-rindas.csv | pay-{month}-lines.csv |

### 4.69. Pay lines (`payLine.*`, 15)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payLine.work | Work | Darbs |  |
| payLine.rush |  · rush ×{x} |  · steidzami ×{x} |  |
| payLine.shared |  · shared by {n} |  · dalīts ar {n} |  |
| payLine.design | Design | Dizains |  |
| payLine.model | Model | Modelis |  |
| payLine.revision | Revision #{n} | Pārtaisījums #{n} |  |
| payLine.revisionDesign | Design, revision #{n} | Dizains, pārtaisījums #{n} |  |
| payLine.revisionModel | Model, revision #{n} | Modelis, pārtaisījums #{n} |  |
| payLine.revisionExtra | {label}, revision #{n} | {label}, pārtaisījums #{n} |  |
| payLine.autoDay | Working day (automatic) | Darba diena (automātiski) |  |
| payLine.hours | Hours worked | Nostrādātās stundas |  |
| payLine.salary | Monthly salary {start} – {end} | Mēnešalga {start} – {end} |  |
| payLine.designBonus | Design bonus | Dizaina prēmija |  |
| payLine.bonus | Bonus | Prēmija |  |
| payLine.stepRedo |  · redo {n} |  · atkārtojums {n} |  |

### 4.70. Pay rates (`payRates.*`, 40)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payRates.people | People | Darbinieki |  |
| payRates.clinicRates | Clinic pay rates | Klīnikas likmes |  |
| payRates.everyone | Everyone | Visi |  |
| payRates.noOwnRules | no own rules | nav savu noteikumu |  |
| payRates.ownRules | {n} own rules | savi noteikumi: {n} |  |
| payRates.check | check | pārbaudīt |  |
| payRates.checkThese | Check these | Pārbaudiet šos |  |
| payRates.checkTheseHelp | Nothing is changed by itself. You decide which to keep. | Nekas nemainās pats no sevis. Jūs izlemjat, ko paturēt. |  |
| payRates.doublePay | {name}'s own rule ({rule}) and the step rates for {types} ({steps}) would both pay on such a job. | Darbinieka {name} noteikums ({rule}) un posmu likmes darba veidiem {types} ({steps}) par šādu darbu maksātu abi. |  |
| payRates.shared | {n} people ({names}) have the same rule: {rate} {scope} on {types}. | {n} darbiniekiem ({names}) ir vienāds noteikums: {rate} {scope}, {types}. |  |
| payRates.makeClinicRateFor | Make it the clinic rate for | Padarīt par klīnikas likmi: |  |
| payRates.move | Move to table | Pārnest uz tabulu |  |
| payRates.movedToTable | In the table now. Their own rules still pay older jobs: remove them when you are ready. | Tagad tabulā. Viņu pašu noteikumi joprojām apmaksā vecākus darbus: noņemiet tos, kad esat gatavi. |  |
| payRates.whatEachStepPays | What each step pays | Cik maksā katrs posms |  |
| payRates.whatEachStepPaysHelp | Everyone gets these, unless they have their own rate. | Tās attiecas uz visiem, kam nav savas likmes. |  |
| payRates.noSteps | There are no steps yet. Add them in Settings → Job stages. | Posmu vēl nav. Pievienojiet tos sadaļā Iestatījumi → Darba posmi. |  |
| payRates.step | Step | Posms |  |
| payRates.default | Default | Noklusējums |  |
| payRates.redoPays | Redo pays | Atkārtojumu apmaksā |  |
| payRates.redoFor | Pay {step} again when it is done again after the job went back | Maksāt par posmu {step} vēlreiz, ja tas tiek veikts atkārtoti pēc tam, kad darbs tika atgriezts |  |
| payRates.cellLabel | {step} on {type} | {step}: {type} |  |
| payRates.save | Save | Saglabāt |  |
| payRates.clear | Clear | Notīrīt |  |
| payRates.tableHint | Click an amount to change it. A grey amount comes from Default; a dash means the step is not paid. | Noklikšķiniet uz summas, lai to mainītu. Pelēka summa ņemta no „Noklusējums”; domuzīme nozīmē, ka posms netiek apmaksāts. |  |
| payRates.ownRates | Own rates | Savas likmes |  |
| payRates.ownRatesOf | Own rates of {name} | Savas likmes: {name} |  |
| payRates.ownRatesHelp | Only for someone who is paid differently from the table. | Tikai tiem, kam maksā citādi nekā pēc tabulas. |  |
| payRates.noExceptions | Nobody has an own rate. | Nevienam nav savas likmes. |  |
| payRates.exception | {name} gets {rate} for {step} on {types} | {name} saņem {rate} par posmu {step}, {types} |  |
| payRates.tableSays | table says {rate} | pēc tabulas {rate} |  |
| payRates.howCounted | How pay is counted | Kā tiek aprēķināta apmaksa |  |
| payRates.counted1Title | A step is marked done | Posms tiek atzīmēts kā pabeigts |  |
| payRates.counted1Text | By the person doing it, on the computer or the phone. | To dara tas, kurš to veic, datorā vai tālrunī. |  |
| payRates.counted2Title | The assigned person earns it | To nopelna norīkotais darbinieks |  |
| payRates.counted2Text | The table rate or their own rate. Teeth × rate, or once per job. | Tabulas likme vai viņa paša likme. Zobi × likme vai vienreiz par darbu. |  |
| payRates.counted3Title | The payout locks it | Izmaksa to nofiksē |  |
| payRates.counted3Text | Confirm on payday. Changing rates later never touches paid lines. | Apstipriniet algas dienā. Vēlākas likmju izmaiņas nekad neskar apmaksātās rindas. |  |

### 4.71. Pay rates in bulk (`payBulk.*`, 23)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payBulk.nPeople | `({ n }: Params) => `${n} ${n === 1 ? 'person' : 'people'}`` | `({ n }: Params) => count(Number(n), 'darbinieks', 'darbinieki')` |  |
| payBulk.nSteps | `({ n }: Params) => `${n} ${n === 1 ? 'step' : 'steps'}`` | `({ n }: Params) => count(Number(n), 'posms', 'posmi')` |  |
| payBulk.nTypes | `({ n }: Params) => `${n} ${n === 1 ? 'work type' : 'work types'}`` | `({ n }: Params) => count(Number(n), 'darba veids', 'darba veidi')` |  |
| payBulk.adds | `({ n, parts }: Params) => `Adds ${n} ${n === 1 ? 'rule' : 'rules'}${parts ? `: ${parts}` : ''}`` | `({ n, parts }: Params) => `Pievieno ${count(Number(n), 'noteikumu', 'noteikumus')}${parts ? `: ${parts}` : ''}`` |  |
| payBulk.addsSkipping | `({ n, total, parts, skipped }: Params) => `Adds ${n} of ${total} rules${parts ? ` (${parts})` : ''}: ${skipped} already set, skipped`` | `({ n, total, parts, skipped }: Params) => `Pievieno ${n} no ${total} noteikumiem${parts ? ` (${parts})` : ''}: ${skipped} jau iestatīti, izlaisti`` |  |
| payBulk.allThere | `({ total }: Params) => total === 1 ? 'Already set: nothing to add' : `All ${total} are already set: nothing to add`` | `({ total }: Params) => total === 1 ? 'Jau iestatīts: nav ko pievienot' : `Visi ${total} jau iestatīti: nav ko pievienot`` |  |
| payBulk.changesOne | Already set: Add changes its amount | Jau iestatīts: „Pievienot” maina tā summu |  |
| payBulk.changed | Changed. | Mainīts. |  |
| payBulk.added | `({ n, skipped }: Params) => `Added ${n} ${n === 1 ? 'rule' : 'rules'}.${skipped > 0 ? ` ${skipped} already set, skipped.` : ''}`` | `({ n, skipped }: Params) => `${one(Number(n)) ? 'Pievienots' : 'Pievienoti'} ${count(Number(n), 'noteikums', 'noteikumi')}.${skipped > 0 ? ` ${skipped} jau bija iestatīti, izlaisti.` : ''}`` |  |
| payBulk.stopped | `({ n, total }: Params) => `Added ${n} of ${total}, then saving stopped:`` | `({ n, total }: Params) => `Pievienoti ${n} no ${total}, tad saglabāšana apstājās:`` |  |
| payBulk.pickSome | Tick at least one person and one step. | Atzīmējiet vismaz vienu darbinieku un vienu posmu. |  |
| payBulk.forSteps | For steps | Par posmiem |  |
| payBulk.onWorkTypes | On work types | Darba veidiem |  |
| payBulk.allWorkTypes | All work types | Visi darba veidi |  |
| payBulk.all | All | Visi |  |
| payBulk.none | None | Neviens |  |
| payBulk.copyTo | Copy rules to… | Kopēt noteikumus… |  |
| payBulk.copyAll | `({ n }: Params) => n === 1 ? 'Copy this rule to:' : `Copy all ${n} rules to:`` | `({ n }: Params) => n === 1 ? 'Kopēt šo noteikumu darbiniekiem:' : `Kopēt visus ${n} noteikumus darbiniekiem:`` |  |
| payBulk.copyTicked | `({ n }: Params) => n === 1 ? 'Copy the ticked rule to:' : `Copy the ${n} ticked rules to:`` | `({ n }: Params) => n === 1 ? 'Kopēt atzīmēto noteikumu darbiniekiem:' : `Kopēt ${n} atzīmētos noteikumus darbiniekiem:`` |  |
| payBulk.copy | Copy | Kopēt |  |
| payBulk.pickPeople | Tick at least one person. | Atzīmējiet vismaz vienu darbinieku. |  |
| payBulk.nobodyElse | There is nobody else to copy to. | Nav neviena cita, kam kopēt. |  |
| payBulk.tickRule | Tick: {rule} | Atzīmēt: {rule} |  |

### 4.72. Pay rules (`payRules.*`, 42)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payRules.howPaid | How {name} is paid | Kā tiek maksāts darbiniekam {name} |  |
| payRules.clinicRate | Clinic rate | Klīnikas likme |  |
| payRules.ownRate | Own rate | Sava likme |  |
| payRules.ownRule | Own rule | Savs noteikums |  |
| payRules.remove | Remove | Noņemt |  |
| payRules.onAllWork | on all work | visiem darbiem |  |
| payRules.onTypesAndOthers | on {types} and all other work | darba veidiem: {types} un visiem pārējiem darbiem |  |
| payRules.insteadOf | instead of {table} | {table} vietā |  |
| payRules.nothingYet | No pay set for this person yet. | Šim darbiniekam apmaksa vēl nav iestatīta. |  |
| payRules.doublePayHere | On {types}, the step rates ({steps}) pay too. If this person does one of those steps, both pay. | Darba veidiem {types} maksā arī posmu likmes ({steps}). Ja šis darbinieks veic kādu no šiem posmiem, tiek maksāts pēc abiem. |  |
| payRules.everyWorkType | every work type | visiem darba veidiem |  |
| payRules.counted | Counted | Kā skaita |  |
| payRules.step | Step | Posms |  |
| payRules.allWork | All work | Visi darbi |  |
| payRules.cancel | Cancel | Atcelt |  |
| payRules.paysFor | Pays for | Par ko maksā |  |
| payRules.modelHelp | Paid when the job has a printed model (the M toggle on the job). | Maksā, ja darbam ir drukāts modelis (pārslēgs M darbā). |  |
| payRules.workDays | Working days | Darba dienas |  |
| payRules.fillHours | Fill in the hours automatically | Aizpildīt stundas automātiski |  |
| payRules.hoursADay | hours a day | stundas dienā |  |
| payRules.moreOptions | More options | Vairāk iespēju |  |
| payRules.onTopTitle | On top of the person's other pay for this work | Papildus darbinieka citai apmaksai par šo darbu |  |
| payRules.onTopHelp | For extras like gum design: paid in addition, never instead of the usual rule. | Papilddarbiem, piemēram, smaganu dizainam: maksā papildus, nekad ne parastā noteikuma vietā. |  |
| payRules.nameOnPayslip | Name on the payslip | Nosaukums algas lapiņā |  |
| payRules.remakesTitle | Also pay for remakes with this rule | Pēc šī noteikuma maksāt arī par pārtaisījumiem |  |
| payRules.remakesHelp | Remakes are unpaid unless a rule says so: usually the lab's own error. | Pārtaisījumi netiek apmaksāti, ja vien noteikums to nenosaka: parasti tā ir pašas laboratorijas kļūda. |  |
| payRules.onlyWhen | Only when | Tikai tad, ja |  |
| payRules.anyOption | any option | jebkura opcija |  |
| payRules.onlyWhenHelp | is chosen on the work. | ir izvēlēta darbā. |  |

### 4.73. Pay table (`payTable.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payTable.hiddenN | {n} hidden | paslēpti: {n} |  |
| payTable.show | Show | Rādīt |  |
| payTable.hideAgain | Hide again | Paslēpt atkal |  |
| payTable.hide | Hide {type} from this table | Paslēpt {type} šajā tabulā |  |
| payTable.alwaysShow | Show {type} in this table again | Atkal rādīt {type} šajā tabulā |  |
| payTable.hiddenNote | Hidden work types are only left out of this table: a rate set for one still pays. | Paslēptie darba veidi tikai netiek rādīti šajā tabulā: tiem iestatītā likme joprojām tiek maksāta. |  |

### 4.74. Pay words (`payWords.*`, 28)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payWords.cellTooth | {amount} €/tooth | {amount} €/zobs |  |
| payWords.cellJob | {amount} €/job | {amount} €/darbs |  |
| payWords.cellImplant | {amount} €/implant | {amount} €/implants |  |
| payWords.cellItem | {amount} €/item | {amount} €/pozīcija |  |
| payWords.perTooth | per tooth | par zobu |  |
| payWords.perJob | per job | par darbu |  |
| payWords.perImplant | per implant | par implantu |  |
| payWords.perItem | per item | par pozīciju |  |
| payWords.amountPerTooth | {amount} € per tooth | {amount} € par zobu |  |
| payWords.amountPerJob | {amount} € per job | {amount} € par darbu |  |
| payWords.amountPercent | {amount} % of the job price | {amount} % no darba cenas |  |
| payWords.amountPerHour | {amount} € per hour | {amount} € stundā |  |
| payWords.amountPerMonth | {amount} € a month | {amount} € mēnesī |  |
| payWords.kindPerTooth | € per tooth | € par zobu |  |
| payWords.kindPerJob | € per job | € par darbu |  |
| payWords.kindPercent | % of the job price | % no darba cenas |  |
| payWords.kindPerHour | € per hour | € stundā |  |
| payWords.kindPerMonth | € a month | € mēnesī |  |
| payWords.forWork | for work done | par paveikto darbu |  |
| payWords.forDesign | for design | par dizainu |  |
| payWords.forRemakes | for remakes | par pārtaisījumiem |  |
| payWords.forModels | for models | par modeļiem |  |
| payWords.onAllTypes | on all work types | visiem darba veidiem |  |
| payWords.onTypes | on {types} | darba veidiem: {types} |  |
| payWords.onlyWithOption | only with {name} | tikai ar opciju {name} |  |
| payWords.onTop | on top of other pay | papildus citai apmaksai |  |
| payWords.alsoRemakes | also pays remakes | apmaksā arī pārtaisījumus |  |
| payWords.autoHours | {h} h a day filled in automatically | {h} h dienā tiek aizpildītas automātiski |  |

### 4.75. Pay: people (`payPeople.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payPeople.owner | Owner | Īpašnieks |  |
| payPeople.admin | Administrator | Administrators |  |
| payPeople.doctor | Doctor | Ārsts |  |
| payPeople.technician | Technician | Zobu tehniķis |  |
| payPeople.assistant | Assistant | Asistents |  |
| payPeople.staff | Staff member | Darbinieks |  |

### 4.76. Payment plan (words) (`paymentPlan.*`, 3)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| paymentPlan.active | Active | Aktīvs | Активен |
| paymentPlan.completed | Completed | Pabeigts | Завершён |
| paymentPlan.cancelled | Cancelled | Atcelts | Отменён |

### 4.77. Payment plans (loading) (`usePaymentPlans.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| usePaymentPlans.noClinicThePaymentPlanCannot | No clinic — the payment plan cannot be created. | Nav klīnikas — maksājumu grafiku nevar izveidot. | Нет клиники — график платежей нельзя создать. |
| usePaymentPlans.thePaymentPlanCouldNotBe | The payment plan could not be put together. | Maksājumu grafiku neizdevās sastādīt. | График платежей не удалось составить. |

### 4.78. Payouts (`payouts.*`, 8)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payouts.exports | Exports | Eksports |  |
| payouts.exportsHelp | Files for the accountant. Each export is recorded in the audit log. | Faili grāmatvedim. Katrs eksports tiek ierakstīts audita žurnālā. |  |
| payouts.cancelledTitle | {n} unpaid step lines on cancelled jobs | Neapmaksātas posmu rindas atceltos darbos: {n} |  |
| payouts.cancelledHelp | The step was done before the job was cancelled. Keep the line, give it to someone else, or remove it with a reason. | Posms tika paveikts pirms darba atcelšanas. Paturiet rindu, nododiet to citam vai noņemiet, norādot iemeslu. |  |
| payouts.none | No payouts yet. | Izmaksu vēl nav. |  |
| payouts.monthTotal | {sum} € in all | kopā {sum} € |  |
| payouts.undoneTitle | Paid steps that were undone ({n}) | Apmaksāti posmi, kuru atzīme atcelta ({n}) |  |
| payouts.undoneHelp | These step lines were already in a payout when the step was marked not done. They stay as paid; settle them by hand if needed. | Šīs posmu rindas jau bija izmaksā, kad posms tika atzīmēts kā nepabeigts. Tās paliek apmaksātas; ja vajag, nokārtojiet tās manuāli. |  |

### 4.79. Payroll tabs (`payrollTabs.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payrollTabs.people | People | Darbinieki |  |
| payrollTabs.rates | Pay rates | Likmes |  |
| payrollTabs.payouts | Payouts | Izmaksas |  |
| payrollTabs.previousMonth | Previous month | Iepriekšējais mēnesis |  |
| payrollTabs.nextMonth | Next month | Nākamais mēnesis |  |

### 4.80. People and payroll (`workers.*`, 279)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| workers.inviteNotApplied | The account was created but did not join the clinic. Try again; if it repeats, report a bug. | Konts tika izveidots, bet netika pievienots klīnikai. Mēģiniet vēlreiz; ja tas atkārtojas, ziņojiet par kļūdu. |  |
| workers.debugConsole | Debug console | Atkļūdošanas konsole |  |
| workers.entryEntries | `({ logs }: Params) => `${logs.length} ${logs.length === 1 ? 'entry' : 'entries'}`` | `({ logs }: Params) => count(logs.length, 'ieraksts', 'ieraksti')` | `({ logs }: Params) => `${logs.length} ${ruPlural(logs.length, 'запись', 'записи', 'записей')}`` |
| workers.clear | Clear | Notīrīt |  |
| workers.logIsEmpty | Log is empty | Žurnāls ir tukšs |  |
| workers.allLinesAreExcludedNothingTo | All lines are excluded — nothing to confirm. | Visas rindas ir izslēgtas — nav ko apstiprināt. |  |
| workers.allEarlierLinesAreExcludedNothing | All earlier lines are excluded — nothing to confirm. | Visas agrākās rindas ir izslēgtas — nav ko apstiprināt. |  |
| workers.confirmedMonthWasMonthsWere | `({ done }: Params) => ` (${done} ${done === 1 ? 'month was' : 'months were'} confirmed)`` | `({ done }: Params) => ` (${count(done, 'mēnesis apstiprināts', 'mēneši apstiprināti')})`` | `({ done }: Params) => ` (${done} ${ruPlural(done, 'месяц подтверждён', 'месяца подтверждено', 'месяцев подтверждено')})`` |
| workers.payrollTablesNotFound | Payroll tables not found | Algu tabulas nav atrastas |  |
| workers.payroll | Payroll | Algas |  |
| workers.payoutTotalsCSV | Payout totals, CSV | Izmaksu kopsummas, CSV |  |
| workers.payouts | Payouts | Izmaksas |  |
| workers.eachPayoutLineSeparatelyCSV | Each payout line separately, CSV | Katra izmaksas rinda atsevišķi, CSV |  |
| workers.lines | Lines | Rindas |  |
| workers.futureMonthsAreNotCalculated | Future months are not calculated | Nākamie mēneši netiek aprēķināti |  |
| workers.only | Only | Tikai |  |
| workers.done | done | pabeigti |  |
| workers.jobsWithAnAssignedTechnicianOr | jobs with an assigned technician or designer are counted. A payout freezes its lines: changing a rate later does not recalculate a period already paid. | darbi ar piešķirtu zobu tehniķi vai dizaineru tiek ieskaitīti. Izmaksa iesaldē savas rindas: vēlāk mainot likmi, jau apmaksāts periods netiek pārrēķināts. |  |
| workers.employeesGross | Employees, gross ({label}) | Darbinieki, bruto ({label}) |  |
| workers.takeHome | take-home | uz rokas |  |
| workers.employerTaxes | Employer taxes | Darba devēja nodokļi |  |
| workers.invoicedCompanies | Invoiced (companies) | Pēc rēķiniem (uzņēmumi) |  |
| workers.noEmployerTaxesAdded | no employer taxes added | darba devēja nodokļi netiek pieskaitīti |  |
| workers.totalCostToClinic | Total cost to clinic | Kopējās izmaksas klīnikai |  |
| workers.inclPaidOut | incl. paid out | t. sk. izmaksāts |  |
| workers.theEmployerTaxRateIs0 | The employer tax rate is 0% — set it in Settings → Prices, otherwise the total cost for employees shows only gross pay. | Darba devēja nodokļu likme ir 0% — iestatiet to sadaļā Iestatījumi → Cenas, citādi darbinieku kopējās izmaksas rāda tikai bruto algu. |  |
| workers.someoneSPayIsEnteredAs | Someone's pay is entered as net, but the income tax rate is 0% — gross works out to the same number as net. Set it in Settings → Prices → Payroll taxes. | Kāda alga ir ievadīta kā neto, bet ienākuma nodokļa likme ir 0% — bruto sanāk tāds pats skaitlis kā neto. Iestatiet to sadaļā Iestatījumi → Cenas → Algas nodokļi. |  |
| workers.archived | Archived | Arhivēti |  |
| workers.peopleRemovedFromTheTeamWho | People removed from the team who have received payouts. No new pay is calculated for them — the history is here so that what was paid stays traceable. | No komandas noņemti cilvēki, kuri ir saņēmuši izmaksas. Viņiem netiek aprēķināta jauna samaksa — vēsture ir šeit, lai izmaksātais paliktu izsekojams. |  |
| workers.unknown | Unknown | Nezināms |  |
| workers.removedFromTeamPayoutPayouts | `({ theirs }: Params) => `${theirs.length} ${theirs.length === 1 ? 'payout' : 'payouts'} · removed from team`` | `({ theirs }: Params) => `${count(theirs.length, 'izmaksa', 'izmaksas')} · noņemts no komandas`` | `({ theirs }: Params) => `${theirs.length} ${ruPlural(theirs.length, 'выплата', 'выплаты', 'выплат')} · удалён(а) из команды`` |
| workers.doneWithNoTechnicianOrDesigner | `({ unassigned }: Params) => `${unassigned.length} done ${unassigned.length === 1 ? 'job' : 'jobs'} with no technician or designer — nobody gets paid for ${unassigned.length === 1 ? 'it' : 'them'}`` | `({ unassigned }: Params) => `${count(unassigned.length, 'pabeigts darbs', 'pabeigti darbi')} bez zobu tehniķa vai dizainera — par ${one(unassigned.length) ? 'to' : 'tiem'} neviens nesaņem samaksu`` | `({ unassigned }: Params) => `${unassigned.length} ${ruPlural(unassigned.length, 'готовая работа', 'готовые работы', 'готовых работ')} без техника или дизайнера — за ${ruPlural(unassigned.length, 'неё', 'них', 'них')} никто не получает оплату`` |
| workers.openTheJobAndSetThe | Open the job and set the Technician. Without one, the job reaches no pay line and no staff member's warnings either. | Atveriet darbu un norādiet zobu tehniķi. Bez tā darbs nenonāk nevienā samaksas rindā un arī neviena darbinieka brīdinājumos. |  |
| workers.openJob | Open job | Atvērt darbu |  |
| workers.noStaff | No staff. | Nav darbinieku. |  |
| workers.unnamed | Unnamed | Bez vārda |  |
| workers.owner | owner | īpašnieks |  |
| workers.invoices | invoices | rēķini |  |
| workers.noPayRulesSet | No pay rules set | Nav samaksas noteikumu |  |
| workers.unpaidAssignedDoneRuleRulesLine | `({ workerRates, lines, assignedDone }: Params) => `${workerRates.length} ${workerRates.length === 1 ? 'rule' : 'rules'} · ${lines.length} unpaid ${lines.length === 1 ? 'line' : 'lines'} · ${assignedDone} assigned done ${assignedDone === 1 ? 'job' : 'jobs'}`` | `({ workerRates, lines, assignedDone }: Params) => `${count(workerRates.length, 'noteikums', 'noteikumi')} · ${count(lines.length, 'neapmaksāta rinda', 'neapmaksātas rindas')} · ${count(assignedDone, 'piešķirts pabeigts darbs', 'piešķirti pabeigti darbi')}`` | `({ workerRates, lines, assignedDone }: Params) => `${workerRates.length} ${ruPlural(workerRates.length, 'правило', 'правила', 'правил')} · ${lines.length} ${ruPlural(lines.length, 'неоплаченная строка', 'неоплаченные строки', 'неоплаченных строк')} · ${assignedDone} ${ruPlural(assignedDone, 'назначенная готовая работа', 'назначенные готовые работы', 'назначенных готовых работ')}`` |
| workers.attentionJobNeedsJobsNeed | `({ openIssues }: Params) => `${openIssues} ${openIssues === 1 ? 'job needs' : 'jobs need'} attention`` | `({ openIssues }: Params) => `${count(openIssues, 'darbam', 'darbiem')} vajadzīga uzmanība`` | `({ openIssues }: Params) => `${openIssues} ${ruPlural(openIssues, 'работа требует', 'работы требуют', 'работ требуют')} внимания`` |
| workers.paidOut | Paid out | Izmaksāts |  |
| workers.unpaid | Unpaid | Neapmaksāts |  |
| workers.everythingCurrentlyOwedToThisPerson | Everything currently owed to this person — this month's unpaid work plus every confirmed but not yet paid payout from any month | Viss, kas šobrīd pienākas šim cilvēkam — šī mēneša neapmaksātais darbs un visas apstiprinātās, bet vēl neizmaksātās izmaksas no jebkura mēneša |  |
| workers.totalUnpaid | Total unpaid | Kopā neapmaksāts |  |
| workers.invoiceAmount | invoice amount | rēķina summa |  |
| workers.netTakeHome | net (take-home) | neto (uz rokas) |  |
| workers.gross | gross | bruto |  |
| workers.cost | cost | izmaksas |  |
| workers.unpaidLines | Unpaid lines | Neapmaksātās rindas |  |
| workers.addAPayRuleToStart | Add a pay rule to start calculating. | Pievienojiet samaksas noteikumu, lai sāktu aprēķinu. |  |
| workers.noUnpaidWorkInThisPeriod | No unpaid work in this period. | Šajā periodā nav neapmaksāta darba. |  |
| workers.includeInPayout | Include in payout | Iekļaut izmaksā |  |
| workers.leaveOutOfThisPayout | Leave out of this payout | Neiekļaut šajā izmaksā |  |
| workers.leftOutUnpaidAndUpAgain | `({ left }: Params) => `${left} ${left === 1 ? 'line' : 'lines'} left out — ${left === 1 ? 'it stays' : 'they stay'} unpaid and ${left === 1 ? 'comes' : 'come'} up again next period`` | `({ left }: Params) => `${count(left, 'rinda izlaista', 'rindas izlaistas')} — ${one(left) ? 'tā paliek' : 'tās paliek'} ${one(left) ? 'neapmaksāta' : 'neapmaksātas'} un nākamajā periodā parādās atkal`` | `({ left }: Params) => `${left} ${ruPlural(left, 'строка исключена', 'строки исключены', 'строк исключено')} — ${ruPlural(left, 'она остаётся неоплаченной и появится', 'они остаются неоплаченными и появятся', 'они остаются неоплаченными и появятся')} снова в следующем периоде`` |
| workers.confirmPayout | Confirm payout | Apstiprināt izmaksu |  |
| workers.confirmedPayoutsFromOtherMonthsNot | Confirmed payouts from other months — not yet paid | Apstiprinātas izmaksas no citiem mēnešiem — vēl nav izmaksātas |  |
| workers.clickARowToSeeWhich | Click a row to see which jobs it contains. | Noklikšķiniet uz rindas, lai redzētu, kurus darbus tā ietver. |  |
| workers.payoutsForThisPeriod | Payouts for this period | Šī perioda izmaksas |  |
| workers.whySomeJobsAreNotHere | Why some jobs are not here | Kāpēc daži darbi šeit nav redzami |  |
| workers.jobJobs | `({ iss }: Params) => iss.count === 1 ? 'job' : 'jobs'` | `({ iss }: Params) => one(iss.count) ? 'darbs' : 'darbi'` | `({ iss }: Params) => ruPlural(iss.count, 'работа', 'работы', 'работ')` |
| workers.openThePeriod | Open the {m} period | Atvērt periodu {m} |  |
| workers.hide | hide | slēpt |  |
| workers.show | show | rādīt |  |
| workers.unsettledFromEarlier | Unsettled from earlier | Nenokārtots no agrāka laika |  |
| workers.month | month | mēnesis |  |
| workers.months | months | mēneši |  |
| workers.doneJobsThatNeverHadA | Done jobs that never had a payout confirmed. Open to see. | Pabeigti darbi, kuriem izmaksa nekad nav apstiprināta. Atveriet, lai redzētu. |  |
| workers.openThisMonth | Open this month | Atvērt šo mēnesi |  |
| workers.lineLines | `({ p }: Params) => p.lines.length === 1 ? 'line' : 'lines'` | `({ p }: Params) => one(p.lines.length) ? 'rinda' : 'rindas'` | `({ p }: Params) => ruPlural(p.lines.length, 'строка', 'строки', 'строк')` |
| workers.eachMonthGetsItsOwnPayout | Each month gets its own payout under that month — so each month's cost stays where the work was done. | Katram mēnesim ir sava izmaksa šī mēneša sadaļā — tāpēc katra mēneša izmaksas paliek tur, kur darbs tika paveikts. |  |
| workers.settleEarlierMonths | Settle earlier months | Nokārtot agrākos mēnešus |  |
| workers.revisionsPaidEarlierRecalculation | Revisions paid earlier — recalculation | Agrāk apmaksātie pārtaisījumi — pārrēķins |  |
| workers.rate | rate | likme |  |
| workers.rates | rates | likmes |  |
| workers.revisionsAlreadyPaidOutGroupedBy | Revisions already paid out, grouped by what was actually paid for them. Enter the correct rate and see the difference. | Jau izmaksātie pārtaisījumi, sagrupēti pēc tā, cik par tiem faktiski samaksāts. Ievadiet pareizo likmi un redziet starpību. |  |
| workers.nothingIsChanged | Nothing is changed | Nekas netiek mainīts |  |
| workers.theConfirmedPayoutStaysUntouchedThis | — the confirmed payout stays untouched; this is only a calculation. | — apstiprinātā izmaksa paliek neskarta; tas ir tikai aprēķins. |  |
| workers.lineLines2 | `({ r }: Params) => r.g.lines.length === 1 ? 'line' : 'lines'` | `({ r }: Params) => one(r.g.lines.length) ? 'rinda' : 'rindas'` | `({ r }: Params) => ruPlural(r.g.lines.length, 'строка', 'строки', 'строк')` |
| workers.paid | paid | samaksāts |  |
| workers.correctRate | Correct rate | Pareizā likme |  |
| workers.shouldBe | Should be | Jābūt |  |
| workers.underpaid | underpaid  | nepietiekami samaksāts  |  |
| workers.overpaid | overpaid  | pārmaksāts  |  |
| workers.thatIsNotANumberDifference | That is not a number — difference not calculated. | Tas nav skaitlis — starpība netiek aprēķināta. |  |
| workers.downloadLines | Download lines | Lejupielādēt rindas |  |
| workers.totalToClaim | Total to claim | Kopā pieprasāms |  |
| workers.engagement | Engagement | Sadarbības veids |  |
| workers.employee | Employee | Darbinieks |  |
| workers.invoices2 | Invoices | Rēķini |  |
| workers.theAmountIsTheInvoiceAmount | The amount is the invoice amount. No employer taxes are added — taxes are the invoicer's own concern. | Summa ir rēķina summa. Darba devēja nodokļi netiek pieskaitīti — nodokļi ir rēķina izrakstītāja paša ziņā. |  |
| workers.theAmountIsGrossPayWith | The amount is gross pay, with employer taxes added on top. | Summa ir bruto alga, kurai pieskaitīti darba devēja nodokļi. |  |
| workers.payRuleAmountsAre | Pay rule amounts are | Samaksas noteikumu summas ir |  |
| workers.gross2 | Gross | Bruto |  |
| workers.netTakeHome2 | Net (take-home) | Neto (uz rokas) |  |
| workers.theAmountEnteredIsWhatThe | The amount entered is what the person takes home. Gross and employer cost are worked back from it — tax rates are in Settings → Prices → Payroll taxes. | Ievadītā summa ir tā, ko cilvēks saņem uz rokas. Bruto un darba devēja izmaksas tiek aprēķinātas no tās — nodokļu likmes ir sadaļā Iestatījumi → Cenas → Algas nodokļi. |  |
| workers.theAmountEnteredIsGrossPay | The amount entered is gross pay. If you agree on a take-home amount, choose "Net" — otherwise the employee's share of tax is left out of the clinic's cost. | Ievadītā summa ir bruto alga. Ja vienojaties par summu uz rokas, izvēlieties „Neto” — citādi darbinieka nodokļu daļa netiek iekļauta klīnikas izmaksās. |  |
| workers.enterAnAmountInEurosE | Enter an amount in euros, e.g. 700. | Ievadiet summu eiro, piem., 700. |  |
| workers.default | Default ({kogumispensionProtsent}%) | Noklusējums ({kogumispensionProtsent}%) |  |
| workers.none | None | Nav |  |
| workers.taxProfile | Tax profile | Nodokļu profils |  |
| workers.fundedPensionIIPillar | Funded pension (II pillar) | Fondētā pensija (2. līmenis) |  |
| workers.taxFreeAllowance | Tax-free allowance | Neapliekamais minimums |  |
| workers.onlyAffectsWorkingGrossOutFrom | Only affects working gross out from net. Empty = the clinic default ({maksuvabaTuluKuus} €). Enter 0 if the person does not use the tax-free allowance here — e.g. it is used with another employer. | Ietekmē tikai bruto aprēķinu no neto. Tukšs = klīnikas noklusējums ({maksuvabaTuluKuus} €). Ievadiet 0, ja cilvēks šeit neizmanto neapliekamo minimumu — piem., to izmanto pie cita darba devēja. |  |
| workers.fundedPension | Funded pension ({ii}%) | Fondētā pensija ({ii}%) |  |
| workers.unemploymentInsurance | Unemployment insurance ({tootajaTootuskindlustusProtsent}%) | Bezdarba apdrošināšana ({tootajaTootuskindlustusProtsent}%) |  |
| workers.incomeTax | Income tax ({tulumaksProtsent}%) | Ienākuma nodoklis ({tulumaksProtsent}%) |  |
| workers.takeHome2 | Take-home | Uz rokas |  |
| workers.employerTaxes2 | Employer taxes ({tooandjaMaksudProtsent}%) | Darba devēja nodokļi ({tooandjaMaksudProtsent}%) |  |
| workers.costToClinic | Cost to clinic | Izmaksas klīnikai |  |
| workers.payslipEstimate | Payslip (estimate) | Algas lapiņa (aptuveni) |  |
| workers.calculatedWithTheRatesInSettings | Calculated with the rates in Settings → Prices → Payroll taxes. This is not an accounting payslip — the social tax minimum and annual recalculations are not taken into account here. | Aprēķināts ar likmēm no sadaļas Iestatījumi → Cenas → Algas nodokļi. Šī nav grāmatvedības algas lapiņa — sociālā nodokļa minimums un gada pārrēķini šeit netiek ņemti vērā. |  |
| workers.enterAMultiplierEG2 | Enter a multiplier, e.g. 2 or 1.5. | Ievadiet reizinātāju, piem., 2 vai 1.5. |  |
| workers.rushJobMultiplier | Rush job multiplier | Steidzama darba reizinātājs |  |
| workers.onARushJobThisPerson | On a rush job, this person's per-tooth and per-job pay is multiplied by this number. Empty = 1×, no rush premium is paid. Percentage rules are not multiplied — the job price already carries the clinic's multiplier ({kiirtooKordaja}×), so the percentage grows anyway. | Steidzamā darbā šī cilvēka samaksu par zobu un par darbu reizina ar šo skaitli. Tukšs = 1×, steidzamības piemaksa netiek maksāta. Procentuālie noteikumi netiek reizināti — darba cenā jau ir klīnikas reizinātājs ({kiirtooKordaja}×), tāpēc procenti tik un tā pieaug. |  |
| workers.paid2 | paid {paid_at} | samaksāts {paid_at} |  |
| workers.confirmedUnpaid | confirmed, unpaid | apstiprināts, neapmaksāts |  |
| workers.markAsPaid | Mark as paid | Atzīmēt kā samaksātu |  |
| workers.undoMarkingAsPaid | Undo marking as paid | Atsaukt atzīmi „samaksāts” |  |
| workers.undo | Undo | Atsaukt |  |
| workers.description | Description | Apraksts |  |
| workers.qty | Qty | Daudz. |  |
| workers.rate2 | Rate | Likme |  |
| workers.amount | Amount | Summa |  |
| workers.total | Total | Kopā |  |
| workers.toothTeeth | `({ teeth }: Params) => teeth === 1 ? 'tooth' : 'teeth'` | `({ teeth }: Params) => one(teeth) ? 'zobs' : 'zobi'` | `({ teeth }: Params) => ruPlural(teeth, 'зуб', 'зуба', 'зубов')` |
| workers.deletePayout | Delete payout | Dzēst izmaksu |  |
| workers.paidPayoutDelete | Paid payout — delete? | Samaksāta izmaksa — dzēst? |  |
| workers.delete | Delete? | Dzēst? |  |
| workers.yes | Yes | Jā |  |
| workers.no | No | Nē |  |
| workers.enterAnAmount | Enter an amount. | Ievadiet summu. |  |
| workers.payRules | Pay rules | Samaksas noteikumi |  |
| workers.aRuleWithAWorkType | A rule with a work type takes precedence over a general rule — so you can have "15 €/tooth, but Allon4 is 200 € per job". One rule can cover several types, so you don't have to write ten identical rules for the same price. | Noteikumam ar darba veidu ir priekšroka pār vispārīgu noteikumu — tā var būt „15 €/zobs, bet Allon4 ir 200 € par darbu”. Viens noteikums var aptvert vairākus veidus, tāpēc nav jāraksta desmit vienādi noteikumi ar to pašu cenu. |  |
| workers.paidFor | Paid for | Par ko maksā |  |
| workers.saysWhatTheRuleCoversThe | says what the rule covers: the work done, design, a revision or a model. To give revisions their own price, add a separate "Revision" rule — e.g. 8 €/tooth. Without a revision rule, a job rule covers revisions only if "Also covers revisions" is ticked. | nosaka, uz ko attiecas noteikums: paveikto darbu, dizainu, pārtaisījumu vai modeli. Lai pārtaisījumiem būtu sava cena, pievienojiet atsevišķu noteikumu „Pārtaisījums” — piem., 8 €/zobs. Bez pārtaisījumu noteikuma darba noteikums attiecas uz pārtaisījumiem tikai tad, ja atzīmēts „Attiecas arī uz pārtaisījumiem”. |  |
| workers.model | Model | Modelis |  |
| workers.isPaidOnAJobMarked | is paid on a job marked as having a model — it adds to the production pay rather than competing with it. The most common is "Job pay (fixed)", e.g. 5 € per model. | tiek apmaksāts darbā, kas atzīmēts kā ar modeli — tas papildina izgatavošanas samaksu, nevis konkurē ar to. Visbiežāk izmanto „Darba samaksa (fiksēta)”, piem., 5 € par modeli. |  |
| workers.noRules | No rules. | Nav noteikumu. |  |
| workers.editAmount | Edit amount | Labot summu |  |
| workers.additive | additive | papildus |  |
| workers.forDesign | for design | par dizainu |  |
| workers.forRevisions | for revisions | par pārtaisījumiem |  |
| workers.forModels | for models | par modeļiem |  |
| workers.hDay | h/day | st./dienā |  |
| workers.revisionsPaid | revisions paid | pārtaisījumi apmaksāti |  |
| workers.deleteRule | Delete rule | Dzēst noteikumu |  |
| workers.type | Type | Veids |  |
| workers.workDays | Work days | Darba dienas |  |
| workers.m | M | P |  |
| workers.t | T | O |  |
| workers.w | W | T |  |
| workers.t2 | T | C |  |
| workers.f | F | Pk |  |
| workers.s | S | S |  |
| workers.s2 | S | Sv |  |
| workers.fillInHoursAutomatically | Fill in hours automatically | Aizpildīt stundas automātiski |  |
| workers.hoursPerDay | Hours per day | Stundas dienā |  |
| workers.paidINADDITIONToProductionPay | Paid IN ADDITION to production pay, not instead of it | Maksā PAPILDUS izgatavošanas samaksai, nevis tās vietā |  |
| workers.additive2 | Additive | Papildus |  |
| workers.appliesOnlyWhenThereIsNo | Applies only when there is no separate 'Revision' rule | Darbojas tikai tad, ja nav atsevišķa noteikuma „Pārtaisījums” |  |
| workers.alsoCoversRevisions | Also covers revisions | Attiecas arī uz pārtaisījumiem |  |
| workers.addRule | Add rule | Pievienot noteikumu |  |
| workers.onlyForWorkTypes | Only for work types | Tikai darba veidiem |  |
| workers.onlyWithOption | Only with option | Tikai ar opciju |  |
| workers.onlyWithOptionHint | chosen on the job, e.g. Metal bar. More specific than a work type alone. | izvēlēta darbā, piem., Metāla stienis. Konkrētāka nekā tikai darba veids. |  |
| workers.anyOption | Any option or none | Jebkurš variants vai bez tā |  |
| workers.withOption | with {name} | ar variantu {name} |  |
| workers.noneSelectedMeansAllJobs | — none selected means all jobs | — ja nekas nav izvēlēts, visiem darbiem |  |
| workers.allJobs | All jobs | Visi darbi |  |
| workers.pickWorkTypesAsItStands | Pick work types — as it stands, this pay would be added to every job. | Izvēlieties darba veidus — pašlaik šī samaksa tiktu pieskaitīta katram darbam. |  |
| workers.aModelIsMarkedOnThe | A model is marked on the job next to Rush, not as a work item — this rule would never apply. Choose "Paid for: Model" instead. | Modeli atzīmē darbā blakus „Steidzami”, nevis kā darba pozīciju — šis noteikums nekad nestātos spēkā. Tā vietā izvēlieties „Apmaksā par: Modelis”. |  |
| workers.fixIt | Fix it | Labot |  |
| workers.name | Name | Nosaukums |  |
| workers.eGGumDesign | e.g. Gum design | piem., Smaganu dizains |  |
| workers.shownOnThePayrollLineSo | Shown on the payroll line so similar extras can be told apart. | Redzams algas rindā, lai līdzīgas piemaksas varētu atšķirt. |  |
| workers.mondayToFridayAManuallyEntered |  Monday to Friday; a manually entered day takes precedence. |  no pirmdienas līdz piektdienai; manuāli ievadītai dienai ir priekšroka. |  |
| workers.enterTheNumberOfHours | Enter the number of hours. | Ievadiet stundu skaitu. |  |
| workers.workHours | Work hours | Darba stundas |  |
| workers.noHoursEntered | No hours entered. | Stundas nav ievadītas. |  |
| workers.date | Date | Datums |  |
| workers.hours | Hours | Stundas |  |
| workers.note | Note | Piezīme |  |
| workers.add | Add | Pievienot |  |
| workers.deleteAccountPermanently | Delete account permanently | Dzēst kontu neatgriezeniski |  |
| workers.deletePermanentlyTheUsernameBecomesAvailable | Delete {name} permanently? The username becomes available again. | Dzēst {name} neatgriezeniski? Lietotājvārds atkal kļūs brīvs. |  |
| workers.deleting | Deleting… | Dzēš… |  |
| workers.yesDelete | Yes, delete | Jā, dzēst |  |
| workers.cancel | Cancel | Atcelt |  |
| workers.removeFromTeam | Remove from team | Noņemt no komandas |  |
| workers.remove | Remove {name}? | Noņemt {name}? |  |
| workers.removing | Removing… | Noņem… |  |
| workers.yesRemove | Yes, remove | Jā, noņemt |  |
| workers.removalFailed | Removal failed | Neizdevās noņemt |  |
| workers.passwordMustBeAtLeast | Password must be at least {n} characters | Parolei jābūt vismaz {n} rakstzīmes garai |  |
| workers.settingThePasswordFailed | Setting the password failed | Neizdevās iestatīt paroli |  |
| workers.deletionFailed | Deletion failed | Neizdevās dzēst |  |
| workers.restoringFailed | Restoring failed | Neizdevās atjaunot |  |
| workers.creatingTheAccountFailed | Creating the account failed | Neizdevās izveidot kontu |  |
| workers.thisUsernameIsAlreadyTakenThe | This username is already taken. The account cannot be created again — if this is a previously removed member, add them back below and set a new password. | Šis lietotājvārds jau ir aizņemts. Kontu nevar izveidot vēlreiz — ja tas ir agrāk noņemts darbinieks, pievienojiet viņu atpakaļ zemāk un iestatiet jaunu paroli. |  |
| workers.supabaseEmailLimitReachedTurnOff | Supabase email limit reached. Turn off "Confirm email" under Supabase → Authentication → Providers → Email — in-house accounts do not need confirming, and then no emails are sent at all. Then try again. | Sasniegts Supabase e-pastu limits. Izslēdziet „Confirm email” sadaļā Supabase → Authentication → Providers → Email — iekšējiem kontiem apstiprināšana nav vajadzīga, un tad e-pasti netiek sūtīti vispār. Pēc tam mēģiniet vēlreiz. |  |
| workers.onlyTheClinicOwnerCanManage | Only the clinic owner can manage the team. | Komandu var pārvaldīt tikai klīnikas īpašnieks. |  |
| workers.team | Team | Komanda |  |
| workers.manageStaffAndTheirPermissions | Manage staff and their permissions. | Pārvaldiet darbiniekus un viņu tiesības. |  |
| workers.owner2 | Owner | Īpašnieks |  |
| workers.staffMember | Staff member | Darbinieks |  |
| workers.addStaffMember | Add staff member | Pievienot darbinieku |  |
| workers.pickAStaffMemberToView | Pick a staff member to view and change their permissions | Izvēlieties darbinieku, lai skatītu un mainītu viņa tiesības |  |
| workers.theOwnerHasAllPermissionsThey | The owner has all permissions. They cannot be restricted. | Īpašniekam ir visas tiesības. Tās nevar ierobežot. |  |
| workers.staffPermissions | Staff permissions | Darbinieka tiesības |  |
| workers.setANewPassword | Set a new password | Iestatīt jaunu paroli |  |
| workers.newPassword | New password: | Jaunā parole: |  |
| workers.copy | Copy | Kopēt |  |
| workers.atLeastNCharacters | At least {n} characters | Vismaz {n} rakstzīmes |  |
| workers.saving | Saving… | Saglabā… |  |
| workers.set | Set | Iestatīt |  |
| workers.aUsernameAccountHasNoMailbox | A username account has no mailbox to send a reset email to — you set the password and pass it on to the staff member. | Kontam ar lietotājvārdu nav e-pasta, uz kuru nosūtīt paroles atiestatīšanu — jūs iestatāt paroli un nododat to darbiniekam. |  |
| workers.thisStaffMember | this staff member | šo darbinieku |  |
| workers.removesThemFromTheClinicAnd | Removes them from the clinic and revokes all permissions. The account itself is not deleted and their completed jobs stay — their name still shows on them. You can add them back below if needed. | Noņem darbinieku no klīnikas un atsauc visas tiesības. Pats konts netiek dzēsts, un pabeigtie darbi paliek — viņa vārds uz tiem joprojām redzams. Ja vajag, viņu var pievienot atpakaļ zemāk. |  |
| workers.mfaResetTitle | Two-factor sign-in | Divpakāpju pieteikšanās |  |
| workers.mfaResetReason | Reason (required), e.g. lost phone, no backup | Iemesls (obligāts), piem., pazaudēts tālrunis, nav rezerves kopijas |  |
| workers.mfaResetButton | Reset two-factor sign-in | Atiestatīt divpakāpju pieteikšanos |  |
| workers.mfaResetting | Resetting… | Atiestata… |  |
| workers.mfaResetConfirm | Reset {name}'s two-factor sign-in? All their authenticators are removed and they are signed out on every device. At their next sign-in Wivo asks them to set up a new one. | Atiestatīt divpakāpju pieteikšanos lietotājam {name}? Visi viņa autentifikatori tiek noņemti, un viņš tiek izrakstīts visās ierīcēs. Nākamajā pieteikšanās reizē Wivo lūgs iestatīt jaunu. |  |
| workers.mfaResetDone | Done. {name} is signed out everywhere and sets up a new authenticator at the next sign-in. | Gatavs. {name} ir izrakstīts visur un nākamajā pieteikšanās reizē iestatīs jaunu autentifikatoru. |  |
| workers.mfaResetHelp | For a lost phone with no backup. Only an owner can do this, signed in with the second factor; never for another owner. {name} gets a notification, and the reason goes into the audit log. | Pazaudētam tālrunim bez rezerves kopijas. To var izdarīt tikai īpašnieks, kas pieteicies ar otro faktoru; nekad citam īpašniekam. {name} saņems paziņojumu, un iemesls tiek ierakstīts audita žurnālā. |  |
| workers.thisAccount | this account | šo kontu |  |
| workers.removedFromClinic | Removed from clinic ({removedCount}) | Noņemti no klīnikas ({removedCount}) |  |
| workers.justRemoved | Just removed ({recentlyRemovedCount}) | Tikko noņemti ({recentlyRemovedCount}) |  |
| workers.nobodyHasBeenRemovedInThe | Nobody has been removed in the last minute. | Pēdējā minūtē neviens nav noņemts. |  |
| workers.addBack | Add back | Pievienot atpakaļ |  |
| workers.showOnlyJustRemoved | Show only just removed | Rādīt tikai tikko noņemtos |  |
| workers.showAllRemoved | Show all removed ({removedCount}) | Rādīt visus noņemtos ({removedCount}) |  |
| workers.accountCreated | Account created! | Konts izveidots! |  |
| workers.giveTheseDetailsToTheStaff | Give these details to the staff member to sign in: | Nododiet darbiniekam šos datus pieteikšanās vajadzībām: |  |
| workers.username | Username | Lietotājvārds |  |
| workers.password | Password | Parole |  |
| workers.theStaffMemberCanChangeThe | The staff member can change the password later in Settings. | Darbinieks vēlāk var nomainīt paroli sadaļā Iestatījumi. |  |
| workers.close | Close | Aizvērt |  |
| workers.staffMemberName | Staff member name | Darbinieka vārds |  |
| workers.username2 | Username * | Lietotājvārds * |  |
| workers.technician | technician | tehnikis |  |
| workers.noEmailNeededIfYouLike | No email needed. If you like, you can enter a real email address — then that person can reset their own password. For a username account, the owner resets the password. | E-pasts nav vajadzīgs. Ja vēlaties, varat ievadīt īstu e-pasta adresi — tad šī persona pati varēs atiestatīt savu paroli. Kontam ar lietotājvārdu paroli atiestata īpašnieks. |  |
| workers.password2 | Password * | Parole * |  |
| workers.youSetThePasswordGiveIt | You set the password. Give it to the staff member. | Paroli iestatāt jūs. Nododiet to darbiniekam. |  |
| workers.createAccount | Create account | Izveidot kontu |  |
| workers.cancel2 | Cancel | Atcelt |  |
| workers.forTheAccountant | For the accountant | Grāmatvedim |  |
| workers.forTheAccountantHint | The month's confirmed payouts, as two files: one row per person, and the lines behind it. Job codes only, never a patient's name. | Mēneša apstiprinātās izmaksas divos failos: viena rinda par katru personu un rindas, kas to veido. Tikai darbu kodi, nekad pacienta vārds. |  |
| workers.notConfirmedYet | Not yet confirmed for {month}: {names}. Their pay is in the accountant's export once confirmed. | Vēl nav apstiprināts par {month}: {names}. Viņu samaksa nonāks grāmatveža eksportā pēc apstiprināšanas. |  |
| workers.employerContributions | Employer contributions | Darba devēja iemaksas |  |
| workers.grossBeforeTax | gross, before tax | bruto, pirms nodokļiem |  |
| workers.payIsGrossHere | Pay is shown gross, before tax. Wivo does no tax for this clinic's country: the accountant makes the payslips and the tax report from the monthly export. | Samaksa šeit redzama bruto, pirms nodokļiem. Wivo neaprēķina nodokļus šīs klīnikas valstij: algas lapiņas un nodokļu pārskatu sagatavo grāmatvedis no ikmēneša eksporta. |  |
| workers.earlierMonths | Earlier months | Iepriekšējie mēneši |  |
| workers.earlierMonthsHint | Work and monthly salary from earlier months that nobody has confirmed yet. Open the card to settle them, each in its own month. | Darbs un mēnešalga par iepriekšējiem mēnešiem, ko vēl neviens nav apstiprinājis. Atveriet kartīti, lai tos nokārtotu, katru savā mēnesī. |  |
| workers.changeName | Change name | Mainīt vārdu |  |
| workers.saveName | Save | Saglabāt |  |
| workers.noNameYet | No name yet | Vārds vēl nav norādīts |  |
| workers.lvTaxProfile | Tax profile (Latvia) | Nodokļu profils (Latvija) |  |
| workers.lvTaxBooklet | Tax booklet with us | Algas nodokļa grāmatiņa pie mums |  |
| workers.lvDependents | Dependents | Apgādājamie |  |
| workers.lvPensioner | Pensioner | Pensionārs |  |
| workers.lvYes | Yes | Jā |  |
| workers.lvNo | No | Nē |  |
| workers.lvTaxProfileHelp | With the tax booklet here, {minimum} € a month is tax-free. Each dependent takes another {dependent} € off. A pensioner pays a lower social tax. | Ja algas nodokļa grāmatiņa ir pie mums, {minimum} € mēnesī ir neapliekami. Katrs apgādājamais samazina apliekamo summu vēl par {dependent} €. Pensionārs maksā mazākas sociālās iemaksas. |  |
| workers.lvSocialEmployee | Social tax {pct}% | Sociālās iemaksas {pct}% |  |
| workers.lvIncomeTax | Income tax {pct}% | Iedzīvotāju ienākuma nodoklis {pct}% |  |
| workers.lvEmployerSocial | Employer social tax {pct}% | Darba devēja sociālās iemaksas {pct}% |  |
| workers.lvMinWageNote | Gross is below the minimum wage, so social tax is calculated on {min} €. | Bruto ir zem minimālās algas, tāpēc sociālās iemaksas aprēķina no {min} €. |  |
| workers.lvEstimateNote | Estimate based on Latvian rates {year}. Not an accounting payslip. | Aplēse pēc Latvijas {year}. gada likmēm. Tā nav grāmatvedības algas lapiņa. |  |
| workers.toPayThisMonth | To pay this month | Izmaksājams šomēnes |  |
| workers.notPaidYet | Not paid yet | Vēl nav izmaksāts |  |
| workers.nLines | {n} lines | Rindas: {n} |  |
| workers.lastPaidOn | Last paid {date} | Pēdējā izmaksa {date} |  |
| workers.neverPaidYet | Nothing paid yet | Vēl nekas nav izmaksāts |  |
| workers.confirmMovesLines | Confirms {n} lines, {sum} €, as one payout | Apstiprina rindas ({n}), {sum} €, kā vienu izmaksu |  |
| workers.moreSettings | More settings | Citi iestatījumi |  |
| workers.passwordCodeTitle | Confirm with your authenticator | Apstipriniet ar autentifikatoru |  |
| workers.passwordCodeExplanation | A new password signs this person out of every device. Enter a code from your authenticator app. | Jauna parole izraksta šo personu no visām ierīcēm. Ievadiet kodu no savas autentifikatora lietotnes. |  |

### 4.81. Period metrics (`periodMetrics.*`, 12)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| periodMetrics.income | Income | Ienākumi | Доход |
| periodMetrics.revenue | Revenue | Apgrozījums | Выручка |
| periodMetrics.invoiced | Invoiced | Izrakstīts rēķinos | Выставлено |
| periodMetrics.received | Received | Saņemts | Получено |
| periodMetrics.jobPricesExcludingRevisionFees | Job prices, excluding revision fees | Darbu cenas, neskaitot maksu par pārtaisījumiem | Цены работ без оплаты переделок |
| periodMetrics.jobPricesIncludingRevisionFees | Job prices, including revision fees | Darbu cenas, ieskaitot maksu par pārtaisījumiem | Цены работ с оплатой переделок |
| periodMetrics.putOnInvoicesExcludingVAT | Put on invoices, excluding VAT | Iekļauts rēķinos, bez PVN | Выставлено в счетах, без НДС |
| periodMetrics.moneyActuallyReceived | Money actually received | Faktiski saņemtā nauda | Фактически полученные деньги |
| periodMetrics.jobJobs | `({ m }: Params) => `${m.tood} ${m.tood === 1 ? 'job' : 'jobs'}`` | `({ m }: Params) => count(m.tood, 'darbs', 'darbi')` | `({ m }: Params) => `${m.tood} ${ruPlural(m.tood, 'работа', 'работы', 'работ')}`` |
| periodMetrics.revisionRevisions | `({ m }: Params) => `${m.muudatused} ${m.muudatused === 1 ? 'revision' : 'revisions'}`` | `({ m }: Params) => count(m.muudatused, 'pārtaisījums', 'pārtaisījumi')` | `({ m }: Params) => `${m.muudatused} ${ruPlural(m.muudatused, 'переделка', 'переделки', 'переделок')}`` |
| periodMetrics.originalRevisions | {hambadOriginaal} original · {hambadMuudatused} revisions | {hambadOriginaal} sākotnējie · {hambadMuudatused} pārtaisījumi | исходные: {hambadOriginaal} · переделки: {hambadMuudatused} |
| periodMetrics.original | {hambadOriginaal} original | {hambadOriginaal} sākotnējie | исходные: {hambadOriginaal} |

### 4.82. Permissions (`usePermissions.*`, 42)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| usePermissions.canAddUseAndCountStock | Can add, use, return and count stock. | Var pievienot, izlietot, atgriezt un inventarizēt krājumus. | Может добавлять, расходовать, возвращать и пересчитывать товары на складе. |
| usePermissions.manageStock | Manage stock | Pārvaldīt krājumus | Управление складом |
| usePermissions.installUpdates | Install updates | Instalēt atjauninājumus | Установка обновлений |
| usePermissions.approvesWivoUpdates | Approves this clinic's Wivo updates, with a fresh authenticator code each time. | Apstiprina šīs klīnikas Wivo atjauninājumus, katru reizi ar jaunu autentifikatora kodu. | Подтверждает обновления Wivo для этой клиники, каждый раз со свежим кодом из аутентификатора. |
| usePermissions.networkOrders | Network orders | Network pasūtījumi | Заказы Network |
| usePermissions.networkOrdersHelp | Sees, accepts, prices and answers orders from Wivo Network clients. | Redz, pieņem, nosaka cenu un atbild uz Wivo Network klientu pasūtījumiem. | Видит, принимает, оценивает заказы клиентов Wivo Network и отвечает на них. |
| usePermissions.addFiles | Add files | Pievienot failus | Добавление файлов |
| usePermissions.addsFilesToJobsOnTheirStage | Adds files to the jobs they are on a stage of. Does not edit or delete anything. | Pievieno failus darbiem, kuru posmā ir iesaistīts. Neko nelabo un nedzēš. | Добавляет файлы к работам, в этапах которых участвует. Ничего не редактирует и не удаляет. |
| usePermissions.seesStockAndCounts | Sees stock, its history and inventory counts. | Redz krājumus, to vēsturi un inventarizācijas. | Видит склад, его историю и инвентаризации. |
| usePermissions.viewStock | View stock | Skatīt krājumus | Просмотр склада |
| usePermissions.viewJobs | View jobs | Skatīt darbus | Просмотр работ |
| usePermissions.seesAllJobsOnTheBoard | Sees all jobs on the board and in the table | Redz visus darbus tāfelē un tabulā | Видит все работы на доске и в таблице |
| usePermissions.editJobs | Edit jobs | Labot darbus | Редактирование работ |
| usePermissions.canCreateAndEditJobs | Can create and edit jobs | Var izveidot un labot darbus | Может создавать и редактировать работы |
| usePermissions.deleteJobs | Delete jobs | Dzēst darbus | Удаление работ |
| usePermissions.canDeleteAndRestoreJobs | Can delete jobs and restore deleted ones. Owners and admins always can. | Var dzēst darbus un atjaunot dzēstos. Īpašnieki un administratori to var vienmēr. | Может удалять работы и восстанавливать удалённые. Владельцы и администраторы могут это всегда. |
| usePermissions.viewPatients | View patients | Skatīt pacientus | Просмотр пациентов |
| usePermissions.seesThePatientListAndProfiles | Sees the patient list and profiles | Redz pacientu sarakstu un profilus | Видит список пациентов и их профили |
| usePermissions.editPatients | Edit patients | Labot pacientus | Редактирование пациентов |
| usePermissions.canEditPatientHealthData | Can add and edit patients; the health notes also need Health notes | Var pievienot un labot pacientus; veselības piezīmēm vajag arī tiesības „Veselības piezīmes” |  |
| usePermissions.viewVisits | View visits | Skatīt vizītes | Просмотр визитов |
| usePermissions.seesAllVisitsInTheCalendar | Sees all visits in the calendar | Redz visas vizītes kalendārā | Видит все визиты в календаре |
| usePermissions.manageVisits | Manage visits | Pārvaldīt vizītes | Управление визитами |
| usePermissions.canBookAndEditVisits | Can book and edit visits | Var pierakstīt un labot vizītes | Может записывать на визиты и редактировать их |
| usePermissions.viewStatistics | View statistics | Skatīt statistiku | Просмотр статистики |
| usePermissions.seesTheStatisticsAndReportsPage | Sees the statistics and reports page | Redz statistikas un pārskatu lapu | Видит страницу статистики и отчётов |
| usePermissions.viewPayments | View payments | Skatīt maksājumus | Просмотр платежей |
| usePermissions.seesInvoicesAndPaymentDetails | Sees invoices and payment details | Redz rēķinus un maksājumu informāciju | Видит счета и данные платежей |
| usePermissions.managePayments | Manage payments | Pārvaldīt maksājumus | Управление платежами |
| usePermissions.canMarkAsPaidAndCreate | Can mark as paid and create invoices | Var atzīmēt kā apmaksātu un izveidot rēķinus | Может отмечать оплату и создавать счета |
| usePermissions.viewSettings | View settings | Skatīt iestatījumus | Просмотр настроек |
| usePermissions.seesTheClinicSettingsCannotChange | Sees the clinic settings (cannot change them) | Redz klīnikas iestatījumus (nevar tos mainīt) | Видит настройки клиники (не может их менять) |
| usePermissions.editStages | Edit stages | Labot posmus | Редактирование этапов |
| usePermissions.canAddRemoveAndRenameJob | Can add, remove and rename job stages | Var pievienot, noņemt un pārdēvēt darba posmus | Может добавлять, удалять и переименовывать этапы работ |
| usePermissions.managePayroll | Manage payroll | Pārvaldīt algas | Управление зарплатой |
| usePermissions.seesEveryoneSPayRatesAnd | Sees everyone’s pay rates and hours, can confirm and cancel payouts | Redz visu darbinieku likmes un stundas, var apstiprināt un atcelt izmaksas | Видит ставки и часы всех, может подтверждать и отменять выплаты |
| usePermissions.viewTreatmentPlans | View treatment plans | Skatīt ārstēšanas plānus |  |
| usePermissions.viewTreatmentPlansHelp | Sees patients' treatment plans and the patient price list | Redz pacientu ārstēšanas plānus un pacientu cenrādi |  |
| usePermissions.editTreatmentPlans | Make treatment plans | Sastādīt ārstēšanas plānus |  |
| usePermissions.editTreatmentPlansHelp | Makes and changes treatment plans, gives them to the patient | Sastāda un maina ārstēšanas plānus, izsniedz tos pacientam |  |
| usePermissions.healthNotes | Health notes | Veselības piezīmes |  |
| usePermissions.healthNotesHelp | Sees the patients' health notes (allergies, treatment notes, preferences, bite); edits them with Edit patients | Redz pacientu veselības piezīmes (alerģijas, ārstēšanas piezīmes, vēlmes, sakodiens); labo tās ar tiesībām „Labot pacientus” |  |

### 4.83. Phone app (`mobile.*`, 41)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| mobile.pushFallbackTitle | New notification | Jauns paziņojums |  |
| mobile.pushDenied | Notifications are blocked for Wivo in this phone's settings. Allow them there to switch them on. | Šī tālruņa iestatījumos Wivo paziņojumi ir bloķēti. Atļaujiet tos tur, lai tos ieslēgtu. |  |
| mobile.pushNotConfigured | Phone notifications are not switched on for Wivo yet. You still get e-mails. | Tālruņa paziņojumi Wivo vēl nav ieslēgti. E-pastus jūs joprojām saņemat. |  |
| mobile.pushUnsupported | This browser cannot show notifications. You still get e-mails. | Šī pārlūkprogramma nevar rādīt paziņojumus. E-pastus jūs joprojām saņemat. |  |
| mobile.pushNeedsHomeScreen | On iPhone, notifications work once Wivo is on the Home Screen: tap Share, then "Add to Home Screen", and open Wivo from there. | iPhone tālrunī paziņojumi darbojas, kad Wivo ir sākuma ekrānā: pieskarieties „Kopīgot“, tad „Pievienot sākuma ekrānam“ un atveriet Wivo no turienes. |  |
| mobile.pushOnThisPhone | Notify me on this phone | Paziņot man šajā tālrunī |  |
| mobile.pushIntro | A notification only says that something is new. What it is, you see after opening Wivo. E-mails keep coming either way. | Paziņojums tikai pasaka, ka ir kaut kas jauns. Kas tieši, redzēsiet pēc Wivo atvēršanas. E-pasti pienāk jebkurā gadījumā. |  |
| mobile.pushTitle | Notifications on this phone | Paziņojumi šajā tālrunī |  |
| mobile.pushOffNotice | Notifications are off on this phone. | Paziņojumi šajā tālrunī ir izslēgti. |  |
| mobile.pushTurnOn | Turn on | Ieslēgt |  |
| mobile.pushNotNow | Not now | Ne tagad |  |
| mobile.sessionNote | On a phone you are signed out automatically 12 hours after signing in. | Tālrunī jūs tiekat automātiski izrakstīts 12 stundas pēc pieteikšanās. |  |
| mobile.signOut | Sign out on this phone | Iziet šajā tālrunī |  |
| mobile.newJob | New job | Jauns darbs |  |
| mobile.patientName | Patient | Pacients |  |
| mobile.workType | Work | Darbs |  |
| mobile.chooseWork | Choose the work | Izvēlieties darbu |  |
| mobile.teethHint | Teeth (FDI numbers, e.g. 11, 12) | Zobi (FDI numuri, piem., 11, 12) |  |
| mobile.material | Material | Materiāls |  |
| mobile.chooseMaterial | Choose the material | Izvēlieties materiālu |  |
| mobile.fixFirst | Fix this first: | Vispirms izlabojiet: |  |
| mobile.photoOntoJob | Photo onto this job | Foto šim darbam |  |
| mobile.deleteJob | Delete job | Dzēst darbu |  |
| mobile.rush | Rush | Steidzams |  |
| mobile.jobNotFound | This job is not available to you, or it was deleted. | Šis darbs jums nav pieejams vai ir dzēsts. |  |
| mobile.noJobs | No jobs here. | Šeit nav darbu. |  |
| mobile.nothingFound | No job matches that code. | Neviens darbs neatbilst šim kodam. |  |
| mobile.noJobFound | No job found: {q} | Darbs nav atrasts: {q} |  |
| mobile.searchByCode | Search by job code | Meklēt pēc darba koda |  |
| mobile.sharedWithUs | Shared | Kopīgotie |  |
| mobile.active | Active | Aktīvie |  |
| mobile.mine | Mine | Mani |  |
| mobile.settings | Settings | Iestatījumi |  |
| mobile.takePhoto | Take photo | Uzņemt foto |  |
| mobile.cameraFallback | Wivo cannot open the camera here. Allow camera access in the browser settings, or use the phone's camera button below. | Wivo šeit nevar atvērt kameru. Atļaujiet piekļuvi kamerai pārlūkprogrammas iestatījumos vai izmantojiet tālruņa kameras pogu zemāk. |  |
| mobile.done | Done | Gatavs |  |
| mobile.cameraHint | Photos go straight to the job, not to your gallery. | Fotoattēli nonāk uzreiz darbā, nevis jūsu galerijā. |  |
| mobile.photosAdded | `({ n }: Params) => `${n} ${n === 1 ? 'photo' : 'photos'} added to the job`` | `({ n }: Params) => `${count(Number(n), 'fotoattēls', 'fotoattēli')} ${one(Number(n)) ? 'pievienots' : 'pievienoti'} darbam`` | `({ n }: Params) => `${n} ${ruPlural(n, 'фотография добавлена', 'фотографии добавлены', 'фотографий добавлено')} к работе`` |
| mobile.camera | Camera | Kamera |  |
| mobile.setUpOnDesktop | Finish setting up your clinic in the Wivo desktop app, then sign in here again. | Pabeidziet klīnikas iestatīšanu Wivo datora lietotnē, tad piesakieties šeit vēlreiz. |  |
| mobile.caseSheet | The item, the brush or the selected teeth | Pozīcija, ota vai izvēlētie zobi |  |

### 4.84. Picture picker (`picturePicker.*`, 23)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| picturePicker.title | Picture for {name} | Attēls: {name} |  |
| picturePicker.subtitle | Shown wherever this work type is: the new job form, prices and the catalogue. | Redzams visur, kur ir šis darba veids: jauna darba veidlapā, cenās un katalogā. |  |
| picturePicker.change | Change picture | Mainīt attēlu |  |
| picturePicker.automatic | Automatic | Automātiski |  |
| picturePicker.automaticSub | Chosen from the work type's name | Izvēlēts pēc darba veida nosaukuma |  |
| picturePicker.pictures | Pictures | Attēli |  |
| picturePicker.icons | Line icons | Līniju ikonas |  |
| picturePicker.iconImplantCrown | Implant crown | Kronītis uz implanta |  |
| picturePicker.iconImplantBridge | Implant bridge | Tilts uz implantiem |  |
| picturePicker.iconCrown | Crown | Kronītis |  |
| picturePicker.iconBridge | Bridge | Tilts |  |
| picturePicker.iconVeneer | Veneer | Venīrs |  |
| picturePicker.iconLaminate | Laminate | Lamināte |  |
| picturePicker.iconInlay | Inlay | Inlejs |  |
| picturePicker.iconOnlay | Onlay | Onlejs |  |
| picturePicker.iconFilling | Filling | Plomba |  |
| picturePicker.iconDenture | Denture | Protēze |  |
| picturePicker.iconAllOnX | All-on-X | All-on-X |  |
| picturePicker.iconNightGuard | Night guard | Nakts kape |  |
| picturePicker.iconRetainer | Retainer | Retainers |  |
| picturePicker.iconIbt | IBT | IBT |  |
| picturePicker.iconSurgicalGuide | Surgical guide | Ķirurģiskais šablons |  |
| picturePicker.iconTooth | Tooth | Zobs |  |

### 4.85. Please update (`pleaseUpdate.*`, 10)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| pleaseUpdate.title | Please update Wivo | Lūdzu, atjauniniet Wivo |  |
| pleaseUpdate.body | This is Wivo {running}. The oldest version that may still save is {minimum}. | Šī ir Wivo {running}. Vecākā versija, kas vēl drīkst saglabāt, ir {minimum}. |  |
| pleaseUpdate.readOnly | You can still look at everything, but nothing can be changed or saved until Wivo is updated. | Jūs joprojām varat visu apskatīt, bet neko nevar mainīt vai saglabāt, kamēr Wivo nav atjaunināts. |  |
| pleaseUpdate.updateNow | Update now | Atjaunināt tagad |  |
| pleaseUpdate.restart | Restart and update | Restartēt un atjaunināt |  |
| pleaseUpdate.viewOnly | View only | Tikai skatīšanās |  |
| pleaseUpdate.bar | View only: update Wivo to make changes. | Tikai skatīšanās: atjauniniet Wivo, lai veiktu izmaiņas. |  |
| pleaseUpdate.downloading | Downloading the update… {percent}% | Lejupielādē atjauninājumu… {percent}% |  |
| pleaseUpdate.ready | Wivo {version} is downloaded. | Wivo {version} ir lejupielādēts. |  |
| pleaseUpdate.failed | The update could not be fetched. Check the internet connection and try again. | Atjauninājumu neizdevās iegūt. Pārbaudiet interneta savienojumu un mēģiniet vēlreiz. |  |

### 4.86. Pricing (`pricing.*`, 7)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| pricing.unspecifiedJob | Unspecified job | Nenorādīts darbs | Неуказанная работа |
| pricing.noTeethSelectedAndTheWork | {label}: no teeth selected and the work type has no price | {label}: nav izvēlēts neviens zobs, un darba veidam nav cenas | {label}: зубы не выбраны, а у типа работы нет цены |
| pricing.thePriceCannotBeWorkedOut | {label}: the price cannot be worked out | {label}: cenu nevar aprēķināt | {label}: цену невозможно рассчитать |
| pricing.rush | Rush ×{kiirtooKordaja} | Steidzams ×{kiirtooKordaja} | Срочно ×{kiirtooKordaja} |
| pricing.model | Model | Modelis | Модель |
| pricing.design | Design | Dizains | Дизайн |
| pricing.extraService | Extra service | Papildu pakalpojums | Доп. услуга |

### 4.87. Privacy (`privacy.*`, 1)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| privacy.removePatientIdentity | Partners read this text. Remove the patient's name or personal code, then save again. | Partneri lasa šo tekstu. Izņemiet pacienta vārdu vai personas kodu, tad saglabājiet vēlreiz. | Этот текст читают партнёры. Удалите имя или личный код пациента и сохраните снова. |

### 4.88. Profile problem (`profileProblem.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| profileProblem.noProfile | This account has no profile in this clinic's database. Contact support. | Šim kontam nav profila šīs klīnikas datubāzē. Sazinieties ar atbalsta dienestu. | У этой учётной записи нет профиля в базе данных этой клиники. Обратитесь в поддержку. |
| profileProblem.offline | Wivo could not reach the database. Check the connection; it will load by itself once it is back. | Wivo nevarēja sasniegt datubāzi. Pārbaudiet savienojumu; kad tas atjaunosies, viss ielādēsies pats. | Wivo не удалось связаться с базой данных. Проверьте соединение; всё загрузится само, когда связь восстановится. |
| profileProblem.title | Your profile could not be read | Jūsu profilu neizdevās nolasīt | Не удалось прочитать ваш профиль |
| profileProblem.databaseBehind | This clinic's database is older than this Wivo and does not have everything it asks for. Contact support. | Šīs klīnikas datubāze ir vecāka par šo Wivo versiju, un tajā nav visa, kas tai vajadzīgs. Sazinieties ar atbalsta dienestu. | База данных этой клиники старше этой версии Wivo, и в ней есть не всё, что нужно. Обратитесь в поддержку. |
| profileProblem.unknown | Something went wrong while loading your profile. Contact support if it does not clear. | Ielādējot jūsu profilu, kaut kas nogāja greizi. Ja tas neizzūd, sazinieties ar atbalsta dienestu. | При загрузке вашего профиля что-то пошло не так. Обратитесь в поддержку, если это не пройдёт. |

### 4.89. Ready-date estimate (`readyEstimate.*`, 12)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| readyEstimate.line | Estimated ready: {date} | Paredzamā gatavība: {date} |  |
| readyEstimate.latest | at the latest {date} | vēlākais {date} |  |
| readyEstimate.late | `({ n }: Params) => `${n} ${n === 1 ? 'day' : 'days'} after the due date`` | `({ n }: Params) => `${count(Number(n), 'dienu', 'dienas')} pēc termiņa`` |  |
| readyEstimate.lateShort | `({ n }: Params) => `Ready ~${n} ${n === 1 ? 'day' : 'days'} late`` | `({ n }: Params) => `Gatavs ~${count(Number(n), 'dienu', 'dienas')} vēlāk`` |  |
| readyEstimate.notEnough | Estimated ready: not enough history yet | Paredzamā gatavība: vēl nepietiek vēstures |  |
| readyEstimate.fromWork | {n} timed from Start | {n} pēc laika no „Sākt” |  |
| readyEstimate.fromLead | {n} from lead time (no Start) | {n} pēc kopējā laika (bez „Sākt”) |  |
| readyEstimate.fromUsual | {n} from "Usually takes" | {n} pēc „Parasti aizņem” |  |
| readyEstimate.basis | Steps: {list} | Posmi: {list} |  |
| readyEstimate.calendarHours | Working hours are not set: calendar hours | Darba laiks nav iestatīts: kalendāra stundas |  |
| readyEstimate.fromDue | {n} from step due dates | {n} pēc posmu termiņiem |  |
| readyEstimate.overdue | `({ n }: Params) => `${n} ${n === 1 ? 'step is' : 'steps are'} past the due date`` | `({ n }: Params) => `${count(Number(n), 'posmam', 'posmiem')} ir pārsniegts termiņš`` |  |

### 4.90. Reports → Step times (`stepTimes.*`, 54)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stepTimes.tab | Step times | Posmu laiki |  |
| stepTimes.title | How long the steps take | Cik ilgi aizņem posmi |  |
| stepTimes.loading | Loading step times… | Ielādē posmu laikus… |  |
| stepTimes.noPermission | Step times are shown to people with the permission View statistics, and to owners and admins. | Posmu laikus redz cilvēki ar atļauju „Skatīt statistiku”, kā arī īpašnieki un administratori. |  |
| stepTimes.minutes | {n} min | {n} min |  |
| stepTimes.hours | {n} h | {n} h |  |
| stepTimes.formerMember | Former member | Bijušais darbinieks |  |
| stepTimes.noKind | No work type | Bez darba veida |  |
| stepTimes.groupBy | Group by | Grupēt |  |
| stepTimes.byStep | By step | Pēc posma |  |
| stepTimes.byKind | By kind of work | Pēc darba veida |  |
| stepTimes.byPerson | By person | Pēc cilvēka |  |
| stepTimes.personNote | Times per person are shown to owners and admins only. | Laikus pa cilvēkiem redz tikai īpašnieki un administratori. |  |
| stepTimes.basis | `({ n, started }: Params) => `${n} ${n === 1 ? 'step' : 'steps'} done in the period, ${started} with a Start`` | `({ n, started }: Params) => `${count(Number(n), 'posms pabeigts', 'posmi pabeigti')} periodā, ${started} ar „Sākt”`` |  |
| stepTimes.exportCsv | Export CSV | Eksportēt CSV |  |
| stepTimes.none | No step was marked done in this period. | Šajā periodā neviens posms nav atzīmēts kā pabeigts. |  |
| stepTimes.step | Step | Posms |  |
| stepTimes.kind | Kind of work | Darba veids |  |
| stepTimes.person | Person | Cilvēks |  |
| stepTimes.done | Done | Pabeigts |  |
| stepTimes.work | Work time | Darba laiks |  |
| stepTimes.wait | Wait | Gaidīšana |  |
| stepTimes.lead | Lead time | Kopējais laiks |  |
| stepTimes.trend | This month | Šis mēnesis |  |
| stepTimes.withStart | {n} with Start | {n} ar „Sākt” |  |
| stepTimes.tooFew | Too few to say (fewer than {min}) | Par maz, lai spriestu (mazāk nekā {min}) |  |
| stepTimes.tooFewShort | `({ n }: Params) => `Too few (${n})`` | `({ n }: Params) => `Par maz (${n})`` |  |
| stepTimes.p80 | 80 %: {h} | 80 %: {h} |  |
| stepTimes.legend | Median, and the time 80 % of the steps stayed within. Work time: from Start to done. Wait: from becoming current to Start. Lead time: from becoming current to done. Steps that took much longer than usual are left out of these and listed below. | Mediāna un laiks, kurā iekļāvās 80 % posmu. Darba laiks: no „Sākt” līdz pabeigšanai. Gaidīšana: no brīža, kad posms kļūst aktuāls, līdz „Sākt”. Kopējais laiks: no brīža, kad posms kļūst aktuāls, līdz pabeigšanai. Posmi, kas aizņēma daudz vairāk laika nekā parasti, šeit netiek ieskaitīti un ir uzskaitīti zemāk. |  |
| stepTimes.outliers | `({ n }: Params) => `${n} ${n === 1 ? 'step' : 'steps'} took much longer than usual`` | `({ n }: Params) => `${count(Number(n), 'posms', 'posmi')} aizņēma daudz vairāk laika nekā parasti`` |  |
| stepTimes.leadShort | took {h} | aizņēma {h} |  |
| stepTimes.trendTooFew | Too few to compare | Par maz, lai salīdzinātu |  |
| stepTimes.trendFaster | Faster than the 3 months before | Ātrāk nekā iepriekšējos 3 mēnešos |  |
| stepTimes.trendSlower | Slower than the 3 months before | Lēnāk nekā iepriekšējos 3 mēnešos |  |
| stepTimes.trendSame | As the 3 months before | Tāpat kā iepriekšējos 3 mēnešos |  |
| stepTimes.trendNumbers | {now} against {before} | {now}, iepriekš {before} |  |
| stepTimes.calendarHours | The lab's working hours are not set, so these are calendar hours: a step started on Friday and done on Monday counts the weekend too. Set them in Settings → Calendar & mode. | Laboratorijas darba laiks nav iestatīts, tāpēc šīs ir kalendāra stundas: posms, kas sākts piektdien un pabeigts pirmdien, ieskaita arī nedēļas nogali. Iestatiet to sadaļā Iestatījumi → Kalendārs un režīms. |  |
| stepTimes.waitingNow | Waiting longest now | Visilgāk gaida tagad |  |
| stepTimes.nothingWaiting | No step is waiting. | Neviens posms negaida. |  |
| stepTimes.jobCode | Job | Darbs |  |
| stepTimes.people | Who | Kas |  |
| stepTimes.waiting | Waiting | Gaida |  |
| stepTimes.nobodyYet | Nobody yet | Vēl neviens |  |
| stepTimes.startedMark | started | sākts |  |
| stepTimes.items | Items | Pozīcijas |  |
| stepTimes.teeth | Teeth | Zobi |  |
| stepTimes.csvDone | Done at | Pabeigts |  |
| stepTimes.csvWork | Work time (h) | Darba laiks (h) |  |
| stepTimes.csvWait | Wait (h) | Gaidīšana (h) |  |
| stepTimes.csvLead | Lead time (h) | Kopējais laiks (h) |  |
| stepTimes.csvStarted | Started | Sākts |  |
| stepTimes.csvOutlier | Much longer than usual | Daudz ilgāk nekā parasti |  |
| stepTimes.yes | yes | jā |  |
| stepTimes.no | no | nē |  |

### 4.91. Repricing (`repricing.*`, 6)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| repricing.amountPaid | Amount paid | Izmaksātā summa | Выплаченная сумма |
| repricing.correctRate | Correct rate | Pareizā likme | Правильная ставка |
| repricing.difference | Difference | Starpība | Разница |
| repricing.month | Month | Mēnesis | Месяц |
| repricing.ratePaid | Rate paid | Izmaksātā likme | Выплаченная ставка |
| repricing.shouldBe | Should be | Jābūt | Должно быть |

### 4.92. Security and sessions (`security.*`, 49)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| security.title | Security | Drošība | Безопасность |
| security.authenticatorsTitle | Authenticators | Autentifikatori | Аутентификаторы |
| security.authenticatorsIntro | The apps that give your six-digit sign-in code. With a second one as a backup, a lost phone does not lock you out. | Lietotnes, kas dod jūsu sešciparu pieteikšanās kodu. Ja ir otrs kā rezerve, pazaudēts tālrunis jūs neatslēgs no konta. | Приложения, которые выдают ваш шестизначный код для входа. Если есть второй как резервный, потеря телефона не лишит вас доступа. |
| security.needMfa | Sign in with your second factor to change these: sign out and sign in again. | Lai tos mainītu, piesakieties ar otro faktoru: izejiet un piesakieties vēlreiz. | Чтобы изменить это, войдите со вторым фактором: выйдите и войдите снова. |
| security.unnamed | Authenticator | Autentifikators | Аутентификатор |
| security.added | Added {date} | Pievienots {date} | Добавлен {date} |
| security.remove | Remove | Noņemt | Удалить |
| security.noAuthenticators | No authenticator yet. | Autentifikatora vēl nav. | Аутентификаторов пока нет. |
| security.backupRecommended | Recommended: add a second authenticator as a backup, e.g. a password manager or a second phone. | Vēlams: pievienojiet otru autentifikatoru kā rezervi, piem., paroļu pārvaldnieku vai otru tālruni. | Рекомендуется: добавьте второй аутентификатор как резервный, например менеджер паролей или второй телефон. |
| security.addAnother | Add another authenticator | Pievienot vēl vienu autentifikatoru | Добавить ещё один аутентификатор |
| security.mfaOff | Two-factor sign-in is switched off for this Wivo. | Divu faktoru pieteikšanās šim Wivo ir izslēgta. | Двухфакторный вход отключён для этого Wivo. |
| security.nameLabel | Name | Nosaukums | Название |
| security.nameHelp | So you can tell them apart, e.g. "Work phone" or "Password manager". | Lai tos varētu atšķirt, piem., „Darba tālrunis“ vai „Paroļu pārvaldnieks“. | Чтобы их различать, например «Рабочий телефон» или «Менеджер паролей». |
| security.nameTaken | You already have one with this name. | Jums jau ir autentifikators ar šo nosaukumu. | У вас уже есть аутентификатор с таким названием. |
| security.continue | Continue | Turpināt | Продолжить |
| security.cancel | Cancel | Atcelt | Отмена |
| security.proveIt | To remove it, confirm it is you: a current code from this authenticator, or your password. | Lai to noņemtu, apstipriniet, ka tas esat jūs: pašreizējais kods no šī autentifikatora vai jūsu parole. | Чтобы удалить его, подтвердите, что это вы: текущий код из этого аутентификатора или ваш пароль. |
| security.withCode | Code from it | Kods no tā | Код из него |
| security.withPassword | My password | Mana parole | Мой пароль |
| security.codeFrom | Current code from "{name}" | Pašreizējais kods no „{name}“ | Текущий код из «{name}» |
| security.password | Password | Parole | Пароль |
| security.removeThis | Remove this authenticator | Noņemt šo autentifikatoru | Удалить этот аутентификатор |
| security.removeAndSignOut | Remove and sign out everywhere | Noņemt un iziet visur | Удалить и выйти на всех устройствах |
| security.lastWarning | This is your only authenticator. Removing it signs you out on every phone and computer. At your next sign-in Wivo asks you to set up a new one before anything opens. | Šis ir jūsu vienīgais autentifikators. Noņemot to, jūs tiksiet izrakstīts visos tālruņos un datoros. Nākamajā pieteikšanās reizē Wivo lūgs iestatīt jaunu, pirms kaut kas atveras. | Это ваш единственный аутентификатор. Его удаление выполнит выход на всех телефонах и компьютерах. При следующем входе Wivo попросит настроить новый, прежде чем что-либо откроется. |
| security.lastConfirm | Remove your only authenticator and sign out everywhere? | Noņemt jūsu vienīgo autentifikatoru un iziet visur? | Удалить ваш единственный аутентификатор и выйти на всех устройствах? |
| security.phonesTitle | Phones with notifications | Tālruņi ar paziņojumiem | Телефоны с уведомлениями |
| security.phonesIntro | These phones (and browsers) get your Wivo notifications. Removing one stops its notifications; to sign it out too, use "Sign out on all other devices" below. | Šie tālruņi (un pārlūkprogrammas) saņem jūsu Wivo paziņojumus. Noņemot kādu, tā paziņojumi apstājas; lai to arī izrakstītu, izmantojiet zemāk „Iziet visās citās ierīcēs“. | Эти телефоны (и браузеры) получают ваши уведомления Wivo. Удаление телефона останавливает его уведомления; чтобы выйти и на нём, используйте «Выйти на всех других устройствах» ниже. |
| security.noPhones | No phone gets your notifications. | Neviens tālrunis nesaņem jūsu paziņojumus. | Ни один телефон не получает ваши уведомления. |
| security.thisPhone | This one | Šis | Этот |
| security.lastPush | Last notification delivered {date} | Pēdējais paziņojums piegādāts {date} | Последнее уведомление доставлено {date} |
| security.noPushYet | No notification delivered yet | Neviens paziņojums vēl nav piegādāts | Уведомления ещё не доставлялись |
| security.removePhone | Remove this phone | Noņemt šo tālruni | Удалить этот телефон |
| security.removePhoneConfirm | Stop notifications to this phone? | Pārtraukt paziņojumus uz šo tālruni? | Остановить уведомления на этот телефон? |
| security.deviceWithBrowser | {device} · {browser} | {device} · {browser} | {device} · {browser} |
| security.device.iphone | iPhone | iPhone | iPhone |
| security.device.ipad | iPad | iPad | iPad |
| security.device.android | Android phone | Android tālrunis | Телефон Android |
| security.device.mac | Mac | Mac | Mac |
| security.device.windows | Windows computer | Windows dators | Компьютер Windows |
| security.device.linux | Linux computer | Linux dators | Компьютер Linux |
| security.device.other | Unknown device | Nezināma ierīce | Неизвестное устройство |
| security.wrongPassword | Wrong password. | Nepareiza parole. | Неверный пароль. |
| security.tooManyAttempts | Too many wrong passwords. Try again in 15 minutes, or use a code instead. | Pārāk daudz nepareizu paroļu. Mēģiniet vēlreiz pēc 15 minūtēm vai izmantojiet kodu. | Слишком много неверных паролей. Попробуйте снова через 15 минут или используйте код. |
| security.proofRequired | Enter a current code from this authenticator, or your password. | Ierakstiet pašreizējo kodu no šī autentifikatora vai savu paroli. | Введите текущий код из этого аутентификатора или ваш пароль. |
| security.signInAgain | Your session has expired. Sign in again. | Jūsu sesija ir beigusies. Piesakieties vēlreiz. |  |
| security.nothingToReset | They have no authenticator: Wivo asks them to add one at their next sign-in. | Viņam nav autentifikatora: Wivo lūgs to pievienot nākamajā pieteikšanās reizē. | У этого человека нет аутентификатора: Wivo попросит добавить его при следующем входе. |
| security.notRecorded | Done, but it could not be written to the audit log. Tell Wivo support. | Izdarīts, bet to neizdevās ierakstīt audita žurnālā. Paziņojiet Wivo atbalstam. | Готово, но записать это в журнал аудита не удалось. Сообщите в поддержку Wivo. |
| security.notAllowed | Not allowed. | Nav atļauts. | Не разрешено. |
| security.failed | It did not work. Try again. | Neizdevās. Mēģiniet vēlreiz. | Не получилось. Попробуйте снова. |

### 4.93. Send invoice by e-mail (`sendInvoice.*`, 45)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| sendInvoice.button | Send by e-mail | Sūtīt pa e-pastu |  |
| sendInvoice.title | Send invoice {number} by e-mail | Sūtīt rēķinu {number} pa e-pastu |  |
| sendInvoice.numberOnSend | Draft: it gets this number when it is sent. | Melnraksts: šo numuru tas saņems, kad tiks nosūtīts. |  |
| sendInvoice.numberChanged | Number {from} was taken meanwhile. This invoice is {to}; the subject and the message now say {to}. Check them and send again. | Numurs {from} pa to laiku tika aizņemts. Šis rēķins ir {to}; tēmā un ziņā tagad ir {to}. Pārbaudiet tos un nosūtiet vēlreiz. |  |
| sendInvoice.errNumberChanged | The invoice got another number. Nothing was sent. | Rēķins saņēma citu numuru. Nekas netika nosūtīts. |  |
| sendInvoice.to | To | Kam |  |
| sendInvoice.toPlaceholder | accounts@example.com, boss@example.com | gramatvediba@example.com, vaditajs@example.com |  |
| sendInvoice.toHint | One or more addresses, separated by commas. | Viena vai vairākas adreses, atdalītas ar komatiem. |  |
| sendInvoice.notAnAddress | Not an e-mail address: {address} | Nav e-pasta adrese: {address} |  |
| sendInvoice.subject | Subject | Tēma |  |
| sendInvoice.message | Message | Ziņa |  |
| sendInvoice.pdfAttached | The invoice is attached as a PDF. | Rēķins ir pievienots kā PDF. |  |
| sendInvoice.copyToMe | Send me a copy ({email}) | Sūtīt kopiju man ({email}) |  |
| sendInvoice.copyToMeNoEmail | Send me a copy (your account has no e-mail address) | Sūtīt kopiju man (jūsu kontam nav e-pasta adreses) |  |
| sendInvoice.replyTo | Sent from the clinic's mailbox; replies come to you. | Sūtīts no klīnikas pastkastītes; atbildes nonāks pie jums. |  |
| sendInvoice.sending | Sending… | Sūta… |  |
| sendInvoice.send | Send | Nosūtīt |  |
| sendInvoice.history | Sent by e-mail | Nosūtīts pa e-pastu |  |
| sendInvoice.sent | sent | nosūtīts |  |
| sendInvoice.notSent | not sent | nav nosūtīts |  |
| sendInvoice.historyTo | To: {to} | Kam: {to} |  |
| sendInvoice.redirected | went to the test address {to} | nosūtīts uz testa adresi {to} |  |
| sendInvoice.lastError | Last e-mail failed: {error} | Pēdējā e-pasta sūtīšana neizdevās: {error} |  |
| sendInvoice.errNoSender | The clinic's sending address is not set up (Settings → Email). | Klīnikas sūtītāja adrese nav iestatīta (Iestatījumi → E-pasts). |  |
| sendInvoice.errCancelled | A cancelled invoice is not sent. | Atcelts rēķins netiek sūtīts. |  |
| sendInvoice.errDailyLimit | Today's sending limit is reached (Settings → Email). Try again tomorrow. | Šodienas sūtīšanas limits ir sasniegts (Iestatījumi → E-pasts). Mēģiniet rīt. |  |
| sendInvoice.errNoRecipients | Add at least one address. | Pievienojiet vismaz vienu adresi. |  |
| sendInvoice.errBadAddress | One of the addresses is not an e-mail address. | Viena no adresēm nav e-pasta adrese. |  |
| sendInvoice.errTooMany | At most {n} addresses. | Adrešu skaits nedrīkst pārsniegt {n}. |  |
| sendInvoice.errNoSubject | Write a subject. | Ierakstiet tēmu. |  |
| sendInvoice.errSmtp | E-mail sending is not set up for this clinic yet. Contact Wivo support. | E-pasta sūtīšana šai klīnikai vēl nav iestatīta. Sazinieties ar Wivo atbalstu. |  |
| sendInvoice.errNotAllowed | Sending invoices needs the Edit payments permission. | Rēķinu sūtīšanai vajadzīga maksājumu labošanas atļauja. |  |
| sendInvoice.errSignedOut | You were signed out. Sign in and try again. | Jūs tikāt izrakstīts. Piesakieties un mēģiniet vēlreiz. |  |
| sendInvoice.errFailed | The invoice could not be sent. It was not marked sent; try again. | Rēķinu neizdevās nosūtīt. Tas netika atzīmēts kā nosūtīts; mēģiniet vēlreiz. |  |
| sendInvoice.errSmtpConnect | Wivo could not connect to the clinic's mail server. Check the server and port in Settings → Email, or ask your e-mail provider. | Wivo nevarēja izveidot savienojumu ar klīnikas pasta serveri. Pārbaudiet serveri un portu sadaļā Iestatījumi → E-pasts vai jautājiet savam e-pasta pakalpojumu sniedzējam. |  |
| sendInvoice.errSmtpAuth | The mail server refused the login: the mailbox's user name or password is wrong or has changed. Wivo support sets these. | Pasta serveris noraidīja pieteikšanos: pastkastītes lietotājvārds vai parole ir nepareiza vai ir mainīta. Tos iestata Wivo atbalsts. |  |
| sendInvoice.errSenderRejected | The mail server does not allow sending from this sender address. Use the mailbox's own address in Settings → Email. | Pasta serveris neļauj sūtīt no šīs sūtītāja adreses. Sadaļā Iestatījumi → E-pasts izmantojiet pašas pastkastītes adresi. |  |
| sendInvoice.errRecipientRejected | The recipient's mail server refused an address (it may not exist). Check the addresses and try again. | Saņēmēja pasta serveris noraidīja adresi (tā, iespējams, neeksistē). Pārbaudiet adreses un mēģiniet vēlreiz. |  |
| sendInvoice.errSmtpOther | The mail server did not accept the e-mail. | Pasta serveris nepieņēma e-pastu. |  |
| sendInvoice.errNotDeployed | Sending invoices by e-mail is not installed on this clinic's server yet. Contact Wivo support. | Rēķinu sūtīšana pa e-pastu šīs klīnikas serverī vēl nav uzstādīta. Sazinieties ar Wivo atbalstu. |  |
| sendInvoice.errUnreachable | Wivo could not reach the sending service. Check the internet connection and try again; if it keeps happening, contact Wivo support. | Wivo nevarēja sasniegt sūtīšanas pakalpojumu. Pārbaudiet interneta savienojumu un mēģiniet vēlreiz; ja tas atkārtojas, sazinieties ar Wivo atbalstu. |  |
| sendInvoice.errTestAddressInvalid | The test address in Settings → Email is not a valid e-mail address. Fix it, or clear it to send to the real recipients. | Testa adrese sadaļā Iestatījumi → E-pasts nav derīga e-pasta adrese. Izlabojiet to vai notīriet, lai sūtītu īstajiem saņēmējiem. |  |
| sendInvoice.errTestCopyNeedsTestAddress | This is the test copy: e-mail may only go to allowed test addresses. Set a test address in Settings → Email. | Šī ir testa kopija: e-pastu drīkst sūtīt tikai uz atļautām testa adresēm. Norādiet testa adresi sadaļā Iestatījumi → E-pasts. |  |
| sendInvoice.errTestAddressNotAllowed | This is the test copy, and the test address in Settings → Email is not one of the allowed addresses. To fix it, add the address to EMAIL_ALLOW_ONLY in Supabase → Edge Functions → Secrets (addresses separated by commas), or set an allowed address as the test address. | Šī ir testa kopija, un testa adrese sadaļā Iestatījumi → E-pasts nav starp atļautajām adresēm. Lai to labotu, pievienojiet adresi EMAIL_ALLOW_ONLY sadaļā Supabase → Edge Functions → Secrets (adreses atdalītas ar komatiem) vai norādiet atļautu adresi kā testa adresi. |  |
| sendInvoice.details | Details | Sīkāka informācija |  |

### 4.94. Settings (`settings.*`, 337)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| settings.port | Port | Ports | Порт |
| settings.smtpServer | SMTP server | SMTP serveris | SMTP-сервер |
| settings.monday | Monday | Pirmdiena | Понедельник |
| settings.tuesday | Tuesday | Otrdiena | Вторник |
| settings.wednesday | Wednesday | Trešdiena | Среда |
| settings.thursday | Thursday | Ceturtdiena | Четверг |
| settings.friday | Friday | Piektdiena | Пятница |
| settings.saturday | Saturday | Sestdiena | Суббота |
| settings.sunday | Sunday | Svētdiena | Воскресенье |
| settings.noClinic | No clinic. | Nav klīnikas. | Нет клиники. |
| settings.onlineBookingHours | Online booking hours | Tiešsaistes pieraksta laiki | Часы онлайн-записи |
| settings.whenTheWebsiteMayOfferAppointments | When the website may offer appointments. | Kad tīmekļa vietne drīkst piedāvāt vizītes. | Когда сайт может предлагать время для записи. |
| settings.aDayWithNoHoursIs | A day with no hours is closed | Diena bez laikiem ir slēgta | День без часов — закрыт |
| settings.aForgottenSaturdayMustNeverMean | — a forgotten Saturday must never mean someone arriving at a locked door. | — aizmirsta sestdiena nekad nedrīkst nozīmēt, ka kāds ierodas pie slēgtām durvīm. | — забытая суббота никогда не должна означать, что кто-то придёт к закрытой двери. |
| settings.closed | Closed | Slēgts | Закрыто |
| settings.addHours | Add hours | Pievienot laiku | Добавить часы |
| settings.openDay | Open day | Atvērt dienu | Открыть день |
| settings.breakCoversItAll | break covers it all | pārtraukums aizņem visu | перерыв занимает весь день |
| settings.dailyBreaks | Daily breaks | Ikdienas pārtraukumi | Ежедневные перерывы |
| settings.addBreak | Add break | Pievienot pārtraukumu | Добавить перерыв |
| settings.timeStepMin | Time step (min) | Laika solis (min) | Шаг времени (мин) |
| settings.placesAtOnce | Places at once | Vietas vienlaikus | Мест одновременно |
| settings.chairsOrDentists | Chairs or dentists. | Krēsli vai zobārsti. | Кресла или стоматологи. |
| settings.noticeDays | Notice (days) | Iepriekš (dienas) | Заранее (дней) |
| settings.n0TodayTooFrom | 0 = today too · from {horizonDate} | 0 = arī šodien · no {horizonDate} | 0 = и сегодня · с {horizonDate} |
| settings.upToDays | Up to (days) | Līdz (dienas) | Не дальше чем (дней) |
| settings.until | Until {horizonDate} | Līdz {horizonDate} | До {horizonDate} |
| settings.theMaximumIs120 |  · the maximum is 120 |  · maksimums ir 120 |  · максимум 120 |
| settings.workload | Workload | Noslodze | Нагрузка |
| settings.aDayTheWebsiteCanFill | A day the website can fill with four big jobs is a day nobody can get through. | Diena, ko vietne var aizpildīt ar četriem lieliem darbiem, ir diena, ko neviens nespēj izturēt. | День, который сайт может заполнить четырьмя большими работами, — это день, который никто не выдержит. |
| settings.bigJobFromMin | “Big job” from (min) | „Liels darbs” no (min) | «Большая работа» от (мин) |
| settings.unlimited | unlimited | neierobežoti | без ограничений |
| settings.maxBigJobsPerDay | Max big jobs per day | Maks. lielo darbu dienā | Макс. больших работ в день |
| settings.confirmBookingsAutomatically | Confirm bookings automatically | Apstiprināt pierakstus automātiski | Подтверждать записи автоматически |
| settings.onATimePickedOnThe | On: a time picked on the website goes | Ieslēgts: vietnē izvēlētais laiks nonāk | Вкл.: время, выбранное на сайте, попадает |
| settings.straightIntoTheCalendar | straight into the calendar | tieši kalendārā | сразу в календарь |
| settings.withNobodyCheckingItOffThe | , with nobody checking it. Off: the request waits on the “Requests” page until someone presses “Book”. | , un neviens to nepārbauda. Izslēgts: pieprasījums gaida lapā „Pieprasījumi”, līdz kāds nospiež „Pierakstīt”. | , и никто его не проверяет. Выкл.: заявка ждёт на странице «Заявки», пока кто-нибудь не нажмёт «Записать». |
| settings.theVisitFeeIsOnA | The visit fee is on — a strong filter, because a bot doesn’t pay. The appointment reaches the calendar only once payment arrives. | Vizītes maksa ir ieslēgta — spēcīgs filtrs, jo robots nemaksā. Vizīte nonāk kalendārā tikai tad, kad saņemts maksājums. | Плата за визит включена — это сильный фильтр, ведь бот не платит. Запись попадает в календарь только после поступления оплаты. |
| settings.noVisitFeeIsChargedSo | No visit fee is charged, so anyone who fills in the web form goes straight into the calendar. Consider turning the fee on, or keep confirming by hand. | Vizītes maksa netiek iekasēta, tāpēc ikviens, kas aizpilda tīmekļa veidlapu, nonāk tieši kalendārā. Apsveriet maksas ieslēgšanu vai turpiniet apstiprināt manuāli. | Плата за визит не взимается, поэтому каждый, кто заполнит веб-форму, сразу попадает в календарь. Подумайте о том, чтобы включить плату, или продолжайте подтверждать вручную. |
| settings.closedDates | Closed dates | Slēgtās dienas | Закрытые даты |
| settings.saveHours | Save hours | Saglabāt laikus | Сохранить часы |
| settings.saved | Saved | Saglabāts | Сохранено |
| settings.theClinicHasAPublicAddress | The clinic has a public address (slug) | Klīnikai ir publiska adrese (slug) | У клиники есть публичный адрес (slug) |
| settings.settingsClinicPublicAddressWithoutIt | Settings → Clinic → Public address. Without it the function answers with a 404. | Iestatījumi → Klīnika → Publiskā adrese. Bez tās funkcija atbild ar 404. | Настройки → Клиника → Публичный адрес. Без него функция отвечает ошибкой 404. |
| settings.publishedServices | Published services: {publishedCount} | Publicētie pakalpojumi: {publishedCount} | Опубликованные услуги: {publishedCount} |
| settings.markAtLeastOneServiceAs | Mark at least one service as public and fill in its missing fields. | Atzīmējiet vismaz vienu pakalpojumu kā publisku un aizpildiet tā trūkstošos laukus. | Отметьте хотя бы одну услугу как публичную и заполните её недостающие поля. |
| settings.servicesWithADuration | Services with a duration: {withDurationCount} | Pakalpojumi ar ilgumu: {withDurationCount} | Услуги с длительностью: {withDurationCount} |
| settings.aServiceNeedsAVisitLength | A service needs a “Visit length (min)”. Without it the form offers no times — booking a chair for the wrong length would be worse. | Pakalpojumam vajag „Vizītes ilgums (min)”. Bez tā veidlapa nepiedāvā laikus — rezervēt krēslu nepareizam ilgumam būtu sliktāk. | Услуге нужна «Длительность визита (мин)». Без неё форма не предлагает время — занять кресло на неверное время было бы хуже. |
| settings.openDaysPerWeek | Open days per week: {openDaysCount} | Atvērtās dienas nedēļā: {openDaysCount} | Рабочих дней в неделю: {openDaysCount} |
| settings.noOpeningHoursSet | No opening hours set | Darba laiks nav iestatīts | Часы работы не заданы |
| settings.onlineBookingHoursBelowADay | Online booking hours, below. A day with no hours is CLOSED — on purpose, so a forgotten setting never opens the diary. | Tiešsaistes pieraksta laiki — zemāk. Diena bez laikiem ir SLĒGTA — apzināti, lai aizmirsts iestatījums nekad neatvērtu kalendāru. | Часы онлайн-записи — ниже. День без часов ЗАКРЫТ — намеренно, чтобы забытая настройка никогда не открыла расписание. |
| settings.noVisitFeeIsChargedFine | No visit fee is charged — fine for a demo | Vizītes maksa netiek iekasēta — demonstrācijai der | Плата за визит не взимается — для демонстрации это нормально |
| settings.visitFeeOfIsOn | Visit fee of {visiiditasu} € is on | Vizītes maksa {visiiditasu} € ir ieslēgta | Плата за визит {visiiditasu} € включена |
| settings.withoutMontonioKeysTheFeeIs | Without Montonio keys the fee is quietly skipped and the request still arrives. For a demo the fee can stay at 0. | Bez Montonio atslēgām maksa klusi tiek izlaista, un pieprasījums tik un tā pienāk. Demonstrācijai maksa var palikt 0. | Без ключей Montonio плата незаметно пропускается, а заявка всё равно приходит. Для демонстрации плата может оставаться 0. |
| settings.onlineBookingReadiness | Online booking readiness | Tiešsaistes pieraksta gatavība | Готовность онлайн-записи |
| settings.theCalculatorIsOffTheWebsite | The calculator is off — the website shows only the price range “{hinnaAlates}–{hinnaKuni} €”. | Kalkulators ir izslēgts — vietne rāda tikai cenu diapazonu „{hinnaAlates}–{hinnaKuni} €”. | Калькулятор выключен — сайт показывает только диапазон цен «{hinnaAlates}–{hinnaKuni} €». |
| settings.allowPerToothPricing | Allow per-tooth pricing | Atļaut cenu par zobu | Разрешить цену за зуб |
| settings.calculator | Calculator | Kalkulators | Калькулятор |
| settings.turnOff | Turn off | Izslēgt | Выключить |
| settings.pricePerTooth | Price per tooth (€) | Cena par zobu (€) | Цена за зуб (€) |
| settings.upToHowManyTeeth | Up to how many teeth | Līdz cik zobiem | До скольких зубов |
| settings.noLimit | no limit | bez ierobežojuma | без ограничения |
| settings.aboveThisTheWebsiteGivesNo | Above this the website gives no total and asks the patient to get in touch. | Virs šī skaita vietne nerāda kopsummu un lūdz pacientu sazināties. | Выше этого сайт не показывает итог и просит пациента связаться с клиникой. |
| settings.volumePrices | Volume prices | Apjoma cenas | Цены за объём |
| settings.withMoreTeethThePricePer | With more teeth the price per tooth is lower. The highest matching tier wins — order doesn’t matter. | Ar vairāk zobiem cena par zobu ir zemāka. Tiek piemērots augstākais atbilstošais līmenis — secībai nav nozīmes. | Чем больше зубов, тем ниже цена за зуб. Действует самая высокая подходящая ступень — порядок не важен. |
| settings.from | from | no | от |
| settings.toothTeeth | `({ tier }: Params) => tier.alates === 1 ? 'tooth' : 'teeth'` | `({ tier }: Params) => one(tier.alates) ? 'zoba' : 'zobiem'` | `({ tier }: Params) => ruPlural(tier.alates, 'зуба', 'зубов', 'зубов')` |
| settings.tooth | € / tooth | € / zobs | € / зуб |
| settings.addTier | Add tier | Pievienot līmeni | Добавить ступень |
| settings.addOns | Add-ons | Papildinājumi | Доп. услуги |
| settings.whatThePatientCanAddShade | What the patient can add — shade selection, extended warranty. | Ko pacients var pievienot — toņa izvēle, pagarināta garantija. | Что пациент может добавить — подбор цвета, расширенная гарантия. |
| settings.name | Name | Nosaukums | Название |
| settings.whetherThePriceIsPerTooth | Whether the price is per tooth or for the whole job | Vai cena ir par zobu vai par visu darbu | Цена за зуб или за всю работу |
| settings.job | € / job | € / darbs | € / работа |
| settings.addOption | Add option | Pievienot iespēju | Добавить вариант |
| settings.example | Example: | Piemērs: | Пример: |
| settings.toothTeeth2 | `({ previewTeeth }: Params) => previewTeeth === 1 ? 'tooth' : 'teeth'` | `({ previewTeeth }: Params) => one(previewTeeth) ? 'zobs' : 'zobi'` | `({ previewTeeth }: Params) => ruPlural(previewTeeth, 'зуб', 'зуба', 'зубов')` |
| settings.volumePriceFromToothTeeth | `({ preview }: Params) => ` · volume price from ${preview.read[0].astmeAlates} ${preview.read[0].astmeAlates === 1 ? 'tooth' : 'teeth'}`` | `({ preview }: Params) => ` · apjoma cena no ${preview.read[0].astmeAlates} ${one(preview.read[0].astmeAlates) ? 'zoba' : 'zobiem'}`` | `({ preview }: Params) => ` · цена за объём от ${preview.read[0].astmeAlates} ${ruPlural(preview.read[0].astmeAlates, 'зуба', 'зубов', 'зубов')}`` |
| settings.theWebsiteAlwaysShowsThisNext | The website always shows this next to it: | Vietne vienmēr blakus rāda šo: | Сайт всегда показывает рядом: |
| settings.never | never | nekad | никогда |
| settings.justNow | just now | tikko | только что |
| settings.minAgo | {mins} min ago | pirms {mins} min | {mins} мин назад |
| settings.hAgo | {floor} h ago | pirms {floor} h | {floor} ч назад |
| settings.daysAgo | {floor} days ago | pirms {floor} dienām | {floor} дн. назад |
| settings.theConnectionIsNotTicked | the connection is not ticked | savienojums nav atzīmēts | подключение не отмечено |
| settings.noServer | no server | nav servera | нет сервера |
| settings.theSenderAddressIsMissingOr | the sender address is missing or invalid | sūtītāja adrese trūkst vai ir nederīga | адрес отправителя отсутствует или неверен |
| settings.sendingIsTurnedOff | sending is turned off | sūtīšana ir izslēgta | отправка выключена |
| settings.sendingInvoicesIsNotAllowed | sending invoices is not allowed | rēķinu sūtīšana nav atļauta | отправка счетов не разрешена |
| settings.theDailyLimitIs0 | the daily limit is 0 | dienas limits ir 0 | дневной лимит равен 0 |
| settings.theTestAddressIsInvalid | the test address is invalid | testa adrese ir nederīga | тестовый адрес неверен |
| settings.emailConnection | Email connection | E-pasta savienojums | Подключение e-mail |
| settings.wivoCanSendInvoicesThroughYour | Wivo can send invoices through your own hosting mailbox — Zone, Veebimajutus or any other SMTP. That way the email comes from your domain and your SPF/DKIM already applies. | Wivo var sūtīt rēķinus caur jūsu hostinga pastkastīti — Zone, Veebimajutus vai jebkuru citu SMTP. Tā e-pasts nāk no jūsu domēna, un jūsu SPF/DKIM jau ir spēkā. | Wivo может отправлять счета через ваш собственный почтовый ящик на хостинге — Zone, Veebimajutus или любой другой SMTP. Так письмо приходит с вашего домена, и ваши SPF/DKIM уже действуют. |
| settings.wivoCanOnlySENDEmail | Wivo can only SEND email | Wivo var tikai SŪTĪT e-pastu | Wivo может только ОТПРАВЛЯТЬ письма |
| settings.readingAMailboxNeedsIMAPSettings | Reading a mailbox needs IMAP settings, which Wivo never asks for or stores. Your incoming mail is not read, deleted or moved — the only thing it can do is put a message in the outbox. | Pastkastes lasīšanai vajag IMAP iestatījumus, ko Wivo nekad neprasa un neglabā. Jūsu ienākošais pasts netiek lasīts, dzēsts vai pārvietots — vienīgais, ko Wivo var, ir ievietot ziņu izsūtāmajos. | Для чтения почтового ящика нужны настройки IMAP, которые Wivo никогда не запрашивает и не хранит. Ваша входящая почта не читается, не удаляется и не перемещается — единственное, что можно сделать, — положить письмо в исходящие. |
| settings.thePasswordIsNotHere | The password is not here. | Paroles šeit nav. | Пароля здесь нет. |
| settings.itGoesStraightIntoSupabaseSecrets | It goes straight into Supabase secrets with a separate command and never reaches this settings row, which every clinic member can read. | Tā tiek ievietota tieši Supabase noslēpumos (secrets) ar atsevišķu komandu un nekad nenonāk šajā iestatījumu rindā, ko var lasīt katrs klīnikas dalībnieks. | Он попадает прямо в секреты Supabase отдельной командой и никогда не доходит до этой строки настроек, которую может прочитать любой участник клиники. |
| settings.supabaseAllowsOutgoingConnectionsOnlyOn | Supabase allows outgoing connections only on port | Supabase atļauj izejošos savienojumus tikai portā | Supabase разрешает исходящие соединения только на порт |
| settings.n25And587AreBlocked | 25 and 587 are blocked. | 25 un 587 ir bloķēti. | 25 и 587 заблокированы. |
| settings.senderAddress | Sender address | Sūtītāja adrese | Адрес отправителя |
| settings.infoClinicCom | info@clinic.com | info@klinika.lv | info@clinic.com |
| settings.senderName | Sender name | Sūtītāja vārds | Имя отправителя |
| settings.clinicName | Clinic name | Klīnikas nosaukums | Название клиники |
| settings.theSecretsAreSetInSupabase | The secrets are set in Supabase | Noslēpumi ir iestatīti Supabase | Секреты заданы в Supabase |
| settings.aNoteForYourselfWivoCannot | A note for yourself — Wivo cannot see the secrets or check this. | Piezīme sev — Wivo neredz noslēpumus un nevar to pārbaudīt. | Заметка для себя — Wivo не видит секреты и не может это проверить. |
| settings.whatMayBeSent | What may be sent | Ko drīkst sūtīt | Что можно отправлять |
| settings.eachPermissionIsSeparateAndAll | Each permission is separate and all are off by default. A new kind of email in future means a new switch, not a wider existing one. | Katra atļauja ir atsevišķa, un pēc noklusējuma visas ir izslēgtas. Jauns e-pasta veids nākotnē nozīmē jaunu slēdzi, nevis paplašinātu esošo. | Каждое разрешение отдельное, и по умолчанию все выключены. Новый вид писем в будущем — это новый переключатель, а не расширение существующего. |
| settings.automaticSending | Automatic sending | Automātiskā sūtīšana | Автоматическая отправка |
| settings.masterSwitchOffNothingIsSent | Master switch. Off = nothing is sent, whatever the other settings say. | Galvenais slēdzis. Izslēgts = nekas netiek sūtīts, lai ko teiktu citi iestatījumi. | Главный переключатель. Выкл. = ничего не отправляется, что бы ни говорили другие настройки. |
| settings.invoices | Invoices | Rēķini | Счета |
| settings.onlyAnInvoiceWhoseIssueDate | Only an invoice marked Sent, or a payment plan's instalment, whose issue date has come and that has an unpaid amount. A draft is never sent. | Tikai rēķins, kas atzīmēts kā Nosūtīts, vai maksājumu plāna daļa, kuras izrakstīšanas datums ir pienācis un kam ir neapmaksāta summa. Melnraksts netiek sūtīts nekad. | Только счёт, отмеченный как «Отправлен», или взнос по графику платежей, у которых наступила дата выставления и есть неоплаченная сумма. Черновик никогда не отправляется. |
| settings.dailyLimit | Daily limit | Dienas limits | Дневной лимит |
| settings.emailPerDayEmailsPerDay | `({ e }: Params) => e.paevaLimiit === 1 ? 'email per day' : 'emails per day'` | `({ e }: Params) => one(e.paevaLimiit) ? 'e-pasts dienā' : 'e-pasti dienā'` | `({ e }: Params) => ruPlural(e.paevaLimiit, 'письмо в день', 'письма в день', 'писем в день')` |
| settings.aCeilingThatGuardsAgainstA | A ceiling that guards against a repeated run and the shared hosting’s sending limit. 0 = nothing is sent. | Griesti, kas pasargā no atkārtotas palaišanas un koplietošanas hostinga sūtīšanas limita. 0 = nekas netiek sūtīts. | Потолок, защищающий от повторного запуска и от лимита отправки общего хостинга. 0 = ничего не отправляется. |
| settings.testAddress | Test address | Testa adrese | Тестовый адрес |
| settings.emptyRealRecipients | empty = real recipients | tukšs = īstie saņēmēji | пусто = настоящие получатели |
| settings.whenFilledIn | When filled in, | Ja aizpildīts, | Если он заполнен, |
| settings.every | every | katrs | каждое |
| settings.emailGoesHereNotToThe | email goes here, not to the patient. Same code, same email, same limit — one address. Worth keeping it this way for the first week. | e-pasts nonāk šeit, nevis pie pacienta. Tas pats kods, tas pats e-pasts, tas pats limits — viena adrese. Pirmo nedēļu vērts to atstāt tā. | письмо идёт сюда, а не пациенту. Тот же код, то же письмо, тот же лимит — один адрес. Стоит оставить так на первую неделю. |
| settings.emailText | Email text | E-pasta teksts | Текст письма |
| settings.theInvoiceItselfIsAlwaysIn | The invoice itself is always in the email — header, company details, lines, totals, payment details. These are the words | Pats rēķins vienmēr ir e-pastā — galvene, uzņēmuma rekvizīti, rindas, kopsummas, maksājuma rekvizīti. Šie ir vārdi | Сам счёт всегда есть в письме — заголовок, реквизиты компании, строки, итоги, платёжные данные. Здесь задаются слова |
| settings.around | around | ap | вокруг |
| settings.itAGreetingBeforeAndA |  it: a greeting before and a signature after. |  to: sveiciens pirms un paraksts pēc. |  него: приветствие перед ним и подпись после. |
| settings.subject | Subject | Temats | Тема |
| settings.introductionAboveTheInvoice | Introduction — above the invoice | Ievads — virs rēķina | Вступление — над счётом |
| settings.closingBelowTheInvoice | Closing — below the invoice | Noslēgums — zem rēķina | Заключение — под счётом |
| settings.placeholdersClickToAddToThe | Placeholders — click to add to the introduction | Vietturi — noklikšķiniet, lai pievienotu ievadam | Подстановки — нажмите, чтобы добавить во вступление |
| settings.unknownPlaceholder | Unknown placeholder: | Nezināms vietturis: | Неизвестная подстановка: |
| settings.itGoesIntoTheEmailExactly | — it goes into the email exactly as written. | — tas nonāk e-pastā tieši tā, kā uzrakstīts. | — она попадёт в письмо точно так, как написана. |
| settings.preview | Preview | Priekšskatījums | Предпросмотр |
| settings.invoiceHeaderLinesTotalsPaymentDetails | [ invoice — header, lines, totals, payment details ] | [ rēķins — galvene, rindas, kopsummas, maksājuma rekvizīti ] | [ счёт — заголовок, строки, итоги, платёжные данные ] |
| settings.scheduledSenderLastRan | Scheduled sender last ran: | Ieplānotais sūtītājs pēdējo reizi darbojās: | Последний запуск автоотправки: |
| settings.itShouldRunEveryHourCheck | It should run every hour. If it has not run for a while, contact Wivo support. | Tam jādarbojas katru stundu. Ja tas kādu laiku nav darbojies, sazinieties ar Wivo atbalstu. | Она должна запускаться каждый час. Если она давно не запускалась, обратитесь в поддержку Wivo. |
| settings.sendingIsAllowed | Sending is allowed. | Sūtīšana ir atļauta. | Отправка разрешена. |
| settings.emailsGoToTheTestAddress | Emails go to the test address {testAadress}, not to patients. | E-pasti nonāk testa adresē {testAadress}, nevis pie pacientiem. | Письма идут на тестовый адрес {testAadress}, а не пациентам. |
| settings.emailsGoToTheRealRecipients | Emails go to the real recipients. | E-pasti nonāk pie īstajiem saņēmējiem. | Письма идут настоящим получателям. |
| settings.nothingIsSent | Nothing is sent. | Nekas netiek sūtīts. | Ничего не отправляется. |
| settings.thisKeyIsNotValidCheck | This key is not valid. Check that all of the text was copied. | Šī atslēga nav derīga. Pārbaudiet, vai nokopēts viss teksts. | Этот ключ недействителен. Проверьте, что скопирован весь текст. |
| settings.licenceInstalled | Licence installed. | Licence instalēta. | Лицензия установлена. |
| settings.couldNotSaveTheKey | Could not save the key. | Neizdevās saglabāt atslēgu. | Не удалось сохранить ключ. |
| settings.licence | Licence | Licence | Лицензия |
| settings.thisBuildDoesNotCheckThe | This build does not check the licence — it is a development version. Checking turns on once | Šī versija nepārbauda licenci — tā ir izstrādes versija. Pārbaude ieslēdzas, tiklīdz | Эта сборка не проверяет лицензию — это версия для разработки. Проверка включится, когда |
| settings.isSet | is set. | ir iestatīts. | будет задан. |
| settings.checking | Checking… | Pārbauda… | Проверка… |
| settings.valid | Valid | Derīga | Действительна |
| settings.expiredOfGraceLeftDayDays | `({ status }: Params) => `Expired — ${status.graceLeft} ${status.graceLeft === 1 ? 'day' : 'days'} of grace left`` | `({ status }: Params) => `Beigusies — pagarinājuma laiks: vēl ${count(status.graceLeft, 'diena', 'dienas')}`` | `({ status }: Params) => `Истекла — льготный период: ещё ${status.graceLeft} ${ruPlural(status.graceLeft, 'день', 'дня', 'дней')}`` |
| settings.notValid | Not valid | Nav derīga | Недействительна |
| settings.expiredReadOnly | Expired — read-only | Beigusies — tikai lasīšanai | Истекла — только чтение |
| settings.missing | Missing | Trūkst | Отсутствует |
| settings.licensedTo | Licensed to | Licences turētājs | Владелец лицензии |
| settings.plan | Plan | Plāns | Тариф |
| settings.users | Users | Lietotāji | Пользователи |
| settings.unlimited2 | unlimited | neierobežoti | без ограничений |
| settings.validUntil | Valid until | Derīga līdz | Действует до |
| settings.expiresInDayDays | `({ status }: Params) => `Expires in ${status.daysLeft} ${status.daysLeft === 1 ? 'day' : 'days'}.`` | `({ status }: Params) => `Beidzas pēc ${count(status.daysLeft, 'dienas', 'dienām')}.`` | `({ status }: Params) => `Истекает через ${status.daysLeft} ${ruPlural(status.daysLeft, 'день', 'дня', 'дней')}.`` |
| settings.theKeyIsForAnotherServer | This key is for another server, not the one this Wivo is set up for. Nothing was lost — check that you pasted the right clinic's key, or ask support. | Šī atslēga ir paredzēta citam serverim, nevis tam, kuram iestatīts šis Wivo. Nekas nav zaudēts — pārbaudiet, vai ielīmējāt pareizās klīnikas atslēgu, vai jautājiet atbalstam. | Этот ключ для другого сервера, а не для того, на который настроен этот Wivo. Ничего не потеряно — проверьте, что вставили ключ нужной клиники, или обратитесь в поддержку. |
| settings.modules | Switched on | Ieslēgts | Включено |
| settings.moduleJobs | Jobs | Darbi | Работы |
| settings.modulePayroll | Pay | Atalgojums | Оплата |
| settings.moduleStock | Stock | Noliktava | Склад |
| settings.moduleInvoices | Invoices | Rēķini | Счета |
| settings.modulePatients | Patients and the calendar | Pacienti un kalendārs | Пациенты и календарь |
| settings.moduleStats | Statistics | Statistika | Статистика |
| settings.modulePartners | Partner jobs | Partneru darbi | Работы с партнёрами |
| settings.moduleRatings | Ratings | Vērtējumi | Оценки |
| settings.moduleAll | Everything | Viss | Всё |
| settings.moduleNone | Nothing — only the team and the settings | Nekas — tikai komanda un iestatījumi | Ничего — только команда и настройки |
| settings.organisation | Organisation | Organizācija | Организация |
| settings.apiAddress | Allowed address | Atļautā adrese | Разрешённый адрес |
| settings.apiAddressAny | Any | Jebkura | Любой |
| settings.aSwitchedOffPartIsHidden | A part that is switched off is hidden and cannot be edited. Nothing is deleted and nothing is hidden in the database: switching it back on finds everything where it was. | Izslēgta daļa ir paslēpta, un to nevar labot. Nekas netiek dzēsts, un datubāzē nekas netiek paslēpts: to atkal ieslēdzot, viss atrodams tur, kur bija. | Выключенная часть скрыта, и её нельзя изменять. Ничего не удаляется и ничего не скрывается в базе данных: после повторного включения всё будет на своих местах. |
| settings.newLicenceKey | New licence key | Jauna licences atslēga | Новый лицензионный ключ |
| settings.install | Install | Instalēt | Установить |
| settings.theKeyBelongsToYourCompany | The key belongs to your company, not to a computer — the same key works on every workstation. It is checked on the computer itself, without the internet: the lab must not stop because the network went down. | Atslēga pieder jūsu uzņēmumam, nevis datoram — tā pati atslēga darbojas katrā darbstacijā. Tā tiek pārbaudīta pašā datorā, bez interneta: laboratorija nedrīkst apstāties tāpēc, ka pazudis tīkls. | Ключ принадлежит вашей компании, а не компьютеру — один и тот же ключ работает на всех рабочих местах. Он проверяется на самом компьютере, без интернета: лаборатория не должна останавливаться из-за того, что пропала сеть. |
| settings.permissionTicksApplyOnTheServer | Permission ticks apply on the server too — without it every staff member can see everything through the REST API, even with the tick cleared | Atļauju atzīmes darbojas arī serverī — bez tā katrs darbinieks caur REST API var redzēt visu, pat ja atzīme noņemta | Отметки прав действуют и на сервере — без этого любой сотрудник может видеть всё через REST API, даже если отметка снята |
| settings.theJobsTableItselfBeforeThis | The jobs table itself. Before this file `revisions` was created NOWHERE — in the existing database it was added by hand; a fresh one would lack it and no job would save | Pati darbu tabula. Pirms šī faila `revisions` netika izveidota NEKUR — esošajā datubāzē tā tika pievienota manuāli; jaunā datubāzē tās nebūtu, un neviens darbs netiktu saglabāts | Сама таблица работ. До этого файла `revisions` НИГДЕ не создавалась — в существующей базе её добавили вручную; в новой её бы не было, и ни одна работа не сохранилась бы |
| settings.howManyCapsulesAJobActually | How many capsules a job actually used (per-capsule material price) | Cik kapsulu darbā faktiski izlietots (materiāla cena par kapsulu) | Сколько капсул фактически ушло на работу (цена материала за капсулу) |
| settings.requestsInRealTimeSameTable | Requests in real time (same table as 059 — checks that it exists) | Pieprasījumi reāllaikā (tā pati tabula kā 059 — pārbauda, vai tā pastāv) | Заявки в реальном времени (та же таблица, что и в 059 — проверяет, что она существует) |
| settings.visitFeeAndTheTimePicked | Visit fee and the time picked on the website | Vizītes maksa un vietnē izvēlētais laiks | Плата за визит и время, выбранное на сайте |
| settings.visitRequestInbox | Visit request inbox | Vizīšu pieprasījumu iesūtne | Входящие заявки на визит |
| settings.aPayoutLineRemembersWhichLine | A payout line remembers which line it was (double payment) | Izmaksas rinda atceras, kura rinda tā bija (dubults maksājums) | Строка выплаты помнит, к какой строке она относится (двойная оплата) |
| settings.manualCostOverride | Manual cost override | Manuāla izmaksu korekcija | Ручная замена себестоимости |
| settings.personalViewSettingsMyView | Personal view settings (My view) | Personiskie skata iestatījumi (Mans skats) | Личные настройки вида (Мой вид) |
| settings.netGrossPayAndTaxProfile | Net/gross pay and tax profile | Neto/bruto alga un nodokļu profils | Оплата нетто/брутто и налоговый профиль |
| settings.marketingConsentAndContactExport | Marketing consent and contact export | Piekrišana mārketingam un kontaktu eksports | Согласие на маркетинг и экспорт контактов |
| settings.emailSettingsAndSendingPermissions | Email settings and sending permissions | E-pasta iestatījumi un sūtīšanas atļaujas | Настройки e-mail и разрешения на отправку |
| settings.invoiceSendingSentAt | Invoice sending (sent_at) | Rēķinu sūtīšana (sent_at) | Отправка счетов (sent_at) |
| settings.paymentPlans | Payment plans | Maksājumu plāni | Графики платежей |
| settings.onlineBookingSettingsOpeningHoursVisit | Online booking settings (opening hours, visit fee) | Tiešsaistes pieraksta iestatījumi (darba laiks, vizītes maksa) | Настройки онлайн-записи (часы работы, плата за визит) |
| settings.patientPriceListWithoutItThe | Patient price list — without it the list stays on this computer only | Pacientu cenrādis — bez tā saraksts paliek tikai šajā datorā | Прайс-лист для пациентов — без этого список остаётся только на этом компьютере |
| settings.migrationStatus | Database features | Datubāzes funkcijas | Возможности базы данных |
| settings.check | Check | Pārbaudīt | Проверить |
| settings.askedOfTheDatabaseNotFrom | Asked of the database itself: which parts of Wivo it supports. | Jautāts pašai datubāzei: kuras Wivo daļas tā atbalsta. | Спрашивается у самой базы данных: какие части Wivo она поддерживает. |
| settings.couldNotCheck |  · could not check |  · neizdevās pārbaudīt |  · не удалось проверить |
| settings.patientPriceList | Patient price list | Pacientu cenrādis | Прайс-лист для пациентов |
| settings.thisIsThe | This is the | Šis ir | Это |
| settings.publicWebsitePriceList | public website price list | publiskās vietnes cenrādis | публичный прайс-лист сайта |
| settings.aPriceChangedHereBecomesVisible | — a price changed here becomes visible to patients. It is not the same as the lab prices under Prices. A service reaches the website only once it is marked public and has no issues. | — šeit mainīta cena kļūst redzama pacientiem. Tas nav tas pats, kas laboratorijas cenas sadaļā Cenas. Pakalpojums nonāk vietnē tikai tad, kad tas atzīmēts kā publisks un tam nav problēmu. | — цена, изменённая здесь, становится видна пациентам. Это не то же самое, что цены лаборатории в разделе Цены. Услуга попадает на сайт, только когда она отмечена как публичная и в ней нет проблем. |
| settings.visibleOnTheWebsite | Visible on the website: | Redzams vietnē: | Видно на сайте: |
| settings.serviceServices | `({ avaldatud }: Params) => avaldatud === 1 ? 'service' : 'services'` | `({ avaldatud }: Params) => one(avaldatud) ? 'pakalpojums' : 'pakalpojumi'` | `({ avaldatud }: Params) => ruPlural(avaldatud, 'услуга', 'услуги', 'услуг')` |
| settings.draftOrWithIssuesDraftsOr | `({ teenused, avaldatud }: Params) => ` · ${teenused.length - avaldatud} ${teenused.length - avaldatud === 1 ? 'draft or with issues' : 'drafts or with issues'}`` | `({ teenused, avaldatud }: Params) => ` · ${teenused.length - avaldatud} ${one(teenused.length - avaldatud) ? 'melnraksts vai ar problēmām' : 'melnraksti vai ar problēmām'}`` | `({ teenused, avaldatud }: Params) => ` · ${teenused.length - avaldatud} ${ruPlural(teenused.length - avaldatud, 'черновик или с проблемами', 'черновика или с проблемами', 'черновиков или с проблемами')}`` |
| settings.noServicesTheWebsiteShowsNo | No services. The website shows no price list. | Nav pakalpojumu. Vietne nerāda cenrādi. | Услуг нет. Сайт не показывает прайс-лист. |
| settings.newServiceNameEGDental | New service name, e.g. Dental implant | Jauna pakalpojuma nosaukums, piem., Zobu implants | Название новой услуги, напр. Зубной имплант |
| settings.add | Add | Pievienot | Добавить |
| settings.publicClickToHide | Public — click to hide | Publisks — noklikšķiniet, lai paslēptu | Публичная — нажмите, чтобы скрыть |
| settings.draftClickToPublish | Draft — click to publish | Melnraksts — noklikšķiniet, lai publicētu | Черновик — нажмите, чтобы опубликовать |
| settings.untitledService | Untitled service | Pakalpojums bez nosaukuma | Услуга без названия |
| settings.visitVisits | `({ plaan }: Params) => plaan.visiite === 1 ? 'visit' : 'visits'` | `({ plaan }: Params) => one(plaan.visiite) ? 'vizīte' : 'vizītes'` | `({ plaan }: Params) => ruPlural(plaan.visiite, 'визит', 'визита', 'визитов')` |
| settings.issueIssues | `({ probleemid }: Params) => probleemid.length === 1 ? 'issue' : 'issues'` | `({ probleemid }: Params) => one(probleemid.length) ? 'problēma' : 'problēmas'` | `({ probleemid }: Params) => ruPlural(probleemid.length, 'проблема', 'проблемы', 'проблем')` |
| settings.up | Up | Augšup | Вверх |
| settings.down | Down | Lejup | Вниз |
| settings.clickAgainToDelete | Click again to delete | Noklikšķiniet vēlreiz, lai dzēstu | Нажмите ещё раз, чтобы удалить |
| settings.delete | Delete | Dzēst | Удалить |
| settings.wonTReachTheWebsiteUntil | Won’t reach the website until these are fixed: | Nenonāks vietnē, kamēr nebūs novērsts: | Не попадёт на сайт, пока это не исправлено: |
| settings.nameForThePatient | Name for the patient | Nosaukums pacientam | Название для пациента |
| settings.dentalImplantSingleTooth | Dental implant (single tooth) | Zobu implants (viens zobs) | Зубной имплант (один зуб) |
| settings.category | Category | Kategorija | Категория |
| settings.implantology | Implantology | Implantoloģija | Имплантология |
| settings.shortDescription | Short description | Īss apraksts | Краткое описание |
| settings.oneParagraphInThePatientS | One paragraph in the patient’s language. | Viena rindkopa pacienta valodā. | Один абзац на языке пациента. |
| settings.priceFrom | Price from (€) | Cena no (€) | Цена от (€) |
| settings.priceUpTo | Price up to (€) | Cena līdz (€) | Цена до (€) |
| settings.vAT | VAT | PVN | НДС |
| settings.includedInPrice | Included in price | Iekļauts cenā | Входит в цену |
| settings.nOTIncluded | NOT included | NAV iekļauts | НЕ входит |
| settings.visitLengthMin | Visit length (min) | Vizītes ilgums (min) | Длительность визита (мин) |
| settings.thisMuchTimeIsBlockedOut | This much time is blocked out in the calendar. Without it the website offers no times for this service. | Tik daudz laika tiek bloķēts kalendārā. Bez tā vietne šim pakalpojumam nepiedāvā laikus. | Столько времени блокируется в календаре. Без этого сайт не предлагает время для этой услуги. |
| settings.priceNote | Price note | Piezīme par cenu | Примечание к цене |
| settings.dependsOnBoneVolumeIncludesThe | depends on bone volume; includes the crown | atkarīgs no kaula apjoma; ietver kroni | зависит от объёма кости; включает коронку |
| settings.totalDurationForThePatient | Total duration for the patient | Kopējais ilgums pacientam | Общая длительность для пациента |
| settings.leftEmptyItIsWorkedOut | Left empty, it is worked out from the waiting times: | Ja atstāts tukšs, to aprēķina no gaidīšanas laikiem: | Если оставить пустым, она вычисляется по времени ожидания: |
| settings.yourOwnWordsAreBetterA | Your own words are better — a sum of days gives false precision. | Jūsu pašu vārdi ir labāki — dienu summa rada šķietamu precizitāti. | Свои слова надёжнее — сумма дней даёт ложную точность. |
| settings.whatThePatientSees | What the patient sees | Ko redz pacients | Что видит пациент |
| settings.treatmentPlanGeneralTheSameFor | Treatment plan — general, the same for every patient | Ārstēšanas plāns — vispārīgs, vienāds visiem pacientiem | План лечения — общий, одинаковый для всех пациентов |
| settings.optionalForTreatmentSpreadOverSeveral | Optional. For treatment spread over several visits it shows the patient what lies ahead. A single-visit service doesn’t need it — the length is already above. | Pēc izvēles. Ārstēšanai, kas sadalīta vairākās vizītēs, tas parāda pacientam, kas gaidāms. Vienas vizītes pakalpojumam tas nav vajadzīgs — ilgums jau norādīts augstāk. | Необязательно. Для лечения в несколько визитов показывает пациенту, что его ждёт. Услуге в один визит это не нужно — длительность уже указана выше. |
| settings.visitName | Visit name | Vizītes nosaukums | Название визита |
| settings.length | length | ilgums | длительность |
| settings.wait | wait | gaidīšana | ожидание |
| settings.thisVisitCanBeBookedOn | This visit can be booked on the website | Uz šo vizīti var pierakstīties vietnē | На этот визит можно записаться на сайте |
| settings.consultationAndPlan | Consultation and plan | Konsultācija un plāns | Консультация и план |
| settings.visitLengthInMinutes | Visit length in minutes | Vizītes ilgums minūtēs | Длительность визита в минутах |
| settings.howManyDaysAfterThePrevious | How many days after the previous visit | Cik dienas pēc iepriekšējās vizītes | Через сколько дней после предыдущего визита |
| settings.removeVisit | Remove visit | Noņemt vizīti | Убрать визит |
| settings.addVisit | Add visit | Pievienot vizīti | Добавить визит |
| settings.theBlueNumberMarksTheVisit | The blue number marks the visit the patient books on the website — | Zilais numurs apzīmē vizīti, uz kuru pacients pierakstās vietnē — | Синий номер отмечает визит, на который пациент записывается на сайте, — |
| settings.itsLengthIsWhatGetsBlocked | its length is what gets blocked out in the calendar | tās ilgums tiek bloķēts kalendārā | его длительность блокируется в календаре |
| settings.theWaitIsDaysSinceThe | The wait is days since the previous visit and only affects how the plan is shown. | Gaidīšana ir dienas kopš iepriekšējās vizītes, un tā ietekmē tikai to, kā plāns tiek parādīts. | Ожидание — это дни после предыдущего визита; оно влияет только на то, как показан план. |
| settings.recalculateJobPrices | Recalculate job prices | Pārrēķināt darbu cenas | Пересчитать цены работ |
| settings.overwritesExistingJobPricesFromThe | Overwrites existing job prices from the current price list — work type price, then material price, then €/tooth, with the rush multiplier on top. | Pārraksta esošās darbu cenas pēc pašreizējā cenrāža — darba veida cena, tad materiāla cena, tad €/zobs, un virsū steidzamības koeficients. | Перезаписывает цены существующих работ по текущему прайс-листу — цена вида работы, затем цена материала, затем €/зуб, сверху множитель за срочность. |
| settings.itDoesNotChangeInvoicesAlready | It does not change invoices already issued | Tas nemaina jau izrakstītos rēķinus | Уже выставленные счета не меняются |
| settings.invoiceLinesAreCopiesTakenAt | — invoice lines are copies taken at the moment of billing. | — rēķina rindas ir kopijas, kas izveidotas rēķina izrakstīšanas brīdī. | — строки счёта — это копии, сделанные в момент выставления. |
| settings.thereIsNoUndoCheckThe | There is no undo. Check the overview before confirming. | Atsaukt nav iespējams. Pirms apstiprināšanas pārbaudiet pārskatu. | Отменить нельзя. Проверьте обзор перед подтверждением. |
| settings.includeJobsAlreadyOnAnInvoice | Include jobs already on an invoice | Iekļaut darbus, kas jau ir rēķinā | Включить работы, уже вошедшие в счёт |
| settings.revisionPrices | Revision prices | Pārtaisījumu cenas | Цены переделок |
| settings.leaveAsIs | Leave as is | Atstāt kā ir | Оставить как есть |
| settings.setToZero0 | Set to zero (0 €) | Iestatīt uz nulli (0 €) | Обнулить (0 €) |
| settings.recalculateTooth | Recalculate ({muudatusHambaHind} €/tooth) | Pārrēķināt ({muudatusHambaHind} €/zobs) | Пересчитать ({muudatusHambaHind} €/зуб) |
| settings.updatedJobJobs | `({ done }: Params) => `${done} ${done === 1 ? 'job' : 'jobs'} updated.`` | `({ done }: Params) => `${count(done, 'darbs atjaunināts', 'darbi atjaunināti')}.`` | `({ done }: Params) => `${done} ${ruPlural(done, 'работа обновлена', 'работы обновлено', 'работ обновлено')}.`` |
| settings.showOverview | Show overview | Rādīt pārskatu | Показать обзор |
| settings.changing | Changing | Mainās | Изменится |
| settings.jobJobs | `({ plan }: Params) => `${plan.changes.length} ${plan.changes.length === 1 ? 'job' : 'jobs'}`` | `({ plan }: Params) => count(plan.changes.length, 'darbs', 'darbi')` | `({ plan }: Params) => `${plan.changes.length} ${ruPlural(plan.changes.length, 'работа', 'работы', 'работ')}`` |
| settings.unchanged | Unchanged | Nemainās | Без изменений |
| settings.jobJobs2 | `({ plan }: Params) => `${plan.unchanged} ${plan.unchanged === 1 ? 'job' : 'jobs'}`` | `({ plan }: Params) => count(plan.unchanged, 'darbs', 'darbi')` | `({ plan }: Params) => `${plan.unchanged} ${ruPlural(plan.unchanged, 'работа', 'работы', 'работ')}`` |
| settings.currentTotal | Current total | Pašreizējā summa | Текущий итог |
| settings.newTotal | New total | Jaunā summa | Новый итог |
| settings.revisionsChanging | Revisions changing | Mainās pārtaisījumi | Переделки: изменится |
| settings.revisionsNow | Revisions now | Pārtaisījumi tagad | Переделки: сейчас |
| settings.revisionsNew | Revisions new | Pārtaisījumi pēc izmaiņām | Переделки: новое |
| settings.skippedThePriceCanTBe | `({ plan }: Params) => `${plan.skipped.length} ${plan.skipped.length === 1 ? 'job is' : 'jobs are'} skipped — the price can’t be calculated (e.g. no teeth selected and the work type has no price). ${plan.skipped.length === 1 ? 'It stays' : 'They stay'} unchanged.`` | `({ plan }: Params) => `${count(plan.skipped.length, 'darbs izlaists', 'darbi izlaisti')} — cenu nevar aprēķināt (piem., nav izvēlēti zobi un darba veidam nav cenas). ${one(plan.skipped.length) ? 'Tas paliek nemainīts' : 'Tie paliek nemainīti'}.`` | `({ plan }: Params) => `${plan.skipped.length} ${ruPlural(plan.skipped.length, 'работа пропущена', 'работы пропущены', 'работ пропущено')} — цену нельзя рассчитать (напр. не выбраны зубы, а у вида работы нет цены). ${ruPlural(plan.skipped.length, 'Она остаётся', 'Они остаются', 'Они остаются')} без изменений.`` |
| settings.job2 | Job | Darbs | Работа |
| settings.patient | Patient | Pacients | Пациент |
| settings.basis | Basis | Pamats | Основа |
| settings.now | Now | Tagad | Сейчас |
| settings.new | New | Jaunā | Новая |
| settings.invoiced | invoiced | rēķinā | в счёте |
| settings.showingTheFirst200RowsOf | Showing the first 200 rows of {changesCount}. Confirming applies to all of them. | Rādītas pirmās 200 rindas no {changesCount}. Apstiprinājums attiecas uz visām. | Показаны первые 200 строк из {changesCount}. Подтверждение применяется ко всем. |
| settings.confirmAndOverwrite | Confirm and overwrite | Apstiprināt un pārrakstīt | Подтвердить и перезаписать |
| settings.cancel | Cancel | Atcelt | Отмена |
| settings.customTheme | Custom theme | Pielāgota tēma | Своя тема |
| settings.startFromAnExistingThemeAnd | Start from an existing theme and change it. That way the editor starts out looking exactly like the app does now — and you change only what you want. | Sāciet no esošas tēmas un mainiet to. Tā redaktors sākumā izskatās tieši tāpat kā lietotne tagad — un jūs maināt tikai to, ko vēlaties. | Начните с существующей темы и измените её. Так редактор сначала выглядит точно так же, как приложение сейчас, — и вы меняете только то, что хотите. |
| settings.startFrom | Start from: | Sākt no: | Начать с: |
| settings.turnOn | Turn on | Ieslēgt | Включить |
| settings.deleteTheCustomThemeAndStart | Delete the custom theme and start again | Dzēst pielāgoto tēmu un sākt no jauna | Удалить свою тему и начать заново |
| settings.reset | Reset | Atiestatīt | Сбросить |
| settings.hardToReadCombinationIsCombinations | `({ failing }: Params) => `${failing.length} ${failing.length === 1 ? 'combination is' : 'combinations are'} hard to read`` | `({ failing }: Params) => count(failing.length, 'kombinācija ir grūti salasāma', 'kombinācijas ir grūti salasāmas')` | `({ failing }: Params) => `${failing.length} ${ruPlural(failing.length, 'сочетание плохо читается', 'сочетания плохо читаются', 'сочетаний плохо читаются')}`` |
| settings.allCheckedCombinationsAreReadable | All checked combinations are readable | Visas pārbaudītās kombinācijas ir salasāmas | Все проверенные сочетания читаемы |
| settings.contrast | contrast | kontrasts | контраст |
| settings.needsAtLeast1 | needs at least {min} : 1 | vajag vismaz {min} : 1 | нужно не менее {min} : 1 |
| settings.notCheckedOneOfTheColours | `({ unchecked }: Params) => `${unchecked} ${unchecked === 1 ? 'pair was' : 'pairs were'} not checked — one of the colours still follows the base theme.`` | `({ unchecked }: Params) => `${unchecked} ${one(unchecked) ? 'pāris netika pārbaudīts' : 'pāri netika pārbaudīti'} — viena no krāsām joprojām seko pamata tēmai.`` | `({ unchecked }: Params) => `${unchecked} ${ruPlural(unchecked, 'пара не проверена', 'пары не проверены', 'пар не проверено')} — один из цветов всё ещё следует базовой теме.`` |
| settings.theMeasureIsTheWCAGContrast | The measure is the WCAG contrast ratio. 4.5 : 1 is the minimum for body text — exactly the check that would have prevented the theme bug where page headings were 1.06 : 1 and practically invisible. | Mērs ir WCAG kontrasta attiecība. 4,5 : 1 ir minimums pamattekstam — tieši tā pārbaude, kas būtu novērsusi tēmas kļūdu, kad lapu virsraksti bija 1,06 : 1 un praktiski neredzami. | Мера — коэффициент контрастности WCAG. 4.5 : 1 — минимум для основного текста; именно эта проверка предотвратила бы ошибку темы, когда заголовки страниц имели контраст 1.06 : 1 и были практически невидимы. |
| settings.baseTheme | base theme | pamata tēma | базовая тема |
| settings.found | Found {version} | Atrasta {version} | Найдена {version} |
| settings.downloading | Downloading {version} — {percent}% | Lejupielādē {version} — {percent}% | Загрузка {version} — {percent}% |
| settings.isReadyAndWillBeApplied | {version} is ready and will be applied at the next start | {version} ir gatava un tiks lietota nākamajā palaišanā | {version} готова и будет применена при следующем запуске |
| settings.installing | Installing… | Instalē… | Установка… |
| settings.upToDate | Up to date | Jaunākā versija | Установлена последняя версия |
| settings.updatePending | Installed: {running}. Waiting: {version}, signed and checked, installs at the next start. | Instalēta: {running}. Gaida: {version}, parakstīta un pārbaudīta, tiks instalēta nākamajā palaišanā. | Установлена: {running}. Ожидает: {version}, подписана и проверена, установится при следующем запуске. |
| settings.updatesSignedFrom | Only Wivo's signed releases install. Updates come from {source}. | Tiek instalētas tikai Wivo parakstītās versijas. Atjauninājumi nāk no {source}. | Устанавливаются только подписанные выпуски Wivo. Обновления приходят из {source}. |
| settings.updatesSignedOnly | Only Wivo's signed releases install. | Tiek instalētas tikai Wivo parakstītās versijas. | Устанавливаются только подписанные выпуски Wivo. |
| settings.updatesByInstaller | This installer has no update address: a new version comes as a new installer. | Šim instalētājam nav atjauninājumu adreses: jauna versija nāk kā jauns instalētājs. | У этого установщика нет адреса обновлений: новая версия приходит как новый установщик. |
| settings.updatesLastChecked | Last checked: {time} | Pēdējā pārbaude: {time} | Последняя проверка: {time} |
| settings.updates | Updates | Atjauninājumi | Обновления |
| settings.wivoUpdatesItselfANewVersion | Wivo updates itself: a new version downloads in the background and is applied at the next start. Nothing needs installing by hand. | Wivo atjaunina sevi pats: jauna versija tiek lejupielādēta fonā un lietota nākamajā palaišanā. Nekas nav jāinstalē manuāli. | Wivo обновляется сам: новая версия загружается в фоне и применяется при следующем запуске. Ничего не нужно устанавливать вручную. |
| settings.version | Version | Versija | Версия |
| settings.checkForUpdates | Check for updates | Pārbaudīt atjauninājumus | Проверить обновления |
| settings.restartAndUpdate | Restart and update | Restartēt un atjaunināt | Перезапустить и обновить |
| settings.waitingForDatabase | {version} is downloaded and waits for this clinic's database update. It installs at the first start after that. | {version} ir lejupielādēta un gaida šīs klīnikas datubāzes atjauninājumu. Tā tiks instalēta pirmajā palaišanā pēc tam. |  |
| settings.updatesOffInTestMode | Updates are off in test mode, so no release is installed over the test setup. | Testa režīmā atjauninājumi ir izslēgti, lai virs testa iestatījumiem netiktu instalēta neviena versija. | В тестовом режиме обновления выключены, чтобы выпуск не установился поверх тестовой настройки. |
| settings.modulePortal | Orders through Wivo Network | Pasūtījumi caur Wivo Network |  |
| settings.invoiceEmailTextLink | Invoice e-mail text (subject, greeting, closing) → Invoices | Rēķina e-pasta teksts (temats, sveiciens, noslēgums) → Rēķini |  |
| settings.notAvailableN | {n} not available on this database yet | Šajā datubāzē vēl nav pieejams: {n} | Пока недоступно в этой базе данных: {n} |
| settings.previewRecipient | Jane Smith | Anna Bērziņa |  |
| settings.previewClinicFallback | Your clinic | Jūsu klīnika |  |
| settings.tokenArve | Invoice number | Rēķina numurs |  |
| settings.tokenSaaja | Who the invoice is addressed to | Kam rēķins adresēts |  |
| settings.tokenSumma | Total to pay | Kopā apmaksai |  |
| settings.tokenTasumata | Amount still unpaid | Vēl neapmaksātā summa |  |
| settings.tokenTahtaeg | Payment due date | Apmaksas termiņš |  |
| settings.tokenKuupaev | Invoice date | Rēķina datums |  |
| settings.tokenKliinik | Clinic name | Klīnikas nosaukums |  |
| settings.onlineBookingReadinessHelp | What the website needs before patients can book. | Kas vietnei vajadzīgs, lai pacienti varētu pierakstīties. |  |
| settings.onlineBookingFinalStep | Online booking needs a final setup step by Wivo. Contact Wivo support. | Tiešsaistes pierakstam vajag pēdējo iestatīšanas soli no Wivo puses. Sazinieties ar Wivo atbalstu. |  |
| settings.licenceReconnecting | Licence installed. Wivo restarts to connect to the clinic it names. | Licence instalēta. Wivo restartējas, lai pieslēgtos licencē norādītajai klīnikai. |  |
| settings.moduleTreatmentPlans | Treatment plans | Ārstēšanas plāni |  |
| settings.patientConsentHistory | Patient consents with their history (data processing, SMS reminders, recording) | Pacienta piekrišanas ar to vēsturi (datu apstrāde, SMS atgādinājumi, ierakstīšana) |  |
| settings.patientSexLanguageDoctor | Sex, language and preferred doctor on the patient card | Dzimums, valoda un vēlamais ārsts pacienta kartītē |  |
| settings.visitTeeth | The teeth of a visit (a tooth's history lists its visits) | Vizītes zobi (zoba vēsturē redzamas tā vizītes) |  |
| settings.patientFiles | Files of the patient, not of a job (X-ray, OPG, signed consent) | Pacienta, nevis darba faili (rentgenuzņēmums, OPG, parakstīta piekrišana) |  |
| settings.toothHistory | A tooth's history: notes and the history from before Wivo | Zoba vēsture: piezīmes un vēsture no laika pirms Wivo |  |
| settings.licenceAskOtherClinic | This licence is for another clinic. Installing it replaces your clinic's licence. | Šī licence ir citai klīnikai. Ja to instalēsiet, tā aizstās jūsu klīnikas licenci. | Эта лицензия другой клиники. Если её установить, она заменит лицензию вашей клиники. |
| settings.licenceAskReconnect | This licence connects Wivo to another database. Wivo restarts, and everyone signs in there. | Šī licence pieslēdz Wivo citai datubāzei. Wivo restartējas, un visi pierakstās tur. | Эта лицензия подключает Wivo к другой базе данных. Wivo перезапустится, и все будут входить туда. |
| settings.licenceAskClinic | Clinic | Klīnika | Клиника |
| settings.licenceAskAddress | Address | Adrese | Адрес |
| settings.licenceAskOnlyIf | Install it only if you expected this clinic and this address. A licence sent to you unexpectedly may not be from Wivo's support: ask support first. | Instalējiet to tikai tad, ja gaidījāt tieši šo klīniku un šo adresi. Negaidīti atsūtīta licence var nebūt no Wivo atbalsta: vispirms jautājiet atbalstam. | Устанавливайте её, только если ждали именно эту клинику и этот адрес. Неожиданно присланная лицензия может быть не от поддержки Wivo: сначала спросите поддержку. |
| settings.licenceAskCancel | Don't install | Neinstalēt | Не устанавливать |
| settings.licenceAskInstallAnyway | Install anyway | Tomēr instalēt | Всё равно установить |
| settings.licenceNothingInstalled | Nothing was installed. Your clinic's licence is as it was. | Nekas netika instalēts. Jūsu klīnikas licence ir tāda pati kā iepriekš. | Ничего не установлено. Лицензия вашей клиники осталась прежней. |

### 4.95. Settings (loading) (`useSettings.*`, 15)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| useSettings.light | Light | Gaiša |  |
| useSettings.defaultWhite | Default, white | Noklusējuma, balta | По умолчанию, белая |
| useSettings.n16284B0F1D3ALightCards | #16284B → #0F1D3A, light cards | #16284B → #0F1D3A, gaišas kartītes | #16284B → #0F1D3A, светлые карточки |
| useSettings.lightBackgroundDarkCards | Light background, dark cards | Gaišs fons, tumšas kartītes | Светлый фон, тёмные карточки |
| useSettings.custom | Custom | Pielāgota | Своя |
| useSettings.yourColours | Your colours | Jūsu krāsas | Ваши цвета |
| useSettings.small | Small | Mazs | Маленький |
| useSettings.normal | Normal | Parasts | Обычный |
| useSettings.large | Large | Liels | Крупный |
| useSettings.larger | Larger | Lielāks | Крупнее |
| useSettings.extraLarge | Extra large | Ļoti liels | Очень крупный |
| useSettings.contrast | Contrast | Kontrasts |  |
| useSettings.contrastHint | Navy background, white cards | Tumši zils fons, baltas kartītes |  |
| useSettings.foamHint | Deep green background, white cards | Tumši zaļš fons, baltas kartītes |  |
| useSettings.lagoonHint | Deep blue-green background, white cards | Tumši zilganzaļš fons, baltas kartītes |  |

### 4.96. Settings (older pages) (`settingsPage.*`, 338)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| settingsPage.notifyDesigner | Designer | Dizainers | Дизайнер |
| settingsPage.notifyTechnician | Technician | Zobu tehniķis | Техник |
| settingsPage.stage | Stage | Posms | Этап |
| settingsPage.stageNotificationsHelp | When a job reaches a stage, who on the job gets a notification on their phone and in the bell. The person who moved it is never notified. | Kad darbs sasniedz posmu, kurš no darba dalībniekiem saņem paziņojumu tālrunī un pie zvaniņa. Tas, kurš darbu pārvietoja, paziņojumu nesaņem nekad. | Когда работа доходит до этапа, кто из участников работы получает уведомление на телефон и в колокольчике. Тот, кто её переместил, уведомления не получает. |
| settingsPage.stageNotifications | Notifications per stage | Paziņojumi pa posmiem | Уведомления по этапам |
| settingsPage.organisationDefaultHelp | For members who have not chosen a language themselves. | Dalībniekiem, kuri paši nav izvēlējušies valodu. | Для участников, которые сами не выбрали язык. |
| settingsPage.organisationDefaultLanguage | Organisation default | Organizācijas noklusējums | По умолчанию для организации |
| settingsPage.yourOwnLanguage | Your own setting: it follows you to every computer. The window reloads when you switch. | Jūsu personīgais iestatījums: tas seko jums uz katru datoru. Pārslēdzot logs tiek pārlādēts. | Ваша личная настройка: она следует за вами на любой компьютер. При переключении окно перезагрузится. |
| settingsPage.myPreferences | My preferences | Mani iestatījumi | Мои настройки |
| settingsPage.profile | Profile | Profils | Профиль |
| settingsPage.interface | Interface | Saskarne |  |
| settingsPage.clinic | Clinic | Klīnika | Клиника |
| settingsPage.patientPriceList | Patient price list | Pacientu cenrādis | Прайс-лист для пациентов |
| settingsPage.email | Email | E-pasts | E-mail |
| settingsPage.licence | Licence | Licence | Лицензия |
| settingsPage.database | Database | Datubāze | База данных |
| settingsPage.jobsAndProduction | Jobs and production | Darbi un izgatavošana | Работы и производство |
| settingsPage.jobStages | Job stages | Darba posmi | Этапы работ |
| settingsPage.options | Options | Opcijas | Варианты |
| settingsPage.machines | Machines | Iekārtas | Машины |
| settingsPage.prices | Prices | Cenas |  |
| settingsPage.calendar | Calendar | Kalendārs | Календарь |
| settingsPage.clickToRename | Click to rename | Noklikšķiniet, lai pārdēvētu | Нажмите, чтобы переименовать |
| settingsPage.remove | Remove | Noņemt | Убрать |
| settingsPage.add | Add | Pievienot | Добавить |
| settingsPage.reset | Reset | Atiestatīt | Сбросить |
| settingsPage.isAlreadyInTheList | "{draft}" is already in the list. | „{draft}” jau ir sarakstā. | «{draft}» уже есть в списке. |
| settingsPage.changeColour | Change colour | Mainīt krāsu | Изменить цвет |
| settingsPage.customColour | Custom colour | Sava krāsa | Свой цвет |
| settingsPage.rename | Rename | Pārdēvēt | Переименовать |
| settingsPage.theLastStageCanTBe | The last stage can’t be deleted | Pēdējo posmu nevar dzēst | Последний этап нельзя удалить |
| settingsPage.also | also: | arī: | также: |
| settingsPage.job | €/job | €/darbs | €/работа |
| settingsPage.moveUpMatchedEarlier | Move up (matched earlier) | Pārvietot augstāk (salīdzina agrāk) | Переместить вверх (сопоставляется раньше) |
| settingsPage.moveDown | Move down | Pārvietot zemāk | Переместить вниз |
| settingsPage.colourForTheNewType | Colour for the new type | Jaunā veida krāsa | Цвет для нового вида |
| settingsPage.eGImplantBridge | e.g. Implant bridge | piem., Tilts uz implantiem | напр. Мост на имплантах |
| settingsPage.newStage | New stage… | Jauns posms… | Новый этап… |
| settingsPage.material | Material | Materiāls | Материал |
| settingsPage.priceSmall | Price small | Cena, mazs | Цена (малая) |
| settingsPage.priceLarge | Price large | Cena, liels | Цена, большой |
| settingsPage.noMaterialsAddThemUnderSettings | No materials. Add them under Settings → Options. | Nav materiālu. Pievienojiet tos sadaļā Iestatījumi → Opcijas. | Нет материалов. Добавьте их в Настройки → Опции. |
| settingsPage.costMaterialCost | Cost (material cost) | Izmaksas (materiāla izmaksas) | Себестоимость (стоимость материала) |
| settingsPage.default | Default | Noklusējums | По умолчанию |
| settingsPage.costOnMachine | Cost on machine | Izmaksas uz iekārtas | Себестоимость на аппарате |
| settingsPage.ifEmptyTheDefaultPriceIs | If empty, the default price is used. | Ja lauks ir tukšs, izmanto noklusējuma cenu. | Если пусто, используется цена по умолчанию. |
| settingsPage.costSmall | Cost small | Izmaksas, mazs | Себестоимость, малый |
| settingsPage.costLarge | Cost large | Izmaksas, liels | Себестоимость, большой |
| settingsPage.yourProfile | Your profile | Jūsu profils | Ваш профиль |
| settingsPage.saved | Saved | Saglabāts | Сохранено |
| settingsPage.nameShownAsNoteAuthor | Name shown as note author | Vārds, kas redzams kā piezīmes autors | Имя автора заметок |
| settingsPage.eGKevinTreial | e.g. Kevin Treial | piem., Jānis Bērziņš | напр. Kevin Treial |
| settingsPage.addedAsTheAuthorOfEvery | Added as the author of every patient note. Saved to your account. | Tiek pievienots kā katras pacienta piezīmes autors. Saglabāts jūsu kontā. | Добавляется как автор каждой заметки о пациенте. Сохраняется в вашей учётной записи. |
| settingsPage.username | Username | Lietotājvārds | Имя пользователя |
| settingsPage.role | Role | Loma | Роль |
| settingsPage.saving | Saving… | Saglabā… | Сохранение… |
| settingsPage.save | Save | Saglabāt | Сохранить |
| settingsPage.tooth | €/tooth | €/zobs | €/зуб |
| settingsPage.job2 | {perJob} € / job | {perJob} € / darbs | {perJob} € / работа |
| settingsPage.tooth2 | {perTooth} € / tooth | {perTooth} € / zobs | {perTooth} € / зуб |
| settingsPage.perJob | Per job | Par darbu | За работу |
| settingsPage.perTooth | Per tooth | Par zobu | За зуб |
| settingsPage.teethKind | Type | Veids |  |
| settingsPage.teethKindSub | How a new job asks for the teeth of this work. | Kā jauns darbs prasa zobus šim darbam. |  |
| settingsPage.kindSingle | Single tooth | Viens zobs |  |
| settingsPage.kindBridge | Bridge (2+ teeth) | Tilts (2+ zobi) |  |
| settingsPage.kindArch | Full arch | Viss zobu loks |  |
| settingsPage.kindNone | Per job (no teeth) | Par darbu (bez zobiem) |  |
| settingsPage.clientPrice | Client price | Klienta cena | Цена для клиента |
| settingsPage.fullPrice | Full price | Pilna cena | Полная цена |
| settingsPage.discountPrice | Discount price | Atlaides cena | Цена со скидкой |
| settingsPage.volumePrice | Volume price | Apjoma cena | Цена за объём |
| settingsPage.fromThisNumberOfTeethOn | From this number of teeth on, a different unit price applies — | Sākot ar šo zobu skaitu, tiek piemērota cita vienības cena — | Начиная с этого числа зубов действует другая цена за единицу — |
| settingsPage.toTheWholeJob | to the whole job | visam darbam | ко всей работе |
| settingsPage.notJustTheTeethAboveIt | , not just the teeth above it. | , ne tikai zobiem virs šī skaita. | , а не только к зубам сверх этого числа. |
| settingsPage.from | from | no | от |
| settingsPage.removeTier | Remove tier | Noņemt pakāpi | Удалить уровень |
| settingsPage.addVolumePrice | + Add volume price | + Pievienot apjoma cenu | + Добавить цену за объём |
| settingsPage.ourCost | Our cost | Mūsu izmaksas | Наша себестоимость |
| settingsPage.suppliesThisJobAlwaysNeeds | Supplies this job always needs. | Materiāli, kas šim darbam vajadzīgi vienmēr. | Материалы, которые всегда нужны для этой работы. |
| settingsPage.notAddedToTheClientPrice | Not added to the client price | Netiek pieskaitīts klienta cenai | Не добавляется к цене для клиента |
| settingsPage.takenOffTheMargin | — taken off the margin. | — tiek atskaitīts no maržas. | — вычитается из маржи. |
| settingsPage.screw | Screw | Skrūve | Винт |
| settingsPage.perJobPerTooth | Per job / per tooth | Par darbu / par zobu | За работу / за зуб |
| settingsPage.tooth3 | /tooth | /zobs | /зуб |
| settingsPage.job3 | /job | /darbs | /работа |
| settingsPage.addCost | + Add cost | + Pievienot izmaksas | + Добавить расход |
| settingsPage.image | Image: {pilt} | Attēls: {pilt} | Изображение: {pilt} |
| settingsPage.setImageFile | Set image file | Iestatīt attēla failu | Выбрать файл изображения |
| settingsPage.yourAccountHasNoClinic | Your account has no clinic. | Jūsu kontam nav klīnikas. |  |
| settingsPage.untilItDoesSettingsApplyOnly | Until it does, settings apply only on this computer and invoices and payroll can’t be saved. | Kamēr tās nav, iestatījumi darbojas tikai šajā datorā, un rēķinus un algas nevar saglabāt. | Пока этого нет, настройки действуют только на этом компьютере, а счета и зарплату сохранить нельзя. |
| settingsPage.signOutAndBackInThe |  Sign out and back in — the setup wizard will ask for the clinic’s details. |  Izejiet un piesakieties vēlreiz — iestatīšanas vednis prasīs klīnikas datus. |  Выйдите и войдите снова — мастер настройки спросит данные клиники. |
| settingsPage.askTheOwnerToAddYou |  Ask the owner to add you to the clinic (Team). |  Palūdziet īpašniekam pievienot jūs klīnikai (Komanda). |  Попросите владельца добавить вас в клинику (Команда). |
| settingsPage.theClinicExistsButItsDetails | The clinic exists, but its details could not be loaded. Settings keep syncing. If this keeps happening, contact Wivo support. | Klīnika pastāv, bet tās datus neizdevās ielādēt. Iestatījumi turpina sinhronizēties. Ja tas atkārtojas, sazinieties ar Wivo atbalstu. | Клиника существует, но её данные не удалось загрузить. Настройки продолжают синхронизироваться. Если это повторяется, обратитесь в поддержку Wivo. |
| settingsPage.loadingClinicSettings | Loading clinic settings… | Ielādē klīnikas iestatījumus… | Загрузка настроек клиники… |
| settingsPage.changesStayOnThisComputerOnly | Changes stay on this computer only: {reason}. | Izmaiņas paliek tikai šajā datorā: {reason}. | Изменения остаются только на этом компьютере: {reason}. |
| settingsPage.theseSettingsApplyToTheWhole | `({ when }: Params) => `These settings apply to the whole clinic and reach the other computers straight away.${when ? ` Last changed ${when}.` : ''}`` | `({ when }: Params) => `Šie iestatījumi attiecas uz visu klīniku un uzreiz nonāk pārējos datoros.${when ? ` Pēdējoreiz mainīts ${when}.` : ''}`` | `({ when }: Params) => `Эти настройки действуют для всей клиники и сразу доходят до других компьютеров.${when ? ` Последнее изменение: ${when}.` : ''}`` |
| settingsPage.theseAreTheClinicSShared | `({ when }: Params) => `These are the clinic’s shared settings — the owner can change them.${when ? ` Last changed ${when}.` : ''}`` | `({ when }: Params) => `Šie ir klīnikas kopīgie iestatījumi — tos var mainīt īpašnieks.${when ? ` Pēdējoreiz mainīts ${when}.` : ''}`` | `({ when }: Params) => `Это общие настройки клиники — изменить их может владелец.${when ? ` Последнее изменение: ${when}.` : ''}`` |
| settingsPage.noClinicSettingsApplyOnlyOn | No clinic — settings apply only on this computer. | Nav klīnikas — iestatījumi darbojas tikai šajā datorā. | Нет клиники — настройки действуют только на этом компьютере. |
| settingsPage.savingFailed | Saving failed | Saglabāt neizdevās | Не удалось сохранить |
| settingsPage.clinicDetails | Clinic details | Klīnikas dati | Данные клиники |
| settingsPage.onlyTheClinicOwnerCanChange | Only the clinic owner can change these details. | Šos datus var mainīt tikai klīnikas īpašnieks. | Только владелец клиники может изменить эти данные. |
| settingsPage.clinicName | Clinic name | Klīnikas nosaukums | Название клиники |
| settingsPage.name | Name | Nosaukums | Название |
| settingsPage.address | Address | Adrese | Адрес |
| settingsPage.streetNumber | Street, number | Iela, numurs | Улица, дом |
| settingsPage.city | City | Pilsēta | Город |
| settingsPage.postcode | Postcode | Pasta indekss | Почтовый индекс |
| settingsPage.phone | Phone | Tālrunis | Телефон |
| settingsPage.infoClinicCom | info@clinic.com | info@klinika.lv | info@clinic.com |
| settingsPage.registryCode | Registry code | Reģistrācijas numurs | Регистрационный код |
| settingsPage.vATNumber | VAT number | PVN numurs | Номер плательщика НДС |
| settingsPage.bank | Bank | Banka | Банк |
| settingsPage.websiteID | Website ID | Vietnes ID | ID для сайта |
| settingsPage.aShortNameTheWebsiteUses | A short name the website uses to ask for this clinic’s price list. Left empty, there is no public booking. Letters, numbers and hyphens only — the spelling is corrected automatically. | Īss nosaukums, ar kuru tīmekļa vietne pieprasa šīs klīnikas cenrādi. Ja lauks ir tukšs, publiskas pierakstīšanās nav. Tikai burti, cipari un defises — rakstība tiek labota automātiski. | Короткое имя, по которому сайт запрашивает прайс-лист этой клиники. Если пусто, публичной записи нет. Только буквы, цифры и дефисы — написание исправляется автоматически. |
| settingsPage.settings | Settings | Iestatījumi |  |
| settingsPage.manageYourWorkshopSDetailsPreferences | Manage your workshop’s details, preferences and system settings. | Pārvaldiet savas darbnīcas datus, preferences un sistēmas iestatījumus. | Управляйте данными, предпочтениями и системными настройками вашей лаборатории. |
| settingsPage.workingDayAndTimelines | Working day and timelines | Darba diena un laika joslas | Рабочий день и временные шкалы |
| settingsPage.weekViewStart | Week view start | Nedēļas skata sākums | Начало недельного вида |
| settingsPage.theFirstHourOfTheVertical | The first hour of the vertical week grid. | Vertikālā nedēļas režģa pirmā stunda. | Первый час вертикальной сетки недели. |
| settingsPage.weekViewEnd | Week view end | Nedēļas skata beigas | Конец недельного вида |
| settingsPage.visitsOutsideTheRangeArePushed | Visits outside the range are pushed to the edge, not hidden. | Vizītes ārpus šī diapazona tiek pabīdītas līdz malai, nevis paslēptas. | Визиты вне диапазона сдвигаются к краю, а не скрываются. |
| settingsPage.timelineStart | Timeline start | Laika joslas sākums | Начало временной шкалы |
| settingsPage.theHorizontalTrackInOverviewAnd | The horizontal track in Overview and the Combined view. | Horizontālā josla skatā Pārskats un apvienotajā skatā. | Горизонтальная шкала в Обзоре и в Комбинированном виде. |
| settingsPage.timelineEnd | Timeline end | Laika joslas beigas | Конец временной шкалы |
| settingsPage.dragStep | Drag step | Vilkšanas solis | Шаг перетаскивания |
| settingsPage.whenYouDragAVisitIn | When you drag a visit in the week view, its start time snaps to this step. | Kad nedēļas skatā velkat vizīti, tās sākuma laiks pielāgojas šim solim. | Когда вы перетаскиваете визит в недельном виде, время его начала привязывается к этому шагу. |
| settingsPage.defaultVisitLength | Default visit length | Noklusējuma vizītes ilgums | Длительность визита по умолчанию |
| settingsPage.mode | Mode | Režīms | Режим |
| settingsPage.whichSideOfTheAppIs | Which side of the app is in use. Turning a side off deletes nothing — the rows stay in the database and come back when you turn it on again. | Kura lietotnes daļa tiek izmantota. Izslēdzot daļu, nekas netiek dzēsts — ieraksti paliek datubāzē un atgriežas, kad to atkal ieslēdzat. | Какая часть приложения используется. Выключение части ничего не удаляет — строки остаются в базе данных и возвращаются, когда вы снова её включите. |
| settingsPage.theClinicalSide | The clinical side | Klīniskā daļa | Клиническая часть |
| settingsPage.patientRecordTreatmentChartVisitsIs | (patient record, treatment chart, visits) is off by default: health data is a special category under GDPR, and there is no point collecting it if it isn’t needed. | (pacienta karte, ārstēšanas shēma, vizītes) pēc noklusējuma ir izslēgta: veselības dati saskaņā ar VDAR ir īpaša kategorija, un nav jēgas tos vākt, ja tie nav vajadzīgi. | (карта пациента, карта лечения, визиты) по умолчанию выключена: данные о здоровье — особая категория по GDPR, и нет смысла их собирать, если они не нужны. |
| settingsPage.labJobsBoardClientsInvoices | lab: jobs, board, clients, invoices. | laboratorija: darbi, dēlis, klienti, rēķini. | лаборатория: работы, доска, клиенты, счета. |
| settingsPage.clinicPatientsVisitsInvoices | clinic: patients, visits, invoices. | klīnika: pacienti, vizītes, rēķini. | клиника: пациенты, визиты, счета. |
| settingsPage.bothAClinicWithItsOwn | both: a clinic with its own lab. | abi: klīnika ar savu laboratoriju. | оба: клиника со своей лабораторией. |
| settingsPage.autoReference | Fill in the client reference automatically | Automātiski aizpildīt klienta atsauci |  |
| settingsPage.autoReferenceHelp | When you choose a client for a new job, Wivo fills in a reference such as TF-DE-261127-001: the client's initials, your clinic's, the date and a number. Orders from Wivo Network get the same. You can always write your own. | Kad jaunam darbam izvēlaties klientu, Wivo aizpilda atsauci, piemēram, TF-DE-261127-001: klienta iniciāļi, jūsu klīnikas iniciāļi, datums un numurs. Pasūtījumi no Wivo Network saņem tādu pašu. Vienmēr varat ierakstīt savu. |  |
| settingsPage.thePatientPriceListIsFor | The patient price list is for the website and needs the clinical side. Turn it on under Settings → Calendar → Mode (WivoDental or WivoX). | Pacientu cenrādis ir paredzēts tīmekļa vietnei, un tam vajadzīga klīniskā daļa. Ieslēdziet to sadaļā Iestatījumi → Kalendārs → Režīms (WivoDental vai WivoX). | Прайс-лист для пациентов предназначен для сайта и требует клинической части. Включите её в Настройки → Календарь → Режим (WivoDental или WivoX). |
| settingsPage.theme | Theme | Tēma |  |
| settingsPage.textSize | Text size | Teksta izmērs | Размер текста |
| settingsPage.scalesTheWholeInterfaceEvenlyText | Scales the whole interface evenly — text, icons and spacing grow together, so the layout doesn’t break. Applies straight away and is remembered. | Vienmērīgi mērogo visu saskarni — teksts, ikonas un atstarpes palielinās kopā, tāpēc izkārtojums nesabojājas. Darbojas uzreiz un tiek atcerēts. | Равномерно масштабирует весь интерфейс — текст, значки и отступы растут вместе, поэтому макет не ломается. Применяется сразу и запоминается. |
| settingsPage.panelDirection | Panel direction | Paneļa virziens | Направление панели |
| settingsPage.howTheJobAndVisitDetail | How the job and visit detail view opens. | Kā atveras darba un vizītes detalizētais skats. | Как открывается подробный вид работы и визита. |
| settingsPage.fullScreen | Full screen | Pilnekrāna | Во весь экран |
| settingsPage.toothChartInTheMiddleDetails | Tooth chart in the middle, details around it | Zobu shēma vidū, detaļas ap to | Зубная карта в центре, данные вокруг |
| settingsPage.sidePanel | Side panel | Sānu panelis | Боковая панель |
| settingsPage.opensFromTheRight | Opens from the right | Atveras no labās puses | Открывается справа |
| settingsPage.bottomPanel | Bottom panel | Apakšējais panelis | Нижняя панель |
| settingsPage.opensFromTheBottom | Opens from the bottom | Atveras no apakšas | Открывается снизу |
| settingsPage.theClinicSDetailsHaveNot | The clinic’s details have not loaded. Invoices need the clinic’s name, registry code and IBAN, so this has to be sorted out before the first invoice. | Klīnikas dati nav ielādēti. Rēķiniem vajadzīgs klīnikas nosaukums, reģistrācijas numurs un IBAN, tāpēc tas jāatrisina pirms pirmā rēķina. | Данные клиники не загрузились. Для счетов нужны название клиники, регистрационный код и IBAN, поэтому это нужно решить до первого счёта. |
| settingsPage.defaultMachine | Default machine | Noklusējuma iekārta | Аппарат по умолчанию |
| settingsPage.noMachinesAdded | No machines added. | Nav pievienotu iekārtu. | Аппараты не добавлены. |
| settingsPage.clear | Clear | Notīrīt | Очистить |
| settingsPage.theseButtonsSitUnderTheMachine | These buttons sit under the “Machine” field on the job form. Renaming one doesn’t change jobs already saved — they keep the old name. | Šīs pogas atrodas zem lauka „Iekārta” darba formā. Pārdēvējot pogu, jau saglabātie darbi nemainās — tie patur veco nosaukumu. | Эти кнопки находятся под полем «Аппарат» в форме работы. Переименование не меняет уже сохранённые работы — у них остаётся старое название. |
| settingsPage.eGPro95S | e.g. Pro 95S | piem., Pro 95S | напр. Pro 95S |
| settingsPage.noMachinesTheJobFormShows | No machines. The job form shows no buttons. | Nav iekārtu. Darba formā nav pogu. | Нет аппаратов. В форме работы нет кнопок. |
| settingsPage.capsuleMachines | Capsule machines | Kapsulu iekārtas | Капсульные аппараты |
| settingsPage.markTheMachinesThatPrintFrom | Mark the machines that print from capsules. For those, the job form asks how many capsules were used, and a finished job must have the answer — two teeth on one capsule cost one capsule, which a per-tooth price can’t tell. Unmarked machines ask nothing and block nothing. | Atzīmējiet iekārtas, kas drukā no kapsulām. Tām darba forma jautā, cik kapsulu izmantots, un pabeigtam darbam jābūt atbildei — divi zobi no vienas kapsulas izmaksā vienu kapsulu, ko cena par zobu nevar parādīt. Neatzīmētas iekārtas neko nejautā un neko nebloķē. | Отметьте аппараты, которые печатают из капсул. Для них форма работы спрашивает, сколько капсул использовано, и у готовой работы ответ обязателен — два зуба из одной капсулы стоят одну капсулу, а цена за зуб этого не учитывает. Неотмеченные аппараты ничего не спрашивают и ничего не блокируют. |
| settingsPage.noneMarkedTheCapsuleCountIs | None marked — the capsule count is never asked for. | Neviena nav atzīmēta — kapsulu skaitu nekad neprasa. | Ничего не отмечено — количество капсул никогда не спрашивается. |
| settingsPage.materials | Materials | Materiāli | Материалы |
| settingsPage.buttonsOnTheJobAndRevision | Buttons on the job and revision forms. Every new material automatically gets a row in the price table (Prices → Price by material). | Pogas darba un pārtaisījuma formās. Katrs jauns materiāls automātiski iegūst rindu cenu tabulā (Cenas → Cena pēc materiāla). | Кнопки в формах работы и переделки. Каждый новый материал автоматически получает строку в таблице цен (Цены → Цена по материалу). |
| settingsPage.eGZirconiaA2 | e.g. Zirconia A2 | piem., Cirkonijs A2 | напр. Цирконий A2 |
| settingsPage.noMaterialsYouCanStillType | No materials. You can still type any material on the job form. | Nav materiālu. Darba formā joprojām varat ierakstīt jebkuru materiālu. | Нет материалов. В форме работы всё равно можно ввести любой материал. |
| settingsPage.workTypes | Work types | Darba veidi | Виды работ |
| settingsPage.suggestionsUnderTheJobFieldOn | Suggestions under the “Job” field on the job form. The field itself stays free text — adding types here doesn’t limit what can be typed there. | Ieteikumi zem lauka „Darbs” darba formā. Pats lauks paliek brīvs teksts — veidu pievienošana šeit neierobežo, ko tajā var ierakstīt. | Подсказки под полем «Работа» в форме работы. Само поле остаётся свободным текстом — добавленные здесь виды не ограничивают, что в нём можно ввести. |
| settingsPage.colour | Colour | Krāsa | Цвет |
| settingsPage.isTheOneTheCalendarUses | is the one the calendar uses to fill the card and in the legend. The order is also the matching order: a job named “Implantkroon” must be above “Kroon”, or it ends up in the crown colour. | ir tā, ar kuru kalendārs aizpilda kartīti un leģendu. Secība ir arī salīdzināšanas secība: darbam ar nosaukumu „Kronītis uz implanta” jābūt virs „Kronītis”, citādi tas iegūs kronīša krāsu. | — тот, которым календарь заливает карточку и который показан в легенде. Порядок — это и порядок сопоставления: работа «Коронка на импланте» должна стоять выше «Коронка», иначе она получит цвет коронки. |
| settingsPage.noWorkTypesAllJobsAre | No work types. All jobs are the same colour in the calendar. | Nav darba veidu. Kalendārā visi darbi ir vienā krāsā. | Нет видов работ. Все работы в календаре одного цвета. |
| settingsPage.visitTypes | Visit types | Vizīšu veidi | Типы визитов |
| settingsPage.whyThePatientIsComingCheck | Why the patient is coming — check-up, impression, filling. Chosen on the visit form; a type is not required. | Kāpēc pacients nāk — pārbaude, nospiedums, plomba. To izvēlas vizītes formā; veids nav obligāts. | Зачем приходит пациент — осмотр, слепок, пломба. Выбирается в форме визита; тип не обязателен. |
| settingsPage.fillsTheVisitCardInThe | fills the visit card in the calendar and on the overview timeline. The visit’s | aizpilda vizītes kartīti kalendārā un pārskata laika joslā. Vizītes | заливает карточку визита в календаре и на временной шкале обзора. Край карточки окрашивает |
| settingsPage.status | status | statuss | статус |
| settingsPage.plannedArrivedCancelledColoursTheCard | (planned, arrived, cancelled…) colours the card’s edge — they are two different things and both stay visible. A visit with no type is grey. | (plānota, ieradās, atcelta…) iekrāso kartītes malu — tās ir divas dažādas lietas, un abas paliek redzamas. Vizīte bez veida ir pelēka. | визита (запланирован, пришёл, отменён…) — это две разные вещи, и обе остаются видны. Визит без типа — серый. |
| settingsPage.noVisitTypesAllVisitsAre | No visit types. All visits are grey. | Nav vizīšu veidu. Visas vizītes ir pelēkas. | Нет типов визитов. Все визиты серые. |
| settingsPage.restoreDefaultTypes | Restore default types | Atjaunot noklusējuma veidus | Восстановить типы по умолчанию |
| settingsPage.renamingATypeDoesnTChange | Renaming a type doesn’t change visits already saved — they keep the old name and turn grey. Editing the list never rewrites a saved record. | Pārdēvējot veidu, jau saglabātās vizītes nemainās — tās patur veco nosaukumu un kļūst pelēkas. Saraksta labošana nekad nepārraksta saglabātu ierakstu. | Переименование типа не меняет уже сохранённые визиты — у них остаётся старое название, и они становятся серыми. Изменение списка никогда не переписывает сохранённую запись. |
| settingsPage.resetToDefaults | Reset to defaults | Atjaunot noklusējumus | Вернуть значения по умолчанию |
| settingsPage.clientPrices | Client prices | Klientu cenas | Цены для клиентов |
| settingsPage.whatTheClientPaysTheWork | What the client pays. The work type price comes first; the rest here are its fallbacks and multipliers, which apply when the type has no price or the job is a rush job. | Ko maksā klients. Vispirms tiek ņemta darba veida cena; pārējais šeit ir tās rezerves vērtības un reizinātāji, kas darbojas, ja veidam nav cenas vai darbs ir steidzams. | Что платит клиент. Сначала берётся цена вида работы; остальное здесь — запасные варианты и множители, которые действуют, когда у вида нет цены или работа срочная. |
| settingsPage.jobPrices | Job prices | Darbu cenas | Цены работ |
| settingsPage.eachWorkTypeIsPricedEither | Each work type is priced either | Katram darba veidam cenu nosaka vai nu | Каждый вид работы оценивается либо |
| settingsPage.perJob2 | per job | par darbu | за работу |
| settingsPage.or | or | vai | либо |
| settingsPage.perTooth2 | per tooth | par zobu | за зуб |
| settingsPage.bridgesAndDesignArePerTooth | — bridges and design are per tooth, because their cost depends on the span. The discount price can be chosen on the job form instead of the full price. An empty price means “price by material and teeth”. | — tiltiem un dizainam cena ir par zobu, jo to izmaksas atkarīgas no garuma. Darba formā pilnās cenas vietā var izvēlēties atlaides cenu. Tukša cena nozīmē „cena pēc materiāla un zobiem”. | — мосты и дизайн считаются за зуб, потому что их стоимость зависит от протяжённости. В форме работы вместо полной цены можно выбрать цену со скидкой. Пустая цена означает «цена по материалу и зубам». |
| settingsPage.theListIsTheSameAs | The list is the same as | Saraksts ir tas pats, kas | Список тот же, что и в |
| settingsPage.optionsWorkTypes | Options → Work types | Opcijas → Darba veidi | Опции → Виды работ |
| settingsPage.addAndRemoveTypesThereImages | — add and remove types there. Images go in the folder | — veidus pievienojiet un noņemiet tur. Attēli jāievieto mapē | — добавляйте и удаляйте виды там. Изображения кладутся в папку |
| settingsPage.fileNameTheTypeNameIn | file name = the type name in lower case (e.g. | faila nosaukums = veida nosaukums mazajiem burtiem (piem., | имя файла = название вида строчными буквами (напр. |
| settingsPage.seeTheFolderSREADME | See the folder’s README. | Skatiet mapes README. | См. README в папке. |
| settingsPage.noWorkTypesAddThemUnder | No work types. Add them under Options → Work types. | Nav darba veidu. Pievienojiet tos sadaļā Opcijas → Darba veidi. | Нет видов работ. Добавьте их в Опции → Виды работ. |
| settingsPage.automaticPricing | Automatic pricing | Automātiska cenu noteikšana | Автоматический расчёт цены |
| settingsPage.defaultPricePerTooth | Default price per tooth | Noklusējuma cena par zobu | Цена за зуб по умолчанию |
| settingsPage.usedWhenTheMaterialHasNo | Used when the material has no price set. | Izmanto, ja materiālam nav noteiktas cenas. | Используется, когда у материала не задана цена. |
| settingsPage.revisionPricePerTooth | Revision price per tooth | Pārtaisījuma cena par zobu | Цена переделки за зуб |
| settingsPage.aNewRevisionIsPricedFrom | A new revision is priced from this. | Pēc šīs cenas nosaka jauna pārtaisījuma cenu. | Новая переделка оценивается по этой цене. |
| settingsPage.rushMultiplier | Rush multiplier | Steidzamības reizinātājs | Множитель срочности |
| settingsPage.forARushJobTheCalculated | For a rush job the calculated price is multiplied by this. This is the CLIENT price — how much of it reaches pay is set for each person on the Payroll page. | Steidzamam darbam aprēķināto cenu reizina ar šo skaitli. Šī ir KLIENTA cena — cik no tās nonāk samaksā, katram cilvēkam nosaka lapā Algas. | Для срочной работы рассчитанная цена умножается на это число. Это цена для КЛИЕНТА — какая её часть идёт в оплату, задаётся для каждого человека на странице «Зарплата». |
| settingsPage.modelPrice | Model price | Modeļa cena | Цена модели |
| settingsPage.addedToThePriceWhenModel | Added to the price when Model is ticked next to Rush on the job. This is the CLIENT price — the technician’s pay for a model is a separate pay rule (For what → Model). | Pieskaita cenai, ja darbā blakus Steidzams ir atzīmēts Modelis. Šī ir KLIENTA cena — zobu tehniķa samaksa par modeli ir atsevišķs samaksas noteikums (Par ko → Modelis). | Добавляется к цене, когда в работе рядом со «Срочно» отмечена «Модель». Это цена для КЛИЕНТА — оплата техника за модель задаётся отдельным правилом оплаты (За что → Модель). |
| settingsPage.vATRate | VAT rate | PVN likme | Ставка НДС |
| settingsPage.theDefaultRateForANew | The default rate for a new invoice. 0 = no VAT added. Check which rate applies to your services — each invoice saves its own rate, so changing it later doesn’t recalculate old invoices. | Noklusējuma likme jaunam rēķinam. 0 = PVN netiek pieskaitīts. Pārbaudiet, kura likme attiecas uz jūsu pakalpojumiem — katrs rēķins saglabā savu likmi, tāpēc, vēlāk to mainot, vecie rēķini netiek pārrēķināti. | Ставка по умолчанию для нового счёта. 0 = НДС не добавляется. Проверьте, какая ставка применяется к вашим услугам — каждый счёт сохраняет свою ставку, поэтому её изменение позже не пересчитывает старые счета. |
| settingsPage.paymentTerms | Payment terms | Apmaksas termiņš | Срок оплаты |
| settingsPage.d | d | d | дн. |
| settingsPage.daysFromTheInvoiceDateTo | Days from the invoice date to the due date. | Dienas no rēķina datuma līdz apmaksas termiņam. | Дней от даты счёта до срока оплаты. |
| settingsPage.employerTaxes | Employer taxes | Darba devēja nodokļi | Налоги работодателя |
| settingsPage.addedToGrossPayToShow | Added to gross pay to show the real cost of labour. In Estonia this is social tax + the employer’s unemployment insurance — check the current rate yourself, the app doesn’t suggest one. | Pieskaita bruto algai, lai parādītu reālās darbaspēka izmaksas. Igaunijā tas ir sociālais nodoklis + darba devēja bezdarba apdrošināšana — pašreizējo likmi pārbaudiet paši, lietotne to nenosaka. | Добавляются к брутто-зарплате, чтобы показать реальную стоимость труда. В Эстонии это социальный налог + страхование от безработицы со стороны работодателя — проверьте текущую ставку сами, приложение её не подсказывает. |
| settingsPage.incomeTax | Income tax | Ienākuma nodoklis | Подоходный налог |
| settingsPage.incomeTaxWithheldFromTheEmployee | Income tax withheld from the employee. Needed only when someone’s pay is entered as net. Estonia 2026: 22%. | No darbinieka ieturētais ienākuma nodoklis. Vajadzīgs tikai tad, ja kāda alga ievadīta kā neto. Igaunijā 2026: 22%. | Подоходный налог, удерживаемый с работника. Нужен, только если чья-то оплата введена как нетто. Эстония 2026: 22%. |
| settingsPage.taxFreeAllowance | Tax-free allowance | Neapliekamais minimums | Необлагаемый минимум |
| settingsPage.month | €/month | €/mēnesis | €/месяц |
| settingsPage.theClinicDefaultItCanBe | The clinic default. It can be overridden for each person — e.g. 0 if the allowance is used with another employer. Estonia 2026: 700 €. | Klīnikas noklusējums. To var mainīt katram cilvēkam atsevišķi — piem., 0, ja neapliekamais minimums tiek izmantots pie cita darba devēja. Igaunijā 2026: 700 €. | Значение клиники по умолчанию. Его можно изменить для каждого человека — напр. 0, если минимум используется у другого работодателя. Эстония 2026: 700 €. |
| settingsPage.employeeUnemploymentInsurance | Employee unemployment insurance | Darbinieka bezdarba apdrošināšana | Страхование от безработицы работника |
| settingsPage.theShareWithheldFromGrossPay | The share withheld from gross pay. Estonia 2026: 1.6%. The employer’s own 0.8% is included in “Employer taxes” above. | Daļa, ko ietur no bruto algas. Igaunijā 2026: 1,6%. Darba devēja paša 0,8% ir iekļauti augstāk sadaļā „Darba devēja nodokļi”. | Доля, удерживаемая из брутто-зарплаты. Эстония 2026: 1,6%. Собственные 0,8% работодателя включены в «Налоги работодателя» выше. |
| settingsPage.fundedPensionIIPillar | Funded pension (II pillar) | Fondētā pensija (2. līmenis) | Накопительная пенсия (II ступень) |
| settingsPage.theDefaultRateItIsEach | The default rate. It is each person’s own choice (2/4/6% or none) — a given person’s rate is under Payroll → their card → Tax profile. | Noklusējuma likme. Katrs cilvēks to izvēlas pats (2/4/6% vai nemaz) — konkrēta cilvēka likme ir sadaļā Algas → viņa kartīte → Nodokļu profils. | Ставка по умолчанию. Это личный выбор каждого (2/4/6% или ничего) — ставка конкретного человека находится в Зарплата → его карточка → Налоговый профиль. |
| settingsPage.designPriceJob | Design price (€/job) | Dizaina cena (€/darbs) | Цена дизайна (€/работа) |
| settingsPage.addToAJobWhenThe | Add to a job when the design was done by a third party, or as a cost you add yourself. | Pievienojiet darbam, ja dizainu veica trešā puse, vai kā izmaksas, ko pievienojat paši. | Добавляется к работе, если дизайн сделала третья сторона, или как расход, который вы добавляете сами. |
| settingsPage.priceByMaterial | Price by material | Cena pēc materiāla | Цена по материалу |
| settingsPage.smallToothPositions15Incisors | Small tooth = positions 1–5 (incisors, canine, premolars). | Mazs zobs = pozīcijas 1–5 (priekšzobi, ilknis, premolāri). | Малый зуб = позиции 1–5 (резцы, клык, премоляры). |
| settingsPage.largeToothPositions68Molars | Large tooth = positions 6–8 (molars). | Liels zobs = pozīcijas 6–8 (molāri). | Большой зуб = позиции 6–8 (моляры). |
| settingsPage.cost | Cost | Izmaksas | Себестоимость |
| settingsPage.isWhatTheMaterialCostsYou | is what the material costs you. It is never added to an invoice — it is used to work out the margin under Statistics → Finance. Empty means “unknown”, not “free”. | ir tas, cik materiāls maksā jums. Tās nekad netiek pievienotas rēķinam — tās izmanto, lai aprēķinātu maržu sadaļā Statistika → Finanses. Tukšs nozīmē „nezināms”, nevis „bez maksas”. | — это сколько материал стоит вам. Она никогда не добавляется в счёт — по ней рассчитывается маржа в Статистика → Финансы. Пусто означает «неизвестно», а не «бесплатно». |
| settingsPage.extraServicesPriceListOptions | Extra services (price list options) | Papildu pakalpojumi (cenrāža opcijas) | Дополнительные услуги (опции прайс-листа) |
| settingsPage.servicesThatCanBeAddedTo | Services that can be added to a job (e.g. build-up, temporary crown, wax-up). They appear as buttons on the job form. | Pakalpojumi, ko var pievienot darbam (piem., uzbūve, pagaidu kronītis, vaska modelis). Tie parādās kā pogas darba formā. | Услуги, которые можно добавить к работе (напр. восстановление культи, временная коронка, восковое моделирование). Они появляются кнопками в форме работы. |
| settingsPage.serviceName | Service name | Pakalpojuma nosaukums | Название услуги |
| settingsPage.addService | + Add service | + Pievienot pakalpojumu | + Добавить услугу |
| settingsPage.automaticPricingExample | Automatic pricing example: | Automātiskas cenu noteikšanas piemērs: | Пример автоматического расчёта цены: |
| settingsPage.onXTough2Small45Large | OnX Tough 2 (small 45€, large 60€) + 3 small + 1 large tooth + design 20€ | OnX Tough 2 (mazs 45€, liels 60€) + 3 mazi + 1 liels zobs + dizains 20€ | OnX Tough 2 (малый 45€, большой 60€) + 3 малых + 1 большой зуб + дизайн 20€ |
| settingsPage.clinicCosts | Clinic costs | Klīnikas izmaksas | Расходы клиники |
| settingsPage.whatTheWorkCostsUsNone | What the work costs us. None of these numbers reach the client’s invoice — they are taken off the margin so Finance shows profit, not turnover. | Cik darbs izmaksā mums. Neviens no šiem skaitļiem nenonāk klienta rēķinā — tos atskaita no maržas, lai Finanses rādītu peļņu, nevis apgrozījumu. | Сколько работа стоит нам. Ни одно из этих чисел не попадает в счёт клиента — они вычитаются из маржи, чтобы Финансы показывали прибыль, а не оборот. |
| settingsPage.overheads | Overheads | Pieskaitāmās izmaksas | Накладные расходы |
| settingsPage.rentLeasesSoftwarePhoneFoodCosts | Rent, leases, software, phone, food — costs that apply whether or not any jobs were done that month. Without them Finance shows margin, not profit. For each cost you can choose how often it falls due; everything is converted to a month and spread over the period by days, so a shorter view doesn’t show a whole month’s rent. | Īre, līzingi, programmatūra, tālrunis, ēdiens — izmaksas, kas rodas neatkarīgi no tā, vai tajā mēnesī tika veikti darbi. Bez tām Finanses rāda maržu, nevis peļņu. Katrām izmaksām varat izvēlēties, cik bieži tās jāmaksā; viss tiek pārrēķināts uz mēnesi un sadalīts pa perioda dienām, tāpēc īsākā skatā nav redzama visa mēneša īre. | Аренда, лизинг, программы, телефон, еда — расходы, которые есть независимо от того, были ли в этом месяце работы. Без них Финансы показывают маржу, а не прибыль. Для каждого расхода можно выбрать, как часто он наступает; всё пересчитывается в месяц и распределяется по периоду по дням, поэтому более короткий период не показывает аренду за целый месяц. |
| settingsPage.eGRent | e.g. Rent | piem., Īre | напр. Аренда |
| settingsPage.workingDay | /working day | /darba diena | /рабочий день |
| settingsPage.week | /week | /nedēļa | /неделя |
| settingsPage.month2 | /month | /mēnesis | /месяц |
| settingsPage.year | /year | /gads | /год |
| settingsPage.workingDaysPerWeek | Working days per week | Darba dienas nedēļā | Рабочих дней в неделю |
| settingsPage.onlyForWorkingDayRowsDays | Only for /working day rows — {value} days a month. Nobody buys lunch on a Sunday, so it isn’t spread over calendar days. | Tikai rindām /darba diena — {value} dienas mēnesī. Svētdienā neviens nepērk pusdienas, tāpēc tās netiek sadalītas pa kalendāra dienām. | Только для строк «/рабочий день» — {value} дн. в месяц. В воскресенье обед никто не покупает, поэтому это не распределяется по календарным дням. |
| settingsPage.addOverhead | Add overhead | Pievienot pieskaitāmās izmaksas | Добавить накладной расход |
| settingsPage.total | Total | Kopā | Итого |
| settingsPage.aMonth | a month | mēnesī | в месяц |
| settingsPage.allConvertedToAMonth |  · all converted to a month |  · viss pārrēķināts uz mēnesi |  · всё пересчитано в месяц |
| settingsPage.fixedCostsPerJob | Fixed costs per job | Fiksētās izmaksas par darbu | Фиксированные расходы на работу |
| settingsPage.addedAutomaticallyToEveryJobS | Added automatically to every job’s costs. Gloves, visors, disinfection and other small costs that come with every patient. | Automātiski pieskaita katra darba izmaksām. Cimdi, sejsargi, dezinfekcija un citas sīkas izmaksas, kas rodas ar katru pacientu. | Автоматически добавляются к расходам каждой работы. Перчатки, щитки, дезинфекция и другие мелкие расходы, которые сопровождают каждого пациента. |
| settingsPage.costName | Cost name | Izmaksu nosaukums | Название расхода |
| settingsPage.total2 | Total: | Kopā: | Итого: |
| settingsPage.job4 | / job | / darbs | / работа |
| settingsPage.workflow | Workflow | Darba plūsma | Рабочий процесс |
| settingsPage.addRemoveOrRenamePipelineStages | Add, remove or rename pipeline stages. The last stage is always the “done” stage and can’t be deleted. | Pievienojiet, noņemiet vai pārdēvējiet darba plūsmas posmus. Pēdējais posms vienmēr ir posms „gatavs”, un to nevar dzēst. | Добавляйте, удаляйте или переименовывайте этапы процесса. Последний этап всегда «готово», и его нельзя удалить. |
| settingsPage.employerContributions | Employer contributions | Darba devēja iemaksas | Взносы работодателя |
| settingsPage.employerContributionsHint | The employer's share of social insurance, in %. It is added to gross pay to show the real cost of labour in Payroll and Statistics. Check the current rate yourself: the app doesn't suggest one. | Darba devēja sociālās apdrošināšanas daļa, %. To pieskaita bruto algai, lai sadaļās Algas un Statistika parādītu reālās darbaspēka izmaksas. Pašreizējo likmi pārbaudiet paši: lietotne to nenosaka. | Доля работодателя в социальном страховании, в %. Добавляется к брутто-зарплате, чтобы показать реальную стоимость труда в Зарплате и Статистике. Проверьте текущую ставку сами: приложение её не подсказывает. |
| settingsPage.invoices | Invoices | Rēķini |  |
| settingsPage.vatAndTermsLink | VAT rate and payment terms → Invoices | PVN likme un apmaksas termiņš → Rēķini |  |
| settingsPage.networkClients | Wivo Network clients | Wivo Network klienti |  |
| settingsPage.availableToClients | Available to clients | Pieejams klientiem |  |
| settingsPage.priceShownToClients | Price shown to clients | Klientiem redzamā cena |  |
| settingsPage.clientPriceExact | Exact | Precīza |  |
| settingsPage.clientPriceFrom | From | No |  |
| settingsPage.clientPriceRequest | On request | Pēc pieprasījuma |  |
| settingsPage.clientPriceHint | Only to clients you let see prices, each with its own discount or price. On request: you send a price, the client approves it first. | Tikai klientiem, kuriem ļaujat redzēt cenas, katram ar savu atlaidi vai cenu. Pēc pieprasījuma: jūs nosūtāt cenu, un klients to vispirms apstiprina. |  |
| settingsPage.receivedReminderDays | Ask "Did your order arrive?" after | Jautāt „Vai jūsu pasūtījums pienāca?” pēc |  |
| settingsPage.receivedReminderDaysHelp | Days after Sent without Received. Then whoever ordered it is asked once, and the Orders page shows "Not confirmed". | Dienas pēc statusa Nosūtīts bez statusa Saņemts. Tad pasūtītājam vienreiz pajautā, un lapā Pasūtījumi redzams „Nav apstiprināts”. |  |
| settingsPage.daysSuffix | days | dienām |  |
| settingsPage.lvTaxTitle | Payroll taxes: Latvia {year} | Algas nodokļi: Latvija {year} |  |
| settingsPage.lvTaxRules | Set automatically from the clinic's country. Social tax: employee {employee}%, employer {employer}% (pensioner {pEmployee}% / {pEmployer}%). Income tax {income}%. Tax-free with the booklet: {minimum} € a month, plus {dependent} € per dependent. Social tax is calculated on at least the minimum wage, {minWage} €. | Iestatīts automātiski pēc klīnikas valsts. Sociālais nodoklis: darbiniekam {employee}%, darba devējam {employer}% (pensionāram {pEmployee}% / {pEmployer}%). Ienākuma nodoklis {income}%. Neapliekamais minimums ar algas nodokļa grāmatiņu: {minimum} € mēnesī, un vēl {dependent} € par katru apgādājamo. Sociālo nodokli aprēķina vismaz no minimālās algas, {minWage} €. |  |
| settingsPage.workTypesAndPrices | Work types & prices | Darba veidi un cenas |  |
| settingsPage.workTypesAndPricesSub | What each job costs the client, and what it costs us. | Cik katrs darbs maksā klientam un cik tas izmaksā mums. |  |
| settingsPage.findWorkType | Find a work type | Meklēt darba veidu |  |
| settingsPage.newWorkType | New work type | Jauns darba veids |  |
| settingsPage.priceNotSet | Price not set | Cena nav noteikta |  |
| settingsPage.priceForClient | Price for client | Cena klientam |  |
| settingsPage.volumePriceSub | Cheaper on bigger jobs | Lētāk lielākiem darbiem |  |
| settingsPage.teethOrMore | teeth or more | zobi vai vairāk |  |
| settingsPage.add2 | Add | Pievienot |  |
| settingsPage.noCostsYet | No costs yet. | Izmaksu vēl nav. |  |
| settingsPage.removeCost | Remove cost | Noņemt izmaksas |  |
| settingsPage.pricingUnit | Pricing unit | Cenas vienība |  |
| settingsPage.pricesSaveOnLeave | Changes save when you leave a field. You can keep typing without clicking again. | Izmaiņas saglabājas, kad pametat lauku. Varat turpināt rakstīt, vēlreiz neklikšķinot. |  |
| settingsPage.askWivoPicture | Picture for a work type? Ask Wivo | Vajag attēlu darba veidam? Jautājiet Wivo |  |
| settingsPage.askWivoPictureSubject | Picture for a work type | Attēls darba veidam |  |
| settingsPage.morePriceSettings | More price settings | Citi cenu iestatījumi |  |
| settingsPage.morePriceSettingsSub | Repricing, automatic pricing, materials, extra services, overheads | Cenu pārrēķins, automātiska cenu noteikšana, materiāli, papildu pakalpojumi, pieskaitāmās izmaksas |  |
| settingsPage.noWorkTypeFound | No work type matches. | Neviens darba veids neatbilst. |  |
| settingsPage.stagesStepTitle | Stages | Posmi |  |
| settingsPage.stagesStepSub | All the steps your lab uses. Use the arrows to change the order. | Visi soļi, ko izmanto jūsu laboratorija. Secību mainiet ar bultiņām. |  |
| settingsPage.templatesStepSub | A ready plan for one kind of job: which stages and who does them. | Gatavs plāns vienam darba veidam: kuri posmi un kas tos veic. |  |
| settingsPage.defaultsStepSub | Used when a template leaves a stage without a person. | Izmanto, ja veidnē posmam nav norādīts cilvēks. |  |
| settingsPage.notificationsStepSub | When a job reaches a stage, who gets a message on their phone. | Kad darbs sasniedz posmu, kurš saņem ziņu tālrunī. |  |
| settingsPage.partnerMovesSub | Advanced, for jobs shared with another lab | Papildu iestatījumi darbiem, kas kopīgoti ar citu laboratoriju |  |
| settingsPage.country | Country | Valsts |  |
| settingsPage.countryHelp | Decides the payroll taxes and the sample text in these fields. | Nosaka algas nodokļus un parauga tekstu šajos laukos. |  |
| settingsPage.optionsLibrary | Option library | Opciju bibliotēka |  |
| settingsPage.optionsLibrarySub | Each option once, with its default extra price and our cost | Katra opcija vienreiz, ar tās noklusējuma piemaksu un mūsu izmaksām |  |
| settingsPage.optionsLibraryInfo | An option is a variant a piece of work comes in, such as a metal bar or a titanium mesh. Define it here once, with its default: the extra on the client's price and what it costs us, per job or per tooth. Then add it to the work types that offer it, on their cards above; a card can give the option its own price for that work type only. Whoever adds a job picks it on the Production step. An option a job has used is archived, not deleted, so old jobs keep their price. | Opcija ir variants, kādā darbs tiek izgatavots, piemēram, metāla stienis vai titāna sietiņš. Definējiet to šeit vienreiz ar noklusējumu: piemaksu pie klienta cenas un to, cik tā izmaksā mums, par darbu vai par zobu. Tad pievienojiet to darba veidiem, kas to piedāvā, to kartītēs augstāk; kartītē opcijai var noteikt savu cenu tikai šim darba veidam. Tas, kurš pievieno darbu, to izvēlas solī Izgatavošana. Opcija, kas izmantota kādā darbā, tiek arhivēta, nevis dzēsta, lai veciem darbiem saglabātos cena. |  |
| settingsPage.noOptionsYet | No options yet. | Opciju vēl nav. |  |
| settingsPage.optionName | Option name | Opcijas nosaukums |  |
| settingsPage.optionExtraPrice | Extra on the client's price | Piemaksa pie klienta cenas |  |
| settingsPage.optionCost | Our cost | Mūsu izmaksas |  |
| settingsPage.optionCostShort | cost | izmaksas |  |
| settingsPage.optionArchive | Archive: no longer offered on new jobs | Arhivēt: jauniem darbiem vairs netiek piedāvāta |  |
| settingsPage.optionRestore | Offer again | Piedāvāt atkal |  |
| settingsPage.newOptionPlaceholder | e.g. Metal bar | piem., Metāla stienis |  |
| settingsPage.addOption | Add option | Pievienot opciju |  |
| settingsPage.showArchivedOptions | Show archived | Rādīt arhivētās |  |
| settingsPage.hideArchivedOptions | Hide archived | Slēpt arhivētās |  |
| settingsPage.optionsOfType | Options | Opcijas |  |
| settingsPage.noOptionGroups | No options for this work type. | Šim darba veidam nav opciju. |  |
| settingsPage.groupName | Group name | Grupas nosaukums |  |
| settingsPage.groupNamePlaceholder | e.g. Framework | piem., Karkass |  |
| settingsPage.removeGroup | Remove this group | Noņemt šo grupu |  |
| settingsPage.groupPickMany | Can they pick more than one? | Vai var izvēlēties vairāk nekā vienu? |  |
| settingsPage.removeFromGroup | Remove {name} from this group | Noņemt {name} no šīs grupas |  |
| settingsPage.addFromLibrary | Add an option… | Pievienot opciju… |  |
| settingsPage.addOptionGroup | Add option group | Pievienot opciju grupu |  |
| settingsPage.optionsOfTypeInfoLabel | Help: options | Palīdzība: opcijas |  |
| settingsPage.optionsOfTypeInfo | A group is one question asked when a job is added, such as Framework. Its options are the answers, such as Metal bar or Zirconia framework. Each option adds its extra to the client's price and its cost to ours, so both reach the job's price, the invoice and the margin. The amounts here are this work type's own, per job or per tooth like this work type: a metal bar can cost more on an All-on-6 than on an All-on-4. Left empty, the option's default from the option library counts, shown greyed. Use default takes this work type's own price away. Nothing here changes another work type. | Grupa ir viens jautājums, ko uzdod, pievienojot darbu, piemēram, Karkass. Tās opcijas ir atbildes, piemēram, Metāla stienis vai Cirkonija karkass. Katra opcija pieskaita savu piemaksu klienta cenai un savas izmaksas mūsējām, tāpēc abas nonāk darba cenā, rēķinā un maržā. Summas šeit ir šī darba veida paša summas, par darbu vai par zobu tāpat kā šis darba veids: metāla stienis uz All-on-6 var maksāt vairāk nekā uz All-on-4. Ja lauks ir tukšs, tiek ņemts opcijas noklusējums no opciju bibliotēkas, parādīts pelēkā krāsā. Izmantot noklusējumu noņem šī darba veida paša cenu. Nekas šeit nemaina citus darba veidus. |  |
| settingsPage.optionsOfTypeSub | Choices this work comes in. Each adds its extra to the client's price and its cost to ours; the amounts here are for this work type. | Varianti, kādos šis darbs tiek izgatavots. Katrs pieskaita savu piemaksu klienta cenai un savas izmaksas mūsējām; summas šeit ir šim darba veidam. |  |
| settingsPage.groupLabel | Group | Grupa |  |
| settingsPage.optionColName | Option | Opcija |  |
| settingsPage.optionColPrice | Extra for the client | Piemaksa klientam |  |
| settingsPage.optionColCost | Our cost | Mūsu izmaksas |  |
| settingsPage.optionExample | Example | Piemērs |  |
| settingsPage.optionExampleName | Metal bar | Metāla stienis |  |
| settingsPage.optionDefaultPrice | Default price | Noklusējuma cena |  |
| settingsPage.optionOwnPrice | Price for this work type | Cena šim darba veidam |  |
| settingsPage.optionUseDefault | Use default | Izmantot noklusējumu |  |
| settingsPage.themeHelp | Saved on your account, so it follows you to other computers and the phone. | Saglabāta jūsu kontā, tāpēc tā seko jums uz citiem datoriem un tālruni. |  |
| settingsPage.moreThemes | More themes | Citas tēmas |  |
| settingsPage.vATRateAndTerms | VAT and payment terms | PVN un apmaksas termiņš |  |
| settingsPage.onlineBooking | Online booking | Pierakstīšanās tiešsaistē |  |
| settingsPage.clinicTheme | The clinic's default theme | Klīnikas noklusējuma tēma |  |
| settingsPage.clinicThemeHelp | For everyone in the clinic who has not chosen a theme of their own. Each person can still pick their own above. | Visiem klīnikā, kuri nav izvēlējušies savu tēmu. Katrs joprojām var izvēlēties savu augstāk. |  |
| settingsPage.clinicThemeWivo | Not set: each person keeps their own (new people get Navy) | Nav iestatīta: katrs patur savu (jauniem lietotājiem — Navy) |  |
| settingsPage.themePreviewButton | Save | Saglabāt |  |
| settingsPage.themePreviewChip | Today | Šodien |  |
| settingsPage.themePreviewTitle | Jobs | Darbi |  |

### 4.97. Settings → Case setup (`caseSetup.*`, 57)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| caseSetup.title | Case setup | Darbu iestatīšana |  |
| caseSetup.navLabel | Case setup | Darbu iestatīšana |  |
| caseSetup.materialsTitle | Materials | Materiāli |  |
| caseSetup.materialsSub | What the lab makes work from: maker, product, kind and how it is made. | No kā laboratorija izgatavo darbus: ražotājs, produkts, veids un izgatavošanas veids. |  |
| caseSetup.materialsInfo | These are offered when a job is added, after the type of work. A material can be linked to a product in Stock, so the two are named the same. Archived materials stay on old jobs but are not offered for new ones. | Tie tiek piedāvāti, pievienojot darbu, pēc darba veida. Materiālu var sasaistīt ar produktu noliktavā, lai abiem būtu vienāds nosaukums. Arhivētie materiāli paliek vecajos darbos, bet jauniem netiek piedāvāti. |  |
| caseSetup.manufacturer | Manufacturer | Ražotājs |  |
| caseSetup.product | Product | Produkts |  |
| caseSetup.kind | Kind | Veids |  |
| caseSetup.methods | How it is made | Izgatavošanas veids |  |
| caseSetup.anyMethod | Any | Jebkurš |  |
| caseSetup.stockLink | Stock product | Noliktavas produkts |  |
| caseSetup.noStockLink | Not linked | Nav sasaistīts |  |
| caseSetup.archive | Archive | Arhivēt |  |
| caseSetup.restore | Restore | Atjaunot |  |
| caseSetup.archived | Archived | Arhivēts |  |
| caseSetup.remove | Remove | Noņemt |  |
| caseSetup.addMaterial | Add material | Pievienot materiālu |  |
| caseSetup.implantsTitle | Implant systems | Implantu sistēmas |  |
| caseSetup.implantsSub | Maker, line and the platforms or diameters it comes in. | Ražotājs, līnija un platformas vai diametri, kādos tā pieejama. |  |
| caseSetup.line | Line | Līnija |  |
| caseSetup.platforms | Platforms / diameters | Platformas / diametri |  |
| caseSetup.platformsHint | Separated by commas, e.g. NC, RC | Atdalītas ar komatiem, piem., NC, RC |  |
| caseSetup.addSystem | Add implant system | Pievienot implantu sistēmu |  |
| caseSetup.partsTitle | Ti bases and scan bodies | Ti bāzes un skenēšanas korpusi |  |
| caseSetup.partsSub | Offered under an implant's connection. | Tiek piedāvāti pie implanta savienojuma. |  |
| caseSetup.tiBases | Ti bases | Ti bāzes |  |
| caseSetup.scanBodies | Scan bodies | Skenēšanas korpusi |  |
| caseSetup.name | Name | Nosaukums |  |
| caseSetup.addPart | Add | Pievienot |  |
| caseSetup.mappingTitle | Which work type | Kurš darba veids |  |
| caseSetup.mappingSub | What is made, and from what, picks the work type: its price, pay and steps. | Tas, kas tiek izgatavots un no kā, nosaka darba veidu: tā cenu, apmaksu un posmus. |  |
| caseSetup.mappingInfo | The most exact row wins: a row with a material kind and a method beats one with only the type. Without a row, Wivo picks the first work type whose name or catalogue kind fits. The work type can always be changed on the job. | Uzvar visprecīzākā rinda: rinda ar materiāla veidu un metodi ir svarīgāka par rindu tikai ar veidu. Ja rindas nav, Wivo izvēlas pirmo darba veidu, kura nosaukums vai kataloga veids atbilst. Darba veidu vienmēr var mainīt darbā. |  |
| caseSetup.restoration | What is made | Kas tiek izgatavots |  |
| caseSetup.materialKind | Material kind | Materiāla veids |  |
| caseSetup.method | Method | Metode |  |
| caseSetup.workType | Work type | Darba veids |  |
| caseSetup.any | Any | Jebkurš |  |
| caseSetup.chooseWorkType | Choose a work type | Izvēlieties darba veidu |  |
| caseSetup.addRule | Add row | Pievienot rindu |  |
| caseSetup.noRules | No rows yet: Wivo picks by the work types' names. | Rindu vēl nav: Wivo izvēlas pēc darba veidu nosaukumiem. |  |
| caseSetup.autoPick | Without a row: {name} | Bez rindas: {name} |  |
| caseSetup.noAutoPick | Without a row: none fits | Bez rindas: nekas neatbilst |  |
| caseSetup.resetDefaults | Back to Wivo's list | Atpakaļ uz Wivo sarakstu |  |
| caseSetup.resetConfirm | Replace this section with Wivo's list? What you added here is removed. Jobs keep what they say. | Aizstāt šo sadaļu ar Wivo sarakstu? Tas, ko šeit pievienojāt, tiks noņemts. Darbos paliek tas, kas tajos norādīts. |  |
| caseSetup.ownerOnly | Only the owner can change this. | Tikai īpašnieks var to mainīt. |  |
| caseSetup.showArchived | Show archived ({n}) | Rādīt arhivētos ({n}) |  |
| caseSetup.hideArchived | Hide archived | Paslēpt arhivētos |  |
| caseSetup.withoutRows | What Wivo picks without a row | Ko Wivo izvēlas bez rindas |  |
| caseSetup.chartTitle | Tooth chart | Zobu shēma |  |
| caseSetup.chartSub | How many teeth the chart shows when a job is added, for the whole clinic. | Cik zobu shēma rāda, pievienojot darbu, visai klīnikai. |  |
| caseSetup.chartInfo | A job or order that already has a wisdom tooth always shows it, also with 28 teeth. With 28 teeth, wisdom teeth can be shown for one job from the tooth menu. The 3D view does not change. | Darbs vai pasūtījums, kurā jau ir gudrības zobs, to vienmēr rāda, arī ar 28 zobiem. Ar 28 zobiem gudrības zobus vienam darbam var parādīt no zoba izvēlnes. 3D skats nemainās. |  |
| caseSetup.chart28 | 28 teeth (no wisdom teeth) | 28 zobi (bez gudrības zobiem) |  |
| caseSetup.chart32 | 32 teeth (with wisdom teeth) | 32 zobi (ar gudrības zobiem) |  |
| caseSetup.workflowsTitle | Steps per work type | Posmi pa darba veidiem |  |
| caseSetup.workflowsSub | Which workflow each work type's items follow in a new job. Without a choice: the job's workflow. | Kurai darbplūsmai jaunā darbā seko katra darba veida pozīcijas. Ja nav izvēlēts: paša darba darbplūsmai. |  |
| caseSetup.workflowFor | Workflow for {type} | Darbplūsma veidam {type} |  |
| caseSetup.workflowJob | The job's workflow | Paša darba darbplūsma |  |

### 4.98. Settings → Database updates (`dbUpdate.*`, 44)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| dbUpdate.ready | Database update {version} is ready. | Datubāzes atjauninājums {version} ir gatavs. | Обновление базы данных {version} готово. |
| dbUpdate.noNote |  |  |  |
| dbUpdate.whatItChanges | What it changes | Ko tas maina | Что оно меняет |
| dbUpdate.install | Install | Instalēt | Установить |
| dbUpdate.installTitle | Install database update {version} | Instalēt datubāzes atjauninājumu {version} | Установить обновление базы данных {version} |
| dbUpdate.installExplanation | Wivo checks the update's signature, then installs it in this clinic's database in one step: if anything fails, nothing changes. Enter a code to confirm it is you. | Wivo pārbauda atjauninājuma parakstu un tad instalē to šīs klīnikas datubāzē vienā solī: ja kaut kas neizdodas, nekas nemainās. Ievadiet kodu, lai apstiprinātu, ka tas esat jūs. | Wivo проверяет подпись обновления, а затем устанавливает его в базу данных этой клиники за один шаг: если что-то не удаётся, ничего не меняется. Введите код, чтобы подтвердить, что это вы. |
| dbUpdate.installed | Database updated to {version}. | Datubāze atjaunināta uz {version}. | База данных обновлена до {version}. |
| dbUpdate.notInstalled | Database update {version} wasn't installed. | Datubāzes atjauninājums {version} netika instalēts. | Обновление базы данных {version} не установлено. |
| dbUpdate.reasonFailed | Nothing was changed. If it happens again, contact Wivo with this code: {code} | Nekas netika mainīts. Ja tas atkārtojas, sazinieties ar Wivo un norādiet šo kodu: {code} | Ничего не изменено. Если это повторится, обратитесь в Wivo с этим кодом: {code} |
| dbUpdate.reasonList | Wivo's signed list of updates couldn't be confirmed, so updates wait. | Wivo parakstīto atjauninājumu sarakstu neizdevās apstiprināt, tāpēc atjauninājumi gaida. | Подписанный список обновлений Wivo не удалось проверить, поэтому обновления ждут. |
| dbUpdate.reasonNotApprover | Only the owner, or someone given Install updates, can install updates. | Atjauninājumus var instalēt tikai īpašnieks vai tas, kam piešķirtas tiesības „Instalēt atjauninājumus”. | Устанавливать обновления может только владелец или тот, кому дано право «Установка обновлений». |
| dbUpdate.reasonNotFresh | The code was too old by the time it arrived. Try again. | Kods bija pārāk vecs, kad tas pienāca. Mēģiniet vēlreiz. | Код устарел, пока дошёл. Попробуйте снова. |
| dbUpdate.reasonNotNewer | This database already has it, or a newer one. | Šajā datubāzē tas jau ir, vai arī ir jaunāks. | В этой базе данных оно уже есть, или есть более новое. |
| dbUpdate.reasonTooOld | This database is too old for this update: install the ones before it first. | Šī datubāze ir pārāk veca šim atjauninājumam: vispirms instalējiet iepriekšējos. | Эта база данных слишком старая для этого обновления: сначала установите предыдущие. |
| dbUpdate.reasonWithdrawn | Wivo has withdrawn this update. | Wivo ir atsaucis šo atjauninājumu. | Wivo отозвал это обновление. |
| dbUpdate.reasonNotListed | This update isn't the one Wivo's signed list names, so it wasn't installed. | Šis atjauninājums nav tas, kas norādīts Wivo parakstītajā sarakstā, tāpēc tas netika instalēts. | Это обновление не то, что указано в подписанном списке Wivo, поэтому оно не установлено. |
| dbUpdate.reasonUnreachable | The update couldn't be downloaded. Try again later. | Atjauninājumu neizdevās lejupielādēt. Mēģiniet vēlāk. | Не удалось загрузить обновление. Попробуйте позже. |
| dbUpdate.reasonFunctionsNotYet | This update also brings server functions, which this clinic can't install yet. | Šis atjauninājums ietver arī servera funkcijas, kuras šī klīnika vēl nevar instalēt. | Это обновление также содержит серверные функции, которые эта клиника пока не может установить. |
| dbUpdate.reasonHistory | This database's history of updates doesn't match the update's. Contact Wivo before trying again. | Šīs datubāzes atjauninājumu vēsture neatbilst atjauninājuma vēsturei. Pirms mēģināt vēlreiz, sazinieties ar Wivo. | История обновлений этой базы данных не совпадает с историей обновления. Свяжитесь с Wivo, прежде чем пробовать снова. |
| dbUpdate.reasonOther | Not installed ({code}). | Nav instalēts ({code}). | Не установлено ({code}). |
| dbUpdate.sectionTitle | This clinic's database | Šīs klīnikas datubāze | База данных этой клиники |
| dbUpdate.sectionHint | Database updates come from Wivo's signed list. Nothing installs unless Wivo's signature checks out, and only the owner, or someone given Install updates, can install one. | Datubāzes atjauninājumi nāk no Wivo parakstītā saraksta. Nekas netiek instalēts, ja Wivo paraksts neatbilst, un instalēt var tikai īpašnieks vai tas, kam piešķirtas tiesības „Instalēt atjauninājumus”. | Обновления базы данных приходят из подписанного списка Wivo. Ничего не устанавливается без проверенной подписи Wivo, и устанавливать обновление может только владелец или тот, кому дано право «Установка обновлений». |
| dbUpdate.installedLabel | Installed | Instalēts | Установлено |
| dbUpdate.channel | Channel | Kanāls | Канал |
| dbUpdate.channelStable | Stable | Stabilais | Стабильный |
| dbUpdate.channelTest | Test | Testa | Тестовый |
| dbUpdate.channelBeta | Beta | Beta |  |
| dbUpdate.list | List of updates | Atjauninājumu saraksts | Список обновлений |
| dbUpdate.listFresh | Current (no. {serial}), valid until {date} | Aktuāls (nr. {serial}), derīgs līdz {date} | Актуален (№ {serial}), действует до {date} |
| dbUpdate.listExpired | Expired on {date} (no. {serial}): updates wait | Derīgums beidzās {date} (nr. {serial}): atjauninājumi gaida | Истёк {date} (№ {serial}): обновления ждут |
| dbUpdate.lastCheck | Last check | Pēdējā pārbaude | Последняя проверка |
| dbUpdate.accepted | accepted | pieņemts | принят |
| dbUpdate.checkNow | Check now | Pārbaudīt tagad | Проверить сейчас |
| dbUpdate.checkedOk | The list is current. | Saraksts ir aktuāls. | Список актуален. |
| dbUpdate.history | Recent updates | Nesenie atjauninājumi | Последние обновления |
| dbUpdate.resultInstalled | installed | instalēts | установлено |
| dbUpdate.resultFailed | failed, nothing changed | neizdevās, nekas nav mainīts | не удалось, ничего не изменено |
| dbUpdate.resultRefused | refused | atteikts | отклонено |
| dbUpdate.automatic | automatic | automātiski | автоматически |
| dbUpdate.keys | Wivo update keys this database accepts: | Wivo atjauninājumu atslēgas, ko šī datubāze pieņem: | Ключи обновлений Wivo, которые принимает эта база данных: |
| dbUpdate.resultSetUp | set up | iestatīts |  |
| dbUpdate.reasonNotOwner | Only the clinic's owner can set up database updates. | Datubāzes atjauninājumus var iestatīt tikai klīnikas īpašnieks. |  |
| dbUpdate.reasonAlreadySetUp | Database updates are already set up for this clinic. | Datubāzes atjauninājumi šai klīnikai jau ir iestatīti. |  |
| dbUpdate.reasonDatabaseDiffers | This database isn't exactly as Wivo's update expects, so nothing was recorded. Contact Wivo before trying again. | Šī datubāze nav tieši tāda, kādu sagaida Wivo atjauninājums, tāpēc nekas netika ierakstīts. Pirms mēģināt vēlreiz, sazinieties ar Wivo. |  |

### 4.99. Settings → Devices (`devices.*`, 33)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| devices.title | Devices | Ierīces |  |
| devices.hint | Every computer and phone where your clinic's Wivo runs: which version it has, and where a computer takes its updates from. The list is kept in your clinic's own database; Wivo cannot see it. Nothing about the people using them is recorded. | Katrs dators un tālrunis, kurā darbojas jūsu klīnikas Wivo: kāda versija tajā ir un no kurienes dators saņem atjauninājumus. Saraksts tiek glabāts jūsu klīnikas pašas datubāzē; Wivo to neredz. Par cilvēkiem, kas tos lieto, nekas netiek ierakstīts. |  |
| devices.loading | Loading… | Ielādē… |  |
| devices.none | No device has reported yet. A computer or phone appears here after someone signs in on it. | Neviena ierīce vēl nav pieteikusies. Dators vai tālrunis parādās šeit, kad kāds tajā piesakās. |  |
| devices.summary | `({ desktops, phones }: Params) => `${desktops} ${desktops === 1 ? 'computer' : 'computers'}, ${phones} ${phones === 1 ? 'phone' : 'phones'}`` | `({ desktops, phones }: Params) => `${count(Number(desktops), 'dators', 'datori')}, ${count(Number(phones), 'tālrunis', 'tālruņi')}`` |  |
| devices.behind | `({ n, version }: Params) => `${n} not on the newest version (${version})`` | `({ n, version }: Params) => `${count(Number(n), 'ierīce', 'ierīces')} nav jaunākajā versijā (${version})`` |  |
| devices.allNewest | all on {version} | visas versijā {version} |  |
| devices.device | Device | Ierīce |  |
| devices.version | Version | Versija |  |
| devices.build | Build | Būvējums |  |
| devices.updatesFrom | Updates from | Atjauninājumi no |  |
| devices.firstSeen | First seen | Pirmoreiz redzēta |  |
| devices.lastSeen | Last seen | Pēdējoreiz redzēta |  |
| devices.actions | Actions | Darbības |  |
| devices.kindDesktop | Computer | Dators |  |
| devices.kindPhone | Phone | Tālrunis |  |
| devices.platformWindows | Windows | Windows |  |
| devices.platformMac | macOS | macOS |  |
| devices.platformLinux | Linux | Linux |  |
| devices.platformIos | iPhone or iPad | iPhone vai iPad |  |
| devices.platformAndroid | Android | Android |  |
| devices.platformWeb | Browser | Pārlūks |  |
| devices.thisDevice | This device | Šī ierīce |  |
| devices.name | Device name | Ierīces nosaukums |  |
| devices.namePlaceholder | e.g. Reception PC | piem., Reģistratūras dators |  |
| devices.saveName | Save the name | Saglabāt nosaukumu |  |
| devices.cancel | Cancel | Atcelt |  |
| devices.rename | Rename {device} | Pārdēvēt: {device} |  |
| devices.removeOne | Remove {device} | Noņemt: {device} |  |
| devices.remove | Remove | Noņemt |  |
| devices.removeTitle | Remove {device} from the list? | Noņemt {device} no saraksta? |  |
| devices.removeConfirm | It comes back the next time Wivo runs on it. To stop a device using Wivo, sign it out or remove the person's account. | Tā atkal parādīsies, kad Wivo nākamreiz tajā darbosies. Lai ierīce vairs neizmantotu Wivo, izejiet tajā no Wivo vai noņemiet attiecīgā cilvēka kontu. |  |
| devices.olderVersion | older version | vecāka versija |  |

### 4.100. Settings → Invoices (`invoiceSettings.*`, 22)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| invoiceSettings.title | Invoices | Rēķini |  |
| invoiceSettings.language | Default invoice language | Rēķinu valoda pēc noklusējuma |  |
| invoiceSettings.languageCountry | The country's ({language}) | Valsts valoda ({language}) |  |
| invoiceSettings.langEt | Estonian | Igauņu |  |
| invoiceSettings.langLv | Latvian | Latviešu |  |
| invoiceSettings.langEn | English | Angļu |  |
| invoiceSettings.prefix | Number prefix | Numura prefikss |  |
| invoiceSettings.prefixHint | Letters, digits, - / _ only, no spaces. The next number looks like {example}; numbers never repeat. | Tikai burti, cipari, - / _, bez atstarpēm. Nākamais numurs izskatīsies šādi: {example}; numuri nekad neatkārtojas. |  |
| invoiceSettings.standardRate | Your country's standard VAT rate is {rate}%; new invoices use {current}% (the VAT rate above). | Jūsu valsts standarta PVN likme ir {rate}%; jaunajos rēķinos izmanto {current}% (PVN likme augstāk). |  |
| invoiceSettings.vatExempt | VAT exempt | Atbrīvots no PVN |  |
| invoiceSettings.vatExemptHelp | New invoices charge no VAT and print the reason below. It can still be changed on each invoice. | Jaunajos rēķinos PVN netiek piemērots, un tajos tiek drukāts zemāk norādītais pamatojums. To joprojām var mainīt katrā rēķinā. |  |
| invoiceSettings.vatExemptNote | Reason printed on the invoice | Rēķinā drukātais pamatojums |  |
| invoiceSettings.vatExemptNoteHint | e.g. the article of the VAT law the clinic's services fall under | piem., PVN likuma pants, kas attiecas uz klīnikas pakalpojumiem |  |
| invoiceSettings.vatExemptNoteNeeded | Write the reason: an exempt invoice must say why. | Ierakstiet pamatojumu: rēķinā bez PVN jānorāda, kāpēc. |  |
| invoiceSettings.clinicDetails | What your invoices say about the clinic (in {language}) | Ko jūsu rēķini norāda par klīniku ({language}) |  |
| invoiceSettings.regCode | Registry code | Reģistrācijas numurs |  |
| invoiceSettings.vatNumber | VAT number | PVN numurs |  |
| invoiceSettings.address | Address | Adrese |  |
| invoiceSettings.bank | Bank | Banka |  |
| invoiceSettings.iban | IBAN | IBAN |  |
| invoiceSettings.missing | missing | nav norādīts |  |
| invoiceSettings.editClinic | Change them under Clinic details | Mainiet tos sadaļā Klīnikas dati |  |

### 4.101. Settings → Theme (`customTheme.*`, 39)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| customTheme.accentColour | Accent colour | Akcenta krāsa | Акцентный цвет |
| customTheme.buttonsActiveSelectionsLinks | Buttons, active selections, links | Pogas, aktīvās izvēles, saites | Кнопки, активный выбор, ссылки |
| customTheme.accentColourHover | Accent colour (hover) | Akcenta krāsa (norādot) | Акцентный цвет (при наведении) |
| customTheme.accentColourLight | Accent colour (light) | Akcenta krāsa (gaiša) | Акцентный цвет (светлый) |
| customTheme.accentColourDark | Accent colour (dark) | Akcenta krāsa (tumša) | Акцентный цвет (тёмный) |
| customTheme.backgrounds | Backgrounds | Foni | Фоны |
| customTheme.cardBackground | Card background | Kartītes fons | Фон карточек |
| customTheme.insetSurface | Inset surface | Iegremdēta virsma | Вложенная поверхность |
| customTheme.inputFieldsAndInsetsInsideA | Input fields and insets inside a card | Ievades lauki un iegremdējumi kartītē | Поля ввода и вложенные блоки внутри карточки |
| customTheme.generalBackground | General background | Vispārējais fons | Общий фон |
| customTheme.pageBackground | Page background | Lapas fons | Фон страницы |
| customTheme.whatTheCardsFloatOn | What the cards float on | Uz kā kartītes atrodas | То, на чём лежат карточки |
| customTheme.textOnCards | Text on cards | Teksts kartītēs | Текст на карточках |
| customTheme.bodyText | Body text | Pamatteksts | Основной текст |
| customTheme.softText | Soft text | Maigs teksts | Мягкий текст |
| customTheme.mutedText | Muted text | Blāvs teksts | Приглушённый текст |
| customTheme.bordersAndHints | Borders and hints | Apmales un norādes | Рамки и подсказки |
| customTheme.textOnThePageBackground | Text on the page background | Teksts uz lapas fona | Текст на фоне страницы |
| customTheme.pageTitle | Page title | Lapas virsraksts | Заголовок страницы |
| customTheme.directlyOnThePageBackgroundNot | Directly on the page background, not inside a card | Tieši uz lapas fona, nevis kartītē | Прямо на фоне страницы, не внутри карточки |
| customTheme.pageSubtitle | Page subtitle | Lapas apakšvirsraksts | Подзаголовок страницы |
| customTheme.sidebar | Sidebar | Sānjosla | Боковое меню |
| customTheme.sidebarBackground | Sidebar background | Sānjoslas fons | Фон бокового меню |
| customTheme.sidebarText | Sidebar text | Sānjoslas teksts | Текст бокового меню |
| customTheme.sidebarMutedText | Sidebar muted text | Sānjoslas blāvais teksts | Приглушённый текст бокового меню |
| customTheme.topBar | Top bar | Augšējā josla | Верхняя панель |
| customTheme.topBarBackground | Top bar background | Augšējās joslas fons | Фон верхней панели |
| customTheme.topBarText | Top bar text | Augšējās joslas teksts | Текст верхней панели |
| customTheme.topBarMutedText | Top bar muted text | Augšējās joslas blāvais teksts | Приглушённый текст верхней панели |
| customTheme.topBarBorders | Top bar borders | Augšējās joslas apmales | Рамки верхней панели |
| customTheme.other | Other | Cits | Другое |
| customTheme.logoPlate | Logo plate | Logotipa pamatne | Подложка логотипа |
| customTheme.pageTitleOnPageBackground | Page title on page background | Lapas virsraksts uz lapas fona | Заголовок страницы на фоне страницы |
| customTheme.pageSubtitleOnPageBackground | Page subtitle on page background | Lapas apakšvirsraksts uz lapas fona | Подзаголовок страницы на фоне страницы |
| customTheme.bodyTextOnCard | Body text on card | Pamatteksts kartītē | Основной текст на карточке |
| customTheme.mutedTextOnCard | Muted text on card | Blāvs teksts kartītē | Приглушённый текст на карточке |
| customTheme.bordersAndHintsOnCard | Borders and hints on card | Apmales un norādes kartītē | Рамки и подсказки на карточке |
| customTheme.textInInputField | Text in input field | Teksts ievades laukā | Текст в поле ввода |
| customTheme.accentColourOnCard | Accent colour on card | Akcenta krāsa kartītē | Акцентный цвет на карточке |

### 4.102. Settings home (`settingsHome.*`, 112)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| settingsHome.invoices | Invoices | Rēķini |  |
| settingsHome.invoicesDesc | Language, numbering, VAT, payment terms, the e-mail text | Valoda, numerācija, PVN, apmaksas termiņi, e-pasta teksts |  |
| settingsHome.emailSending | E-mail sending | E-pasta sūtīšana |  |
| settingsHome.emailSendingDesc | Mailbox, what may be sent, daily limit, test address | Pastkastīte, ko drīkst sūtīt, dienas limits, testa adrese |  |
| settingsHome.title | What do you want to change? | Ko vēlaties mainīt? |  |
| settingsHome.lead | Everything about how your clinic works in Wivo. | Viss par to, kā jūsu klīnika strādā Wivo. |  |
| settingsHome.search | Search settings | Meklēt iestatījumos |  |
| settingsHome.searchPlaceholder | Search settings, e.g. VAT, shade, printer… | Meklēt iestatījumos, piem., PVN, tonis, printeris… |  |
| settingsHome.noMatch | No setting matches “{q}”. | Neviens iestatījums neatbilst „{q}“. |  |
| settingsHome.sections | Settings sections | Iestatījumu sadaļas |  |
| settingsHome.usedOften | Used often | Bieži lietotie |  |
| settingsHome.sectionClinic | Clinic | Klīnika |  |
| settingsHome.sectionJobs | Jobs & production | Darbi un izgatavošana |  |
| settingsHome.sectionMoney | Money & pay | Nauda un algas |  |
| settingsHome.sectionClients | Clients & Network | Klienti un Network |  |
| settingsHome.sectionApp | App & data | Lietotne un dati |  |
| settingsHome.sectionClinicSub | who you are and who works here | kas jūs esat un kas šeit strādā |  |
| settingsHome.sectionJobsSub | what you make and how it moves | ko jūs izgatavojat un kā tas virzās |  |
| settingsHome.sectionMoneySub | invoices, prices for patients, pay | rēķini, cenas pacientiem, algas |  |
| settingsHome.sectionClientsSub | outside clinics, technicians and patients | ārējās klīnikas, zobu tehniķi un pacienti |  |
| settingsHome.sectionAppSub | devices, safety and your data | ierīces, drošība un jūsu dati |  |
| settingsHome.oftenPrices | Work type prices | Darba veidu cenas |  |
| settingsHome.oftenAddPerson | Add a person | Pievienot cilvēku |  |
| settingsHome.oftenSteps | Steps per work type | Soļi katram darba veidam |  |
| settingsHome.oftenPayRates | Pay rates | Apmaksas likmes |  |
| settingsHome.oftenNumbering | Invoice numbering | Rēķinu numerācija |  |
| settingsHome.chipDone | Done | Gatavs |  |
| settingsHome.chipToFill | To fill in | Jāaizpilda |  |
| settingsHome.chipPerson | 1 person | 1 cilvēks |  |
| settingsHome.chipPeople | {n} people | Cilvēki: {n} |  |
| settingsHome.chipType | 1 type | 1 veids |  |
| settingsHome.chipTypes | {n} types | Veidi: {n} |  |
| settingsHome.chipNone | None yet | Vēl nav |  |
| settingsHome.chipExpiring | {n} expiring | Beidzas termiņš: {n} |  |
| settingsHome.chipLow | {n} low | Maz: {n} |  |
| settingsHome.chipWaiting | {n} waiting | Gaida: {n} |  |
| settingsHome.stock | Stock | Noliktava |  |
| settingsHome.stockDesc | Items, minimum levels, expiry warnings | Preces, minimālie atlikumi, brīdinājumi par derīguma termiņu |  |
| settingsHome.network | Wivo Network | Wivo Network |  |
| settingsHome.networkDesc | Connected clients, their orders and prices | Savienotie klienti, viņu pasūtījumi un cenas |  |
| settingsHome.partnersDesc | Labs and clinics you share jobs with | Laboratorijas un klīnikas, ar kurām dalāties darbos |  |
| settingsHome.phonesDesc | Put Wivo on staff phones | Wivo darbinieku tālruņos |  |
| settingsHome.auditDesc | Who exported or opened what | Kas ko eksportēja vai atvēra |  |
| settingsHome.databaseDesc | Database updates and their state | Datubāzes atjauninājumi un to stāvoklis |  |
| settingsHome.kwClinic | name address bank account VAT number logo registry code phone e-mail | nosaukums adrese bankas konts PVN numurs logotips reģistrācijas numurs kods tālrunis e-pasts |  |
| settingsHome.kwTeam | people staff workers logins roles permissions technician doctor | cilvēki personāls darbinieki pieteikšanās lomas atļaujas tiesības zobu tehniķis ārsts |  |
| settingsHome.kwLicence | plan seats modules subscription | plāns vietas moduļi abonements licence |  |
| settingsHome.kwCalendar | working hours holidays mode lab clinic | darba laiks brīvdienas svētku dienas režīms laboratorija klīnika |  |
| settingsHome.kwLook | theme contrast light dark language colours text size | tēma kontrasts gaišs tumšs valoda krāsas teksta izmērs | тема контраст светлая язык цвета размер текста оформление (2026-12-14: "оформление" added) |
| settingsHome.kwPrices | work types price catalogue crown bridge veneer | darba veidi cena katalogs kronītis kronis tilts venīrs |  |
| settingsHome.kwStages | steps templates flow who does it workflow | soļi posmi veidnes process kas to veic darba plūsma |  |
| settingsHome.kwCase | case implant systems abutment work type mapping | gadījums implantu sistēmas abatments darba veids atbilstība |  |
| settingsHome.kwMaterials | materials shade shades zirconia emax | materiāli tonis toņi cirkonijs emax |  |
| settingsHome.kwMachines | printer mill machines 3d | printeris frēze iekārtas 3d |  |
| settingsHome.kwStock | stock inventory expiry minimum consignment | noliktava inventārs derīguma termiņš minimums konsignācija |  |
| settingsHome.kwInvoices | VAT numbering payment terms invoice language e-mail text | PVN numerācija apmaksas termiņi rēķins rēķina valoda e-pasta teksts |  |
| settingsHome.kwPay | pay rates salary per step payout payroll | apmaksas likmes alga par soli izmaksa algu aprēķins |  |
| settingsHome.kwTaxes | tax payroll tax social tax country | nodoklis algas nodoklis sociālais nodoklis sociālās iemaksas valsts |  |
| settingsHome.kwPublic | website patients public prices | mājaslapa pacienti publiskās cenas |  |
| settingsHome.kwNetwork | network clients orders requests discounts | network klienti pasūtījumi pieprasījumi atlaides |  |
| settingsHome.kwPartners | partners partnership labs share | partneri partnerība laboratorijas dalīšanās |  |
| settingsHome.kwBooking | booking website times appointments | pieraksts rezervācija mājaslapa laiki vizītes |  |
| settingsHome.kwEmail | e-mail sender mailbox notices limit | e-pasts sūtītājs pastkastīte paziņojumi limits |  |
| settingsHome.kwPhones | phone mobile app install | tālrunis telefons mobilā lietotne instalēt |  |
| settingsHome.kwAudit | audit log privacy exports who opened | audits žurnāls privātums eksports kas atvēra |  |
| settingsHome.kwDatabase | database updates migrations | datubāze atjauninājumi |  |
| settingsHome.kwProfile | profile name notifications | profils vārds paziņojumi |  |
| settingsHome.kwSecurity | security two-factor code devices password | drošība divu faktoru kods ierīces parole |  |
| settingsHome.groupClinic | Clinic | Klīnika |  |
| settingsHome.groupJobs | Jobs | Darbi |  |
| settingsHome.groupMoney | Money | Nauda |  |
| settingsHome.groupHelp | Help | Palīdzība |  |
| settingsHome.groupMine | My settings | Mani iestatījumi |  |
| settingsHome.clinicDetails | Clinic details | Klīnikas dati |  |
| settingsHome.clinicDetailsDesc | Name, address, bank details | Nosaukums, adrese, bankas rekvizīti |  |
| settingsHome.team | Team & roles | Komanda un lomas |  |
| settingsHome.teamDesc | Who can log in and what they see | Kas var pieteikties un ko viņi redz |  |
| settingsHome.licenceDesc | Your plan, seats and modules | Jūsu plāns, vietas un moduļi |  |
| settingsHome.calendar | Calendar & mode | Kalendārs un režīms |  |
| settingsHome.calendarDesc | Working hours, and which side of Wivo you use | Darba laiks un kuru Wivo pusi izmantojat |  |
| settingsHome.patientPriceListDesc | What patients see on your website | Ko pacienti redz jūsu mājaslapā |  |
| settingsHome.pricesDesc | What you make and what it costs | Ko jūs izgatavojat un cik tas maksā |  |
| settingsHome.stages | Stages & templates | Posmi un veidnes |  |
| settingsHome.stagesDesc | Steps and who does them | Soļi un kas tos veic |  |
| settingsHome.machinesDesc | Printers and mills | Printeri un frēzes |  |
| settingsHome.materialsDesc | Materials and the work type list | Materiāli un darba veidu saraksts |  |
| settingsHome.payRules | Pay rules | Apmaksas noteikumi |  |
| settingsHome.payRulesDesc | Salaries and per-job pay | Algas un samaksa par darbu |  |
| settingsHome.taxes | Taxes | Nodokļi |  |
| settingsHome.taxesDesc | Country: {country} | Valsts: {country} |  |
| settingsHome.requestFeature | Request a feature | Pieprasīt funkciju |  |
| settingsHome.requestFeatureDesc | Tell Wivo what you need | Pastāstiet Wivo, kas jums vajadzīgs |  |
| settingsHome.contact | Contact Wivo | Sazināties ar Wivo |  |
| settingsHome.contactDesc | Questions and problems | Jautājumi un problēmas |  |
| settingsHome.requestSubject | Feature request | Funkcijas pieprasījums |  |
| settingsHome.contactSubject | Question about Wivo | Jautājums par Wivo |  |
| settingsHome.requestBody | Clinic: {clinic}\nFrom: {name}\n\nPlease do not write patient names or other patient details here.\n\n | Klīnika: {clinic}\nNo: {name}\n\nLūdzu, nerakstiet šeit pacientu vārdus vai citus pacientu datus.\n\n |  |
| settingsHome.profileDesc | Your name and notifications | Jūsu vārds un paziņojumi |  |
| settingsHome.securityDesc | Sign-in code and devices | Pieteikšanās kods un ierīces |  |
| settingsHome.interface | Language & look | Valoda un izskats | Язык и оформление (2026-12-14: was "Язык и вид"; "вид" is a view) |
| settingsHome.interfaceDesc | Language, text size, colours | Valoda, teksta izmērs, krāsas |  |
| settingsHome.advancedNote | Advanced settings (audit log, database, partnerships) are under Clinic details › Advanced. | Papildu iestatījumi (audita žurnāls, datubāze, partnerības) ir sadaļā Klīnikas dati › Papildu. |  |
| settingsHome.showSetup | Show the setup list | Rādīt iestatīšanas sarakstu |  |
| settingsHome.advanced | Advanced | Papildu |  |
| settingsHome.advancedSub | Rarely needed | Vajadzīgs reti |  |
| settingsHome.countryIs | Clinic's country: {country}. Payroll taxes follow it. | Klīnikas valsts: {country}. Algas nodokļi tiek rēķināti pēc tās. |  |
| settingsHome.countryInfo | The country is set under Clinic details, and only the owner can change it. Estonia uses the rates below; Latvia uses the law's rates automatically; any other country shows pay before tax. | Valsti norāda sadaļā Klīnikas dati, un to var mainīt tikai īpašnieks. Igaunijai izmanto zemāk norādītās likmes; Latvijai automātiski izmanto likumā noteiktās likmes; citām valstīm alga redzama pirms nodokļiem. |  |
| settingsHome.changeCountry | Change | Mainīt |  |
| settingsHome.onlineBookingDesc | Is booking from your website ready, and when it may offer times | Vai pieraksts no jūsu mājaslapas ir gatavs un kad tas drīkst piedāvāt laikus |  |
| settingsHome.caseSetupDesc | Materials, implant systems and which work type a case becomes | Materiāli, implantu sistēmas un kurš darba veids rodas no gadījuma |  |
| settingsHome.devicesDesc | Computers and phones running Wivo, and their versions | Datori un tālruņi, kuros darbojas Wivo, un to versijas |  |
| settingsHome.kwDevices | devices computers phones versions updates installations | ierīces datori tālruņi versijas atjauninājumi instalācijas |  |

### 4.103. Shared controls (`ui.*`, 10)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| ui.overdue | Overdue | Nokavēts | Просрочено |
| ui.today | Today {time} | Šodien {time} | Сегодня {time} |
| ui.tomorrow | Tomorrow {time} | Rīt {time} | Завтра {time} |
| ui.d | {calDays}d {time} | {calDays} d. {time} | {calDays} дн. {time} |
| ui.overdue2 | • overdue | • nokavēts | • просрочено |
| ui.search | Search… ({optionsCount}) | Meklēt… ({optionsCount}) | Поиск… ({optionsCount}) |
| ui.noData | No data | Nav datu | Нет данных |
| ui.noMatches | No matches | Nav atbilstību | Нет совпадений |
| ui.missingJobJobs | `({ missing }: Params) => `— ${missing} ${missing === 1 ? 'job' : 'jobs'} missing`` | `({ missing }: Params) => `— trūkst: ${count(missing, 'darbs', 'darbi')}`` | `({ missing }: Params) => `— ${missing} ${ruPlural(missing, 'работа отсутствует', 'работы отсутствуют', 'работ отсутствует')}`` |
| ui.toothOnAnImplant | Tooth {tooth} — on an implant | Zobs {tooth} — uz implanta | Зуб {tooth} — на импланте |

### 4.104. Sidebar (`sidebar.*`, 18)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| sidebar.stockNeedsAttention | {n} stock items need attention | Noliktavā jāpārbauda pozīcijas: {n} |  |
| sidebar.stock | Stock | Noliktava |  |
| sidebar.overview | Overview | Pārskats |  |
| sidebar.jobs | Jobs | Darbi |  |
| sidebar.calendar | Calendar | Kalendārs |  |
| sidebar.requests | Requests | Pieprasījumi |  |
| sidebar.table | Table | Tabula |  |
| sidebar.patients | Patients | Pacienti |  |
| sidebar.clients | Clients | Klienti |  |
| sidebar.invoices | Invoices | Rēķini |  |
| sidebar.payroll | Payroll | Algas |  |
| sidebar.statistics | Statistics | Statistika |  |
| sidebar.settings | Settings | Iestatījumi |  |
| sidebar.newWaitingForAReplyRequest | `({ newRequests }: Params) => `${newRequests} new ${newRequests === 1 ? 'request is' : 'requests are'} waiting for a reply`` | `({ newRequests }: Params) => `${count(newRequests, 'jauns pieprasījums gaida', 'jauni pieprasījumi gaida')} atbildi`` | `({ newRequests }: Params) => `${newRequests} ${ruPlural(newRequests, 'новый запрос ждёт', 'новых запроса ждут', 'новых запросов ждут')} ответа`` |
| sidebar.team | Team | Komanda |  |
| sidebar.collapseSidebar | Collapse sidebar | Sakļaut sānjoslu |  |
| sidebar.expandSidebar | Expand sidebar | Izvērst sānjoslu |  |
| sidebar.collapse | Collapse | Sakļaut |  |

### 4.105. Sign out other devices (`signOutOthers.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| signOutOthers.done | Done. Other devices are being signed out. | Gatavs. Citas ierīces tiek izrakstītas. | Готово. Выполняется выход на других устройствах. |
| signOutOthers.confirm | Sign this account out on every other phone and computer? | Izrakstīt šo kontu visos citos tālruņos un datoros? | Выйти из этой учётной записи на всех других телефонах и компьютерах? |
| signOutOthers.button | Sign out everywhere else | Iziet visur citur | Выйти на всех остальных устройствах |
| signOutOthers.intro | For a lost or stolen phone: every other place this account is signed in is signed out. This device stays signed in. A device that is open right now is signed out within the hour. | Pazaudētam vai nozagtam tālrunim: visās citās vietās, kur šis konts ir pieteicies, tas tiek izrakstīts. Šī ierīce paliek pieteikusies. Ierīce, kas pašlaik ir atvērta, tiek izrakstīta stundas laikā. | Для потерянного или украденного телефона: везде, где выполнен вход в эту учётную запись, будет выполнен выход. На этом устройстве вход сохраняется. Устройство, открытое прямо сейчас, выйдет в течение часа. |
| signOutOthers.title | Sign out on all other devices | Iziet visās citās ierīcēs | Выйти на всех других устройствах |

### 4.106. Sign-in (`auth.*`, 38)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| auth.clinicNameIsRequired | Clinic name is required | Jānorāda klīnikas nosaukums |  |
| auth.couldNotCreateTheClinic | Could not create the clinic | Klīniku neizdevās izveidot |  |
| auth.setUpYourClinic | Set up your clinic | Iestatiet savu klīniku |  |
| auth.enterTheClinicSDetailsThey | Enter the clinic’s details. They appear on invoices and reports. | Ievadiet klīnikas datus. Tie parādās rēķinos un pārskatos. |  |
| auth.clinicName | Clinic name * | Klīnikas nosaukums * |  |
| auth.clinicName2 | Clinic name | Klīnikas nosaukums |  |
| auth.address | Address | Adrese |  |
| auth.streetNumber | Street, number | Iela, numurs |  |
| auth.city | City | Pilsēta |  |
| auth.postcode | Postcode | Pasta indekss |  |
| auth.phone | Phone | Tālrunis |  |
| auth.email | Email | E-pasts |  |
| auth.infoClinicCom | info@clinic.com | info@clinic.com |  |
| auth.registryCode | Registry code | Reģistrācijas numurs |  |
| auth.vATNumber | VAT number | PVN numurs |  |
| auth.bank | Bank | Banka |  |
| auth.createClinicAndStart | Create clinic and start | Izveidot klīniku un sākt |  |
| auth.youCanChangeAllOfThis | You can change all of this later in Settings. | To visu vēlāk var mainīt sadaļā Iestatījumi. |  |
| auth.somethingWentWrong | Something went wrong | Kaut kas nogāja greizi |  |
| auth.wrongUsernameOrPassword | Wrong username or password | Nepareizs lietotājvārds vai parole |  |
| auth.enterAValidUsernameOrEmail | Enter a valid username or email address | Ievadiet derīgu lietotājvārdu vai e-pasta adresi |  |
| auth.signInWithYourAccount | Sign in with your account | Piesakieties ar savu kontu |  |
| auth.usernameOrEmail | Username or email | Lietotājvārds vai e-pasts |  |
| auth.technicianOrNameClinicCom | technician@tal or name@clinic.com | technician@tal vai name@clinic.com |  |
| auth.password | Password | Parole |  |
| auth.signIn | Sign in | Pieteikties |  |
| auth.accountsAreCreatedByTheClinic | Accounts are created by the clinic administrator | Kontus izveido klīnikas administrators |  |
| auth.forgotPassword | Forgot password? | Aizmirsāt paroli? |  |
| auth.resetTitle | Set a new password | Iestatiet jaunu paroli |  |
| auth.resetHelp | Type the e-mail address you sign in with. Wivo sends it a link to set a new password. | Ierakstiet e-pasta adresi, ar kuru piesakāties. Wivo uz to nosūtīs saiti jaunas paroles iestatīšanai. |  |
| auth.sendLink | Send link | Nosūtīt saiti |  |
| auth.backToSignIn | Back to sign in | Atpakaļ uz pieteikšanos |  |
| auth.resetUsername | Username accounts reset their password through the clinic administrator: ask them to set a new one. | Kontiem ar lietotājvārdu paroli atjauno klīnikas administrators: palūdziet, lai viņš iestata jaunu. |  |
| auth.enterAValidEmail | Enter a valid e-mail address | Ievadiet derīgu e-pasta adresi |  |
| auth.resetNoConnection | Wivo could not be reached. Check the internet connection and try again. | Neizdevās sazināties ar Wivo. Pārbaudiet interneta savienojumu un mēģiniet vēlreiz. |  |
| auth.resetSent | If this address has a Wivo account, a link to set a new password is on its way. Check your inbox. | Ja šai adresei ir Wivo konts, saite jaunas paroles iestatīšanai jau ir ceļā. Pārbaudiet iesūtni. |  |
| auth.resetTooOften | Too many requests. Wait a few minutes and try again. | Pārāk daudz pieprasījumu. Pagaidiet dažas minūtes un mēģiniet vēlreiz. |  |
| auth.usernameAtClinicHere | On this device, a username alone signs in at {code}. | Šajā ierīcē ar lietotājvārdu vien var pieteikties {code}. |  |

### 4.107. Sounds (`sound.*`, 12)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| sound.quietTo | Quiet until | Klusums līdz | Тишина до |
| sound.quietFrom | Quiet from | Klusums no | Тишина с |
| sound.quietHours | Quiet hours | Klusuma stundas | Тихие часы |
| sound.test | Test | Pārbaudīt | Проверить |
| sound.interfaceHint | Quiet clicks for switches, checkboxes, tabs, sliders and dragging cards. Off by default. | Klusi klikšķi slēdžiem, izvēles rūtiņām, cilnēm, slīdņiem un kartīšu vilkšanai. Pēc noklusējuma izslēgti. | Тихие щелчки для переключателей, флажков, вкладок, ползунков и перетаскивания карточек. По умолчанию выключены. |
| sound.interfaceSounds | Interface sounds | Saskarnes skaņas | Звуки интерфейса |
| sound.notificationHint | New messages, mentions, shared jobs, hand-overs, uploads finished or failed. | Jaunas ziņas, pieminējumi, kopīgoti darbi, nodošanas, pabeigtas vai neizdevušās augšupielādes. | Новые сообщения, упоминания, общие работы, передачи, завершённые или неудавшиеся загрузки. |
| sound.notificationSounds | Notification sounds | Paziņojumu skaņas | Звуки уведомлений |
| sound.volume | Volume | Skaļums | Громкость |
| sound.soundsOn | Sounds on | Skaņas ieslēgtas | Звуки включены |
| sound.intro | For this computer only. A sound never says anything on its own — whatever it accompanies is always on screen too. | Tikai šim datoram. Skaņa pati neko nepasaka — viss, ko tā pavada, vienmēr ir redzams arī ekrānā. | Только для этого компьютера. Звук никогда не сообщает ничего сам по себе — то, что он сопровождает, всегда видно и на экране. |
| sound.sounds | Sounds | Skaņas | Звуки |

### 4.108. Stage icons (`stageIcon.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stageIcon.pick | Icon | Ikona |  |
| stageIcon.auto | By its name | Pēc nosaukuma |  |
| stageIcon.none | No icon | Bez ikonas |  |
| stageIcon.forStage | Icon for {stage} | Posma {stage} ikona |  |

### 4.109. Stage rules (`stageRules.*`, 7)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stageRules.allow | Allow | Atļaut | Разрешить |
| stageRules.to | To stage | Uz posmu | На этап |
| stageRules.from | From stage | No posma | С этапа |
| stageRules.remove | Remove | Noņemt | Удалить |
| stageRules.customRules | A partner may make exactly these moves, and only from a stage assigned to them: | Partneris drīkst veikt tieši šīs pārvietošanas un tikai no posma, kas tam piešķirts: | Партнёр может делать ровно эти перемещения, и только с назначенного ему этапа: |
| stageRules.defaultRule | No rules yet, so a partner can only hand its own stage over to the next one (the › button). Add a rule to allow other moves; rules replace this default. | Noteikumu vēl nav, tāpēc partneris var tikai nodot savu posmu nākamajam (poga ›). Pievienojiet noteikumu, lai atļautu citas pārvietošanas; noteikumi aizstāj šo noklusējumu. | Правил пока нет, поэтому партнёр может только передать свой этап следующему (кнопка ›). Добавьте правило, чтобы разрешить другие перемещения; правила заменяют это поведение по умолчанию. |
| stageRules.partnerMoves | Stage moves a partner may make | Posmu pārvietošanas, ko partneris drīkst veikt | Перемещения по этапам, разрешённые партнёру |

### 4.110. Step due dates (`stepDue.*`, 16)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stepDue.due | Due {date} | Termiņš {date} |  |
| stepDue.overdue | Overdue · {date} | Nokavēts · {date} |  |
| stepDue.label | Due date | Termiņš |  |
| stepDue.date | Date | Datums |  |
| stepDue.time | Time | Laiks |  |
| stepDue.byHand | Set by hand: it stays when the job's due date moves. | Iestatīts manuāli: tas paliek, kad darba termiņš mainās. |  |
| stepDue.proposed | Proposed backwards from the job's due date; it moves with it. | Piedāvāts, rēķinot atpakaļ no darba termiņa; mainās līdz ar to. |  |
| stepDue.noJobDue | The job has no due date, so none is proposed. | Darbam nav termiņa, tāpēc nekas netiek piedāvāts. |  |
| stepDue.useProposed | Use the proposed date ({date}) | Izmantot piedāvāto datumu ({date}) |  |
| stepDue.skippedNone | A skipped step has no due date. | Izlaistam posmam nav termiņa. |  |
| stepDue.wizardHelp | Each step's due date is proposed backwards from the job's due date, from how long the steps usually take in this lab. Click a step to change its date. | Katra posma termiņš tiek piedāvāts, rēķinot atpakaļ no darba termiņa pēc tā, cik ilgi posmi šajā laboratorijā parasti aizņem. Noklikšķiniet uz posma, lai mainītu tā datumu. |  |
| stepDue.plan | Plan step dates | Plānot posmu datumus |  |
| stepDue.editHelp | Step due dates are proposed backwards from the job's due date, from how long the steps usually take in this lab. A date set by hand stays when the job's due date moves. | Posmu termiņi tiek piedāvāti, rēķinot atpakaļ no darba termiņa pēc tā, cik ilgi posmi šajā laboratorijā parasti aizņem. Manuāli iestatīts datums paliek, kad darba termiņš mainās. |  |
| stepDue.editHelpNoDue | The job has no due date: click a step to set its date by hand. | Darbam nav termiņa: noklikšķiniet uz posma, lai iestatītu tā datumu manuāli. |  |
| stepDue.card | {step} · due {date} | {step} · termiņš {date} |  |
| stepDue.cardOverdue | {step} overdue · {date} | {step} nokavēts · {date} |  |

### 4.111. Step lines (`stepLine.*`, 8)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stepLine.reassign | Give to someone else | Nodot citam |  |
| stepLine.giveTo | Give to… | Nodot… |  |
| stepLine.give | Give | Nodot |  |
| stepLine.remove | Remove | Noņemt |  |
| stepLine.reason | Reason | Iemesls |  |
| stepLine.cancelledJob | Job cancelled: check this line | Darbs atcelts: pārbaudiet šo rindu |  |
| stepLine.alsoByRule | Paid by a step and by a rule on this job | Par šo darbu maksā gan posms, gan noteikums |  |
| stepLine.undoneAfterPay | Step undone after payout | Posma atzīme atcelta pēc izmaksas |  |

### 4.112. Stock (`stock.*`, 142)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| stock.inStockN | {n} in stock | Noliktavā: {n} | На складе: {n} |
| stock.existingProduct | Existing product: {qty} in stock in {lots} lots. This lot is added to it. | Esošs produkts: noliktavā {qty}, {lots} partijās. Šī partija tiek pievienota tam. | Существующий продукт: на складе {qty}, партий: {lots}. Эта партия добавляется к нему. |
| stock.pickExisting | Already in stock: pick one to use the same product instead of a new spelling. | Jau ir noliktavā: izvēlieties kādu, lai izmantotu to pašu produktu, nevis jaunu rakstību. | Уже есть на складе: выберите его, чтобы использовать тот же продукт, а не новое написание. |
| stock.thresholdHelp | One number for the product: every lot of it counts together. Empty: no warning. | Viens skaitlis produktam: visas tā partijas tiek skaitītas kopā. Tukšs: bez brīdinājuma. | Одно число для продукта: все его партии считаются вместе. Пусто: без предупреждения. |
| stock.setThreshold | Warning | Brīdinājums | Предупреждение |
| stock.warnBelowN | warn below {n} | brīdināt, ja mazāk par {n} | предупредить ниже {n} |
| stock.productTotalLine | {qty} in {lots} lots | {qty}, {lots} partijās | {qty}, партий: {lots} |
| stock.productTotal | This product | Šis produkts | Этот продукт |
| stock.inThisLot | In this lot | Šajā partijā | В этой партии |
| stock.usedAfterExpiry | used after expiry | izmantots pēc derīguma termiņa beigām | использовано после срока годности |
| stock.expiredCannotUse | These goods have expired and cannot be used on a job. Write them off, or ask the owner or an admin to make an exception with a reason. | Šo preču derīguma termiņš ir beidzies, un tās nevar izmantot darbā. Norakstiet tās vai lūdziet īpašniekam vai administratoram izdarīt izņēmumu, norādot iemeslu. | Срок годности этого товара истёк, и его нельзя использовать в работе. Спишите его или попросите владельца или администратора сделать исключение с указанием причины. |
| stock.expiredNotOwner | Expired. It can be written off or returned, not used on a job. Only the owner or an admin can make an exception. | Derīguma termiņš beidzies. To var norakstīt vai atgriezt, bet ne izmantot darbā. Izņēmumu var izdarīt tikai īpašnieks vai administrators. | Срок годности истёк. Товар можно списать или вернуть, но не использовать в работе. Исключение может сделать только владелец или администратор. |
| stock.expiredOwner | Expired. It can be written off or returned; using it on a job needs your reason. | Derīguma termiņš beidzies. To var norakstīt vai atgriezt; lai to izmantotu darbā, vajag jūsu iemeslu. | Срок годности истёк. Товар можно списать или вернуть; для использования в работе нужна ваша причина. |
| stock.overrideHelp | Only the owner or an admin can do this. It is saved with your name and the reason, in the history and the audit log. | To var izdarīt tikai īpašnieks vai administrators. Tas tiek saglabāts ar jūsu vārdu un iemeslu vēsturē un audita žurnālā. | Это может сделать только владелец или администратор. Сохраняется с вашим именем и причиной в истории и журнале аудита. |
| stock.overrideReason | Why use expired goods? | Kāpēc izmantot preces ar beigušos termiņu? | Почему используется просроченный товар? |
| stock.jobRequiredHelp | Required for implants, abutments, bone material and membranes. The lot is linked to the job; only your clinic sees the link. | Obligāti implantiem, abatmentiem, kaulu materiālam un membrānām. Partija tiek piesaistīta darbam; saiti redz tikai jūsu klīnika. | Обязательно для имплантов, абатментов, костного материала и мембран. Партия связывается с работой; эту связь видит только ваша клиника. |
| stock.needThreshold | Enter a number of zero or more, or leave it empty for no warning. | Ierakstiet skaitli, kas ir nulle vai lielāks, vai atstājiet tukšu, ja brīdinājums nav vajadzīgs. | Введите число от нуля и больше или оставьте поле пустым, чтобы не предупреждать. |
| stock.needOverrideReason | These goods have expired. Write why they are still used. | Šo preču derīguma termiņš ir beidzies. Uzrakstiet, kāpēc tās tomēr tiek izmantotas. | Срок годности этого товара истёк. Напишите, почему он всё же используется. |
| stock.needWriteoffReason | Choose why it is written off. | Izvēlieties, kāpēc tas tiek norakstīts. | Выберите причину списания. |
| stock.needJob | Choose the job. This item can only be used on a job; otherwise write it off. | Izvēlieties darbu. Šo preci var izmantot tikai darbā; pretējā gadījumā norakstiet to. | Выберите работу. Эту позицию можно использовать только в работе; иначе спишите её. |
| stock.note | Note | Piezīme | Заметка |
| stock.chooseReason | Choose a reason | Izvēlieties iemeslu | Выберите причину |
| stock.writeOff | Write off | Norakstīt | Списать |
| stock.reasonReturned | Returned | Atgriezts | Возвращено |
| stock.reasonOpened | Packaging opened | Iepakojums atvērts | Упаковка вскрыта |
| stock.reasonExpired | Expired | Beidzies derīguma termiņš | Срок годности истёк |
| stock.reasonDamaged | Damaged | Bojāts | Повреждено |
| stock.kindWriteoff | Written off | Norakstīts | Списано |
| stock.writtenOff | Written off | Norakstīts | Списано |
| stock.keepThreshold | keep as it is | atstāt kā ir | оставить как есть |
| stock.warnBelowProduct | Warn when fewer than (this product, all lots) | Brīdināt, ja mazāk par (šis produkts, visas partijas) | Предупреждать, когда меньше (этот продукт, все партии) |
| stock.lowLine | {qty} left, warn below {min} | Atlicis {qty}, brīdināt, ja mazāk par {min} | Осталось {qty}, предупреждение ниже {min} |
| stock.runningLow | Running low | Beidzas | Заканчивается |
| stock.categoryMembrane | Membrane | Membrāna | Мембрана |
| stock.whyDifferent | Why is it different? | Kāpēc atšķiras? | Почему отличается? |
| stock.whoseGoods | Whose goods? | Kam pieder preces? | Чей товар? |
| stock.warnLow | Fewer left than the warning threshold. | Atlicis mazāk par brīdinājuma slieksni. | Осталось меньше порога предупреждения. |
| stock.warnExpiry | Expires within a month, or has expired. | Derīguma termiņš beidzas mēneša laikā vai jau ir beidzies. | Срок годности истекает в течение месяца или уже истёк. |
| stock.warnConsignment | Consignment due within a month: use, return or buy out. | Konsignācijas termiņš mēneša laikā: izmantojiet, atgrieziet vai izpērciet. | Срок консигнации истекает в течение месяца: используйте, верните или выкупите. |
| stock.warnBelow | Warn when fewer than | Brīdināt, ja mazāk par | Предупреждать, когда меньше |
| stock.used | Used | Izmantots | Использовано |
| stock.useOnJob | Use on a job | Izmantot darbā | Использовать в работе |
| stock.tabPartner | Our goods at partners | Mūsu preces pie partneriem | Наш товар у партнёров |
| stock.tabItems | Goods | Preces | Товары |
| stock.tabInventory | Inventory | Inventarizācija | Инвентаризация |
| stock.system | System | Sistēma | Система |
| stock.supplierName | Supplier name | Piegādātāja nosaukums | Название поставщика |
| stock.supplierConsignment | Consignment from a supplier | Konsignācija no piegādātāja | Консигнация от поставщика |
| stock.stock | Stock | Noliktava | Склад |
| stock.startCount | Start a count | Sākt inventarizāciju | Начать пересчёт |
| stock.size | Size | Izmērs | Размер |
| stock.showEmpty | Show empty and archived | Rādīt tukšās un arhivētās | Показать пустые и архивные |
| stock.search | Search item, lot or supplier | Meklēt preci, partiju vai piegādātāju | Поиск позиции, партии или поставщика |
| stock.schedule | Inventory schedule | Inventarizācijas grafiks | График инвентаризации |
| stock.saved | Saved | Saglabāts | Сохранено |
| stock.saveCount | Save the count | Saglabāt inventarizāciju | Сохранить пересчёт |
| stock.save | Save | Saglabāt | Сохранить |
| stock.returnedOrBought | Returned or bought | Atgriezts vai izpirkts | Возвращено или выкуплено |
| stock.returnToOwner | Return to owner | Atgriezt īpašniekam | Вернуть владельцу |
| stock.remaining | Remaining | Atlicis | Осталось |
| stock.received | Received | Saņemts | Получено |
| stock.receiveMore | More arrived | Pienāca vēl | Поступило ещё |
| stock.reason | Reason | Iemesls | Причина |
| stock.quantity | Quantity | Daudzums | Количество |
| stock.product | Product or catalogue no. | Produkts vai kataloga nr. | Продукт или номер по каталогу |
| stock.pastCounts | Past counts | Iepriekšējās inventarizācijas | Прошлые пересчёты |
| stock.partnerHelp | Your goods on partners' shelves, where the partnership shares stock. You see how many were used, not on which job. | Jūsu preces partneru plauktos, ja partnerība kopīgo noliktavu. Jūs redzat, cik izmantots, bet ne kurā darbā. | Ваш товар на полках партнёров, если партнёрство использует общий склад. Вы видите, сколько использовано, но не в какой работе. |
| stock.partnerConsignment | Consignment from a partner | Konsignācija no partnera | Консигнация от партнёра |
| stock.partner | Partner | Partneris | Партнёр |
| stock.owner | Owner | Īpašnieks | Владелец |
| stock.ownGoods | Own goods | Savas preces | Собственный товар |
| stock.nothingCounted | Count at least one item. | Saskaitiet vismaz vienu preci. | Пересчитайте хотя бы одну позицию. |
| stock.noWarning | no warning | bez brīdinājuma | без предупреждения |
| stock.noSchedule | No schedule yet. Set how often you count, and Wivo reminds you when it is time. | Grafika vēl nav. Iestatiet, cik bieži skaitāt, un Wivo atgādinās, kad būs laiks. | Графика пока нет. Укажите, как часто вы пересчитываете, и Wivo напомнит, когда придёт время. |
| stock.noMatches | Nothing matches. | Nekas neatbilst. | Ничего не найдено. |
| stock.noCountsYet | No counts yet. | Inventarizāciju vēl nav. | Пересчётов пока нет. |
| stock.nextCountOn | Next count: {date} | Nākamā inventarizācija: {date} | Следующий пересчёт: {date} |
| stock.nextCount | Next count | Nākamā inventarizācija | Следующий пересчёт |
| stock.needSupplier | Enter the supplier's name. | Ierakstiet piegādātāja nosaukumu. | Введите название поставщика. |
| stock.needReason | A correction needs a reason. | Korekcijai vajag iemeslu. | Для корректировки нужна причина. |
| stock.needQty | Enter a quantity above zero. | Ierakstiet daudzumu, kas lielāks par nulli. | Введите количество больше нуля. |
| stock.needPartner | Choose the partner who owns the goods. | Izvēlieties partneri, kuram pieder preces. | Выберите партнёра, которому принадлежит товар. |
| stock.needNextDue | Choose the date of the next count. | Izvēlieties nākamās inventarizācijas datumu. | Выберите дату следующего пересчёта. |
| stock.needName | Enter a manufacturer or a product name. | Ierakstiet ražotāju vai produkta nosaukumu. | Введите производителя или название продукта. |
| stock.needLot | The lot number is required. | Partijas numurs ir obligāts. | Номер партии обязателен. |
| stock.needExpiry | The expiry date is required. | Derīguma termiņš ir obligāts. | Срок годности обязателен. |
| stock.needChange | Enter a whole number other than zero. | Ierakstiet veselu skaitli, kas nav nulle. | Введите целое число, отличное от нуля. |
| stock.manufacturer | Manufacturer | Ražotājs | Производитель |
| stock.lowStock | Low stock | Maz noliktavā | Мало на складе |
| stock.lot | Lot | Partija | Партия |
| stock.loading | Loading… | Ielādē… | Загрузка… |
| stock.kindUse | Used | Izmantots | Использовано |
| stock.kindReturn | Returned | Atgriezts | Возвращено |
| stock.kindIn | Received | Saņemts | Получено |
| stock.kindBuy | Bought out | Izpirkts | Выкуплено |
| stock.kindAdjust | Correction | Korekcija | Корректировка |
| stock.jobNotLoaded | a job not in the list | darbs, kas nav sarakstā | работа не из списка |
| stock.jobHelp | Optional. The lot is then linked to that job. Only your clinic sees the link. | Nav obligāti. Partija tad tiek piesaistīta šim darbam. Saiti redz tikai jūsu klīnika. | Необязательно. Партия тогда связывается с этой работой. Эту связь видит только ваша клиника. |
| stock.job | Job | Darbs | Работа |
| stock.item | Item | Prece | Позиция |
| stock.inStock | In stock | Noliktavā | На складе |
| stock.history | History | Vēsture | История |
| stock.fromCount | from a count | no inventarizācijas | из пересчёта |
| stock.findJob | Job code or patient | Darba kods vai pacients | Код работы или пациент |
| stock.expiry | Expiry date | Derīguma termiņš | Срок годности |
| stock.expected | Expected | Sagaidāms | Ожидается |
| stock.empty | No goods in stock yet. Add the first ones with “Add goods”. | Noliktavā vēl nav preču. Pievienojiet pirmās ar „Pievienot preces“. | На складе пока нет товаров. Добавьте первые через «Добавить товар». |
| stock.edit | Edit | Labot | Изменить |
| stock.differenceNeedsReason | {item}: a difference needs a reason. | {item}: atšķirībai vajag iemeslu. | {item}: для расхождения нужна причина. |
| stock.countedOf | {n} of {total} counted | Saskaitīts {n} no {total} | Пересчитано {n} из {total} |
| stock.countedFor | Counted: {item} | Saskaitīts: {item} | Пересчитано: {item} |
| stock.counted | Counted | Saskaitīts | Пересчитано |
| stock.countSummary | {items} items counted, {diffs} differences | Saskaitītas preces: {items}, atšķirības: {diffs} | Пересчитано позиций: {items}, расхождений: {diffs} |
| stock.countNow | Count now | Skaitīt tagad | Пересчитать сейчас |
| stock.countHelp | Type in what is on the shelf. Leave a row empty if you did not count it. Every difference needs a reason. | Ierakstiet, kas ir plauktā. Atstājiet rindu tukšu, ja to neskaitījāt. Katrai atšķirībai vajag iemeslu. | Введите, что лежит на полке. Оставьте строку пустой, если вы её не пересчитывали. Для каждого расхождения нужна причина. |
| stock.countEvery | Count every (months) | Skaitīt ik pēc (mēnešiem) | Пересчитывать каждые (месяцев) |
| stock.countDueTitle | Time for a stock count | Laiks inventarizācijai | Пора провести инвентаризацию |
| stock.countDueSince | It was due on {date}. Count what is on the shelf and save it in Stock → Inventory. | Termiņš bija {date}. Saskaitiet, kas ir plauktā, un saglabājiet to sadaļā Noliktava → Inventarizācija. | Срок был {date}. Пересчитайте, что лежит на полке, и сохраните в Склад → Инвентаризация. |
| stock.count | Count | Inventarizācija | Пересчёт |
| stock.correct | Correct | Koriģēt | Скорректировать |
| stock.consignmentUntil | Consignment, due {date} | Konsignācija, termiņš {date} | Консигнация, срок {date} |
| stock.consignmentHelp | Due in three months unless you set another date. A month before it, the goods turn red. | Termiņš ir pēc trim mēnešiem, ja neiestatāt citu datumu. Mēnesi pirms tā preces kļūst sarkanas. | Срок — три месяца, если вы не укажете другую дату. За месяц до него товар становится красным. |
| stock.consignmentFromUntil | Consignment from {owner}, due {date} | Konsignācija no {owner}, termiņš {date} | Консигнация от {owner}, срок {date} |
| stock.consignmentDue | Consignment due | Konsignācijas termiņš | Срок консигнации |
| stock.close | Close | Aizvērt | Закрыть |
| stock.choosePartner | Choose a partner | Izvēlieties partneri | Выберите партнёра |
| stock.changeHelp | Negative takes away, positive adds. For a full count, use Inventory. | Negatīvs skaitlis atņem, pozitīvs pieskaita. Pilnai inventarizācijai izmantojiet Inventarizāciju. | Отрицательное число убирает, положительное добавляет. Для полного пересчёта используйте Инвентаризацию. |
| stock.changeBy | Change by | Mainīt par | Изменить на |
| stock.change | Change | Mainīt | Изменить |
| stock.categoryOther | Other | Cits | Другое |
| stock.categoryImplant | Implant | Implants | Имплант |
| stock.categoryBone | Bone material | Kaulu materiāls | Костный материал |
| stock.categoryAbutment | Abutment | Abatments | Абатмент |
| stock.category | Category | Kategorija | Категория |
| stock.cancel | Cancel | Atcelt | Отмена |
| stock.buyOutHelp | The goods become your own, with the same lot and expiry date. | Preces kļūst par jūsu pašu precēm, ar to pašu partiju un derīguma termiņu. | Товар становится вашим собственным, с той же партией и сроком годности. |
| stock.buyOut | Buy out | Izpirkt | Выкупить |
| stock.at | At | Atrodas pie | У кого |
| stock.archived | archived | arhivēts | в архиве |
| stock.archive | Archive | Arhivēt | В архив |
| stock.allCategories | All categories | Visas kategorijas | Все категории |
| stock.addGoods | Add goods | Pievienot preces | Добавить товар |

### 4.113. Table view (`tableView.*`, 54)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| tableView.allPayments | All payments | Visi maksājumi |  |
| tableView.unpaid | Unpaid | Neapmaksāts |  |
| tableView.partlyPaid | Partly paid | Daļēji apmaksāts |  |
| tableView.overdue | Overdue | Kavēts |  |
| tableView.paid | Paid | Apmaksāts |  |
| tableView.allRevisions | All revisions | Visi pārtaisījumi |  |
| tableView.hasRevisions | Has revisions | Ir pārtaisījumi |  |
| tableView.revisionWithNoReason | Revision with no reason | Pārtaisījums bez iemesla |  |
| tableView.allDates | All dates | Visi datumi |  |
| tableView.thisWeek | This week | Šonedēļ |  |
| tableView.thisMonth | This month | Šomēnes |  |
| tableView.lastMonth | Last month | Pagājušajā mēnesī |  |
| tableView.dOverdue |  · {daysLate} d overdue |  · kavēts {daysLate} d |  |
| tableView.partlyPaid2 |  · partly paid |  · daļēji apmaksāts |  |
| tableView.clearSearch | Clear search | Notīrīt meklēšanu |  |
| tableView.all | All | Visi |  |
| tableView.workType | Work type | Darba veids |  |
| tableView.debtor | Debtor | Parādnieks |  |
| tableView.removeFilter | Remove filter: {name} | Noņemt filtru: {name} |  |
| tableView.exportToCSVRowRows | `({ filtered }: Params) => `Export ${filtered.length} ${filtered.length === 1 ? 'row' : 'rows'} to CSV`` | `({ filtered }: Params) => `Eksportēt ${count(filtered.length, 'rindu', 'rindas')} uz CSV`` | `({ filtered }: Params) => `Экспортировать ${filtered.length} ${ruPlural(filtered.length, 'строку', 'строки', 'строк')} в CSV`` |
| tableView.clearFilters | Clear filters | Notīrīt filtrus |  |
| tableView.selected | {size} selected | Atlasīti: {size} |  |
| tableView.changeStatus | Change status: | Mainīt statusu: |  |
| tableView.doneBy | Done by: | Izpildītājs: |  |
| tableView.assign | Assign… | Piešķirt… |  |
| tableView.unnamed | Unnamed | Bez vārda |  |
| tableView.remove | — remove — | — noņemt — |  |
| tableView.designer | Designer: | Dizainers: |  |
| tableView.delete | Delete {size}? | Dzēst {size}? |  |
| tableView.yes | Yes | Jā |  |
| tableView.no | No | Nē |  |
| tableView.delete2 | Delete | Dzēst |  |
| tableView.cancel | Cancel | Atcelt |  |
| tableView.status | Status | Statuss |  |
| tableView.date | Date | Datums |  |
| tableView.patient | Patient | Pacients |  |
| tableView.job | Job | Darbs |  |
| tableView.material | Material | Materiāls |  |
| tableView.shade | Shade | Tonis |  |
| tableView.teeth | Teeth | Zobi |  |
| tableView.dueDate | Due date | Termiņš |  |
| tableView.price | Price | Cena |  |
| tableView.revisions | Revisions | Pārtaisījumi |  |
| tableView.noResults | No results | Nav rezultātu |  |
| tableView.noJobsAddedYet | No jobs added yet | Darbi vēl nav pievienoti |  |
| tableView.edit | Edit | Rediģēt |  |
| tableView.rushJob | Rush job | Steidzams darbs |  |
| tableView.balance | balance {outstanding} € | atlikums {outstanding} € |  |
| tableView.more | +{overflow} more | + vēl {overflow} |  |
| tableView.jobJobs | `({ filtered }: Params) => `${filtered.length} ${filtered.length === 1 ? 'job' : 'jobs'}`` | `({ filtered }: Params) => count(filtered.length, 'darbs', 'darbi')` | `({ filtered }: Params) => `${filtered.length} ${ruPlural(filtered.length, 'работа', 'работы', 'работ')}`` |
| tableView.filteredFrom |  (filtered from {jobsCount}) |  (atlasīti no {jobsCount}) |  |
| tableView.selected2 |  · {size} selected |  · atlasīti: {size} |  |
| tableView.received | Received | Saņemts |  |
| tableView.markSelectedJobsAsPaid | Mark selected jobs as paid | Atzīmēt atlasītos darbus kā apmaksātus |  |

### 4.114. Team (`team.*`, 57)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| team.errorSignIn | Your sign-in has run out. Sign in again. | Jūsu pieteikšanās ir beigusies. Piesakieties vēlreiz. | Срок вашего входа истёк. Войдите снова. |
| team.errorBadRequest | Check the fields and try again. | Pārbaudiet laukus un mēģiniet vēlreiz. | Проверьте поля и попробуйте снова. |
| team.errorMfa | Sign in with your second factor first. | Vispirms piesakieties ar otro faktoru. |  |
| team.errorNotAllowed | Only the clinic's owner can do this. | To var darīt tikai klīnikas īpašnieks. | Это может сделать только владелец клиники. |
| team.errorNotAllowedHere | This test copy sends e-mail only to allowed addresses. | Šī testa kopija sūta e-pastu tikai uz atļautām adresēm. | Эта тестовая копия отправляет письма только на разрешённые адреса. |
| team.errorMailNotSetUp | E-mail is not set up for Wivo yet, so no invite can be sent. Add the person without e-mail, or try again later. | E-pasts Wivo vēl nav iestatīts, tāpēc uzaicinājumu nevar nosūtīt. Pievienojiet cilvēku bez e-pasta vai mēģiniet vēlāk. | Эл. почта для Wivo ещё не настроена, поэтому приглашение отправить нельзя. Добавьте человека без эл. почты или попробуйте позже. |
| team.errorEmailTaken | This address already has a Wivo account. | Šai adresei jau ir Wivo konts. | С этим адресом уже есть учётная запись Wivo. |
| team.errorUsernameTaken | This username is already taken in your clinic. | Šis lietotājvārds jūsu klīnikā jau ir aizņemts. | Это имя пользователя уже занято в вашей клинике. |
| team.errorWeakPassword | The password is too weak. Make it longer. | Parole ir pārāk vāja. Padariet to garāku. | Пароль слишком слабый. Сделайте его длиннее. |
| team.errorNotPending | This invite has already been accepted. | Šis uzaicinājums jau ir pieņemts. | Это приглашение уже принято. |
| team.errorHasEmail | Your account already has an e-mail address. | Jūsu kontam jau ir e-pasta adrese. | У вашей учётной записи уже есть адрес эл. почты. |
| team.errorMailFailed | The e-mail did not go out. Try again in a moment. | E-pasts netika nosūtīts. Pēc brīža mēģiniet vēlreiz. | Письмо не отправилось. Попробуйте ещё раз чуть позже. |
| team.errorFailed | That did not work. Try again in a moment. | Tas neizdevās. Pēc brīža mēģiniet vēlreiz. | Не получилось. Попробуйте ещё раз чуть позже. |
| team.usernameRule | 2–32 characters: lower-case letters, digits, dot, dash or underscore; starts with a letter or digit. | 2–32 rakstzīmes: mazie burti, cipari, punkts, defise vai pasvītra; sākas ar burtu vai ciparu. | 2–32 символа: строчные латинские буквы, цифры, точка, дефис или подчёркивание; начинается с буквы или цифры. |
| team.passwordRule | At least {n} characters. | Vismaz {n} rakstzīmes. | Не менее {n} символов. |
| team.usernameLogin | Username: {login} | Lietotājvārds: {login} | Имя пользователя: {login} |
| team.withEmail | With e-mail | Ar e-pastu | С эл. почтой |
| team.withoutEmail | Without e-mail | Bez e-pasta | Без эл. почты |
| team.email | E-mail | E-pasts | Эл. почта |
| team.emailPlaceholder | name@clinic.com | vards@klinika.lv | name@clinic.com |
| team.inviteHelp | Wivo sends an invite. The person sets their own password and sign-in code, and can reset the password by e-mail later. | Wivo nosūta uzaicinājumu. Cilvēks pats iestata savu paroli un pieteikšanās kodu, un vēlāk var atjaunot paroli pa e-pastu. | Wivo отправит приглашение. Человек сам задаст пароль и код для входа и позже сможет сбросить пароль по эл. почте. |
| team.language | Language of the e-mails | E-pastu valoda | Язык писем |
| team.sendInvite | Send invite | Nosūtīt uzaicinājumu | Отправить приглашение |
| team.invitedHelp | An invite went to {email}. The link works once, for 24 hours. Until it is accepted, the person's row says so, with "Send again". | Uzaicinājums nosūtīts uz {email}. Saite darbojas vienu reizi, 24 stundas. Kamēr tas nav pieņemts, cilvēka rindā tas ir norādīts kopā ar „Sūtīt vēlreiz“. | Приглашение отправлено на {email}. Ссылка действует один раз, 24 часа. Пока приглашение не принято, это видно в строке человека, с кнопкой «Отправить снова». |
| team.invitedNoMail | The account is made and in your clinic, but the e-mail did not go out. Open the person in the list and choose "Send again". | Konts ir izveidots un pievienots jūsu klīnikai, bet e-pasts netika nosūtīts. Atveriet cilvēku sarakstā un izvēlieties „Sūtīt vēlreiz“. | Учётная запись создана и добавлена в вашу клинику, но письмо не отправилось. Откройте человека в списке и выберите «Отправить снова». |
| team.login | Login | Pieteikšanās | Логин |
| team.loginHelp | On this clinic's computers, "{name}" alone is enough once someone from the clinic has signed in there. | Šīs klīnikas datoros pietiek ar „{name}“, kad kāds no klīnikas tur jau ir pieteicies. | На компьютерах этой клиники достаточно одного «{name}», если там уже входил кто-то из клиники. |
| team.invitePending | Invite not accepted yet | Uzaicinājums vēl nav pieņemts | Приглашение ещё не принято |
| team.invitePendingHelp | The invite to {email} has not been accepted yet. | Uzaicinājums uz {email} vēl nav pieņemts. | Приглашение на {email} ещё не принято. |
| team.verified | Verified | Apstiprināts | Подтверждено |
| team.authenticator | Authenticator | Autentifikators | Аутентификатор |
| team.noAuthenticator | No authenticator | Nav autentifikatora | Нет аутентификатора |
| team.sendAgain | Send again | Sūtīt vēlreiz | Отправить снова |
| team.sending | Sending… | Sūta… | Отправка… |
| team.creating | Creating… | Izveido… | Создание… |
| team.errorNoAnswer | No answer from the server yet. Look at the Team list before trying again: the invite may already have gone. | Serveris vēl nav atbildējis. Pirms mēģināt vēlreiz, apskatiet komandas sarakstu: uzaicinājums, iespējams, jau ir nosūtīts. | Сервер пока не ответил. Прежде чем пробовать снова, посмотрите список команды: приглашение, возможно, уже отправлено. |
| team.accountsUnavailable | How each member signs in could not be loaded, so logins, waiting invites and “Send again” are not shown. | Neizdevās ielādēt, kā katrs komandas loceklis piesakās, tāpēc pieteikšanās vārdi, gaidošie uzaicinājumi un „Sūtīt vēlreiz“ netiek rādīti. | Не удалось загрузить, как входит каждый участник, поэтому логины, ожидающие приглашения и «Отправить снова» не показаны. |
| team.emailAccountPassword | {email} can also choose a new password themselves: “Forgot password?” on the sign-in screen. | {email} var arī pats izvēlēties jaunu paroli: „Aizmirsāt paroli?“ pieteikšanās ekrānā. | {email} может и сам(а) выбрать новый пароль: «Забыли пароль?» на экране входа. |
| team.sentAgain | Sent. | Nosūtīts. | Отправлено. |
| team.addEmailTitle | Add an e-mail address | Pievienot e-pasta adresi | Добавить адрес эл. почты |
| team.addEmailSend | Send link | Nosūtīt saiti | Отправить ссылку |
| team.addEmailHelp | A link goes to that address. Once you open it, you sign in with the address and can reset your own password. | Uz šo adresi tiek nosūtīta saite. Kad to atvērsiet, jūs piesakāties ar šo adresi un varat pats atjaunot savu paroli. | На этот адрес придёт ссылка. Когда вы её откроете, вы будете входить с этим адресом и сможете сами сбрасывать пароль. |
| team.addEmailSent | A link is on its way to {email}. Open it to finish; until then you sign in as before. | Saite ir ceļā uz {email}. Atveriet to, lai pabeigtu; līdz tam jūs piesakāties kā līdz šim. | Ссылка отправлена на {email}. Откройте её, чтобы завершить; до тех пор вы входите как раньше. |
| team.technicianPreset | Technician defaults | Zobu tehniķa noklusējumi | Права техника по умолчанию |
| team.technicianPresetHelp | Edit jobs and use stock; no money, no deleting, no other people's jobs or pay. | Labot darbus un lietot noliktavu; bez naudas, bez dzēšanas, bez citu cilvēku darbiem vai algām. | Редактирование работ и использование склада; без денег, без удаления, без чужих работ и оплаты. |
| team.technicianPresetConfirm | Replace this person's permissions with the technician defaults? | Aizstāt šī cilvēka atļaujas ar zobu tehniķa noklusējumiem? | Заменить права этого человека правами техника по умолчанию? |
| team.technicianPresetYes | Yes, replace | Jā, aizstāt | Да, заменить |
| team.rolePreset | Apply role | Piemērot lomu | Применить роль |
| team.rolePresetHelp | A starting point for the role: edit the permissions below afterwards. | Sākumpunkts lomai: pēc tam labojiet atļaujas zemāk. | Отправная точка для роли: затем настройте права ниже. |
| team.rolePresetConfirm | Replace this person's permissions with those of: {role}? | Aizstāt šī cilvēka atļaujas ar lomas atļaujām: {role}? | Заменить права этого человека правами роли: {role}? |
| team.roleTechnician | Technician | Zobu tehniķis | Техник |
| team.roleDoctor | Doctor | Ārsts | Врач |
| team.roleAccountant | Accountant | Grāmatvedis | Бухгалтер |
| team.roleSecretary | Secretary | Sekretārs | Секретарь |
| team.roleManager | Manager | Vadītājs | Менеджер |
| team.roleIt | IT | IT | IT |
| team.errorFreshCode | Enter a code from your authenticator app, then try again. | Ievadiet kodu no autentifikatora lietotnes un mēģiniet vēlreiz. |  |

### 4.115. Teeth (`teeth.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| teeth.labWork | Lab work | Laboratorijas darbs |  |
| teeth.treated | Treated | Ārstēts |  |
| teeth.healthy | Healthy | Vesels |  |
| teeth.missing | Missing | Trūkst |  |

### 4.116. Test copy banner (`testCopy.*`, 12)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| testCopy.production | config/test-copy.env points at PRODUCTION: refused, not connected | config/test-copy.env norāda uz RAŽOŠANAS VIDI: atteikts, nav savienots | config/test-copy.env указывает на PRODUCTION: отказано, не подключено |
| testCopy.missing | config/test-copy.env has no URL or anon key: not connected | config/test-copy.env nav URL vai anon atslēgas: nav savienots | В config/test-copy.env нет URL или anon key: не подключено |
| testCopy.notTestCopy | config/test-copy.env points at a project that is not the test copy: refused, not connected | config/test-copy.env norāda uz projektu, kas nav testa kopija: atteikts, nav savienots | config/test-copy.env указывает на проект, который не является тестовой копией: отказано, не подключено |
| testCopy.label | TEST COPY | TESTA KOPIJA | ТЕСТОВАЯ КОПИЯ |
| testCopy.fakeLabel | FAKE DATA | TESTA DATI |  |
| testCopy.devLabel | DEVELOPMENT BUILD | IZSTRĀDES VERSIJA | СБОРКА ДЛЯ РАЗРАБОТКИ |
| testCopy.devProduction | .env points at the production project: refused, not connected. Use npm run dev:test. | .env norāda uz ražošanas projektu: atteikts, nav savienots. Izmantojiet npm run dev:test. | .env указывает на рабочий проект (production): отказано, не подключено. Используйте npm run dev:test. |
| testCopy.licenceApi | the licence does not allow this server's address: refused, not connected | licence neatļauj šī servera adresi: atteikts, nav savienots | лицензия не разрешает адрес этого сервера: отказано, не подключено |
| testCopy.licenceLabel | LICENCE | LICENCE | ЛИЦЕНЗИЯ |
| testCopy.licenceConn | the licence connects to another server than this build's: refused, not connected | licence savienojas ar citu serveri nekā šī versija: atteikts, nav savienots |  |
| testCopy.productionRefused | this build points at a project Wivo no longer uses: refused, not connected | šī versija norāda uz projektu, ko Wivo vairs neizmanto: atteikts, nav savienots |  |
| testCopy.connectionLabel | CONNECTION | SAVIENOJUMS |  |

### 4.117. The case flow on the job page (`flow.*`, 58)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| flow.rebuild.title | The new workflow doesn't have some steps you changed | Jaunajā darbplūsmā nav dažu posmu, kurus mainījāt |  |
| flow.rebuild.body | Rebuild uses the new workflow and keeps every other change. These changes would be lost: | Pārbūve izmanto jauno darbplūsmu un saglabā visas pārējās izmaiņas. Šīs izmaiņas tiktu zaudētas: |  |
| flow.rebuild.keep | Keep my edits | Paturēt manas izmaiņas |  |
| flow.rebuild.rebuild | Rebuild | Pārbūvēt |  |
| flow.rebuild.keepMeans | Keep my edits: these items keep their steps as they are, without the new workflow. | Paturēt manas izmaiņas: šīs pozīcijas patur savus posmus tādus, kādi tie ir, bez jaunās darbplūsmas. |  |
| flow.lost.skipped | skipped | izlaists |  |
| flow.lost.unskipped | not skipped | nav izlaists |  |
| flow.lost.together | done together | veic kopā |  |
| flow.doTogether | Do together: {step} | Veikt kopā: {step} |  |
| flow.splitNode | Split {step} by item | Sadalīt „{step}” pa pozīcijām |  |
| flow.splitShort | Split | Sadalīt |  |
| flow.title | Steps | Posmi |  |
| flow.sub | Built from the items: each follows its work type's steps. | Veidots no pozīcijām: katra seko sava darba veida posmiem. |  |
| flow.allItems | All items | Visas pozīcijas |  |
| flow.nobody | Nobody yet | Vēl neviens |  |
| flow.state.done | Done | Pabeigts |  |
| flow.state.now | Now | Tagad |  |
| flow.state.waiting | Waiting | Gaida |  |
| flow.state.skipped | Skipped | Izlaists |  |
| flow.editNode | {step}, {items}: change this step | {step}, {items}: mainīt šo posmu |  |
| flow.doneOn | Mark {step} done ({items}) | Atzīmēt „{step}” kā pabeigtu ({items}) |  |
| flow.done | Mark done | Atzīmēt kā pabeigtu |  |
| flow.start | Start | Sākt |  |
| flow.startOn | Start {step} ({items}) | Sākt: {step} ({items}) |  |
| flow.started | Started | Sākts |  |
| flow.startedBy | Started by {name} | Sāka: {name} |  |
| flow.undo | Undo done | Atcelt „Pabeigts” |  |
| flow.undoOn | Undo done on {step} ({items}) | Atcelt „Pabeigts”: {step} ({items}) |  |
| flow.undoAsk | Undo done on {step}? | Atcelt „Pabeigts” posmam „{step}”? |  |
| flow.undoHelp | The job goes back to this step. Its pay that is not in a payout yet is removed; pay already paid out stays and is flagged for payroll. | Darbs atgriežas uz šo posmu. Tā apmaksa, kas vēl nav iekļauta izmaksā, tiek noņemta; jau izmaksātā apmaksa paliek un tiek atzīmēta algu aprēķinam. |  |
| flow.undoHelpOld | The job moves back to this step. Its pay that is not in a payout yet is removed; pay already paid out stays and is flagged for payroll. | Darbs pāriet atpakaļ uz šo posmu. Tā apmaksa, kas vēl nav iekļauta izmaksā, tiek noņemta; jau izmaksātā apmaksa paliek un tiek atzīmēta algu aprēķinam. |  |
| flow.close | Close | Aizvērt |  |
| flow.doneLocked | This step is done. Done steps stay as they are. | Šis posms ir pabeigts. Pabeigtie posmi paliek nemainīti. |  |
| flow.doer | Who does it | Kas to veic |  |
| flow.doerNow | Now: {who} | Tagad: {who} |  |
| flow.skip | Skip this step | Izlaist šo posmu |  |
| flow.unskip | Take the skip back | Atcelt izlaišanu |  |
| flow.split | Split by item | Sadalīt pa pozīcijām |  |
| flow.together | Do together with… | Veikt kopā ar… |  |
| flow.addAfter | Add a step after it | Pievienot posmu pēc tā |  |
| flow.chooseStep | Choose a step | Izvēlieties posmu |  |
| flow.add | Add | Pievienot |  |
| flow.empty | The steps appear here as you add work to the case. | Posmi parādās šeit, kad pievienojat darbus. |  |
| flow.noSteps | No steps yet: the job gets its workflow's steps. | Posmu vēl nav: darbs saņems savas darbplūsmas posmus. |  |
| flow.howSet | Each item follows its work type's steps. A step that items share with the same person is one box; where they differ, the flow branches. Click a step to change who does it, skip it, add a step, do it together or split it. | Katra pozīcija seko sava darba veida posmiem. Posms, ko pozīcijām veic viens un tas pats cilvēks, ir viens lodziņš; kur tie atšķiras, plūsma sazarojas. Noklikšķiniet uz posma, lai mainītu izpildītāju, to izlaistu, pievienotu posmu, veiktu kopā vai sadalītu. |  |
| flow.edit | Edit flow | Rediģēt plūsmu |  |
| flow.cancel | Cancel | Atcelt |  |
| flow.save | Save flow | Saglabāt plūsmu |  |
| flow.overall | Overall | Kopā |  |
| flow.stepsDone | {done} of {total} steps done | Pabeigti {done} no {total} posmiem |  |
| flow.now | Now | Tagad |  |
| flow.next | Next | Tālāk |  |
| flow.editHelp | Click a step to change it. Done steps stay as they are. Nothing is saved until you press Save flow. | Noklikšķiniet uz posma, lai to mainītu. Pabeigtie posmi paliek nemainīti. Nekas netiek saglabāts, kamēr nenospiežat „Saglabāt plūsmu”. |  |
| flow.due | Due {date} | Termiņš {date} |  |
| flow.noDue | No due date yet | Termiņš vēl nav norādīts |  |
| flow.changeOnStep2 | The steps are changed on step 2, under the chart. | Posmus maina 2. solī, zem shēmas. |  |
| flow.oneByOne | This job's steps are marked done one by one: open the job and press Done on the step. | Šī darba posmus atzīmē kā pabeigtus pa vienam: atveriet darbu un nospiediet „Pabeigts” pie posma. |  |
| flow.hideSkipped | Hide skipped steps ({n}) | Paslēpt izlaistos posmus ({n}) |  |

### 4.118. The invoice document (`invoiceDoc.*`, 18)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| invoiceDoc.reference | Reference: {reference} | Atsauce: {reference} | Ссылка: {reference} |
| invoiceDoc.payment | Payment | Maksājums | Оплата |
| invoiceDoc.outstanding | Outstanding | Neapmaksātā summa | Остаток к оплате |
| invoiceDoc.received | Received | Saņemts | Получено |
| invoiceDoc.totalDue | Total due | Kopā apmaksai | Итого к оплате |
| invoiceDoc.subtotal | Subtotal | Starpsumma | Промежуточный итог |
| invoiceDoc.amount | Amount | Summa | Сумма |
| invoiceDoc.unitPrice | Unit price | Vienības cena | Цена за единицу |
| invoiceDoc.quantity | Quantity | Daudzums | Количество |
| invoiceDoc.description | Description | Apraksts | Описание |
| invoiceDoc.payer | Payer | Maksātājs | Плательщик |
| invoiceDoc.cancelled | Cancelled | Atcelts | Аннулирован |
| invoiceDoc.dueDate | Due date | Apmaksas termiņš | Срок оплаты |
| invoiceDoc.date | Date | Datums | Дата |
| invoiceDoc.number | Number | Numurs | Номер |
| invoiceDoc.invoice | INVOICE | RĒĶINS | СЧЁТ |
| invoiceDoc.serviceDate | Date of service | Pakalpojuma datums | Дата оказания услуги |
| invoiceDoc.vatExempt | VAT exempt | Atbrīvots no PVN | Освобождено от НДС |

### 4.119. The patient's access copy (export) (`patientExport.*`, 100)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| patientExport.none | None. | Nav. | Нет. |
| patientExport.files | Files | Faili | Файлы |
| patientExport.due | Due | Termiņš | Срок |
| patientExport.shade | Shade | Tonis | Цвет |
| patientExport.material | Material | Materiāls | Материал |
| patientExport.teeth | Teeth | Zobi | Зубы |
| patientExport.work | Work | Darbs | Работа |
| patientExport.received | Received | Saņemts | Получено |
| patientExport.code | Code | Kods | Код |
| patientExport.jobs | Work | Darbi | Работы |
| patientExport.email | E-mail | E-pasts | Эл. почта |
| patientExport.phone | Phone | Tālrunis | Телефон |
| patientExport.dateOfBirth | Date of birth | Dzimšanas datums | Дата рождения |
| patientExport.details | Details | Dati | Данные |
| patientExport.madeBy | Prepared by {clinic} on {date} | Sagatavoja {clinic} {date} | Подготовлено: {clinic}, {date} |
| patientExport.notes | Notes | Piezīmes |  |
| patientExport.generalNote | General notes | Vispārīgas piezīmes |  |
| patientExport.ref | Reference | Atsauce |  |
| patientExport.status | Status | Statuss |  |
| patientExport.madeByCol | Made by | Izgatavoja |  |
| patientExport.price | Price | Cena |  |
| patientExport.statusHandedOver | Handed over | Nodots |  |
| patientExport.statusFitted | Fitted | Uzstādīts |  |
| patientExport.shadeTooth | {shade} (tooth) | {shade} (zobs) |  |
| patientExport.shadeStump | {shade} (stump) | {shade} (celms) |  |
| patientExport.referringDoctor | Referring doctor | Nosūtītājs ārsts |  |
| patientExport.clinic | Clinic | Klīnika |  |
| patientExport.visits | Visits | Vizītes |  |
| patientExport.visitDate | Date | Datums |  |
| patientExport.visitType | Visit | Vizīte |  |
| patientExport.visitDoctor | Doctor | Ārsts |  |
| patientExport.visitLength | Length | Ilgums |  |
| patientExport.visitNote | Note | Piezīme |  |
| patientExport.minutes | {n} min | {n} min |  |
| patientExport.treatmentPlans | Treatment plans | Ārstēšanas plāni |  |
| patientExport.consents | Consents | Piekrišanas |  |
| patientExport.marketing | Marketing | Mārketings |  |
| patientExport.health | Health notes | Veselības dati |  |
| patientExport.healthNote | Special category data (GDPR Art. 9). | Īpašu kategoriju dati (VDAR 9. pants). |  |
| patientExport.treatmentNotes | Treatment notes | Ārstēšanas piezīmes |  |
| patientExport.allergies | Allergies | Alerģijas |  |
| patientExport.materialPrefs | Material preferences | Materiālu vēlmes |  |
| patientExport.shadePrefs | Shade preferences | Toņa vēlmes |  |
| patientExport.occlusion | Occlusion | Sakodiens |  |
| patientExport.tmj | Jaw joint (TMJ) | Žokļa locītava (TML) |  |
| patientExport.invoices | Invoices | Rēķini |  |
| patientExport.invoiceNo | Number | Numurs |  |
| patientExport.issued | Issued | Izrakstīts |  |
| patientExport.total | Total | Kopā |  |
| patientExport.paid | Paid | Samaksāts |  |
| patientExport.open | Open | Jāmaksā |  |
| patientExport.payments | Payments | Maksājumi |  |
| patientExport.paidOn | Date | Datums |  |
| patientExport.for | For | Par ko |  |
| patientExport.method | Method | Veids |  |
| patientExport.amount | Amount | Summa |  |
| patientExport.moneyLeftOut | Prices, invoices and payments are left out: the person who made this copy may not see them. | Cenas, rēķini un maksājumi nav iekļauti: persona, kas veidoja šo kopiju, tos nedrīkst redzēt. |  |
| patientExport.treatmentPlan | Treatment plan | Ārstēšanas plāns |  |
| patientExport.planVersion | version {n} | versija {n} |  |
| patientExport.planDraft | Draft | Melnraksts |  |
| patientExport.planPresented | Given to you | Izsniegts jums |  |
| patientExport.planAccepted | Accepted | Pieņemts |  |
| patientExport.planReplaced | Replaced by a newer version | Aizstāts ar jaunāku versiju |  |
| patientExport.planDeclined | Declined | Noraidīts |  |
| patientExport.planCancelled | Cancelled | Atcelts |  |
| patientExport.planMade | Made | Sastādīts |  |
| patientExport.planValidUntil | Prices valid until | Cenas derīgas līdz |  |
| patientExport.planAcceptedOn | Accepted on | Pieņemšanas datums |  |
| patientExport.planDeposit | Deposit | Avanss |  |
| patientExport.planNote | Note from the doctor | Ārsta piezīme |  |
| patientExport.planOption | Option | Variants |  |
| patientExport.planChosen | Chosen | Izvēlēts |  |
| patientExport.planRecommended | The doctor recommended this option | Ārsts ieteica šo variantu |  |
| patientExport.planVisits | Visits | Vizītes |  |
| patientExport.planPayments | Payment schedule | Maksājumu grafiks |  |
| patientExport.planSnapshots | Given to you and accepted (each with a fingerprint of exactly what was shown) | Jums izsniegtās un pieņemtās versijas (katrai ir nospiedums tieši tam, kas tika parādīts) |  |
| patientExport.planSnapshotPresented | Given to you | Izsniegts jums |  |
| patientExport.planSnapshotAccepted | Accepted | Pieņemts |  |
| patientExport.plansLeftOut | Treatment plans are left out: the person who made this copy may not see them. | Ārstēšanas plāni nav iekļauti: persona, kas veidoja šo kopiju, tos nedrīkst redzēt. |  |
| patientExport.healthLeftOut | Health notes are left out: the person who made this copy may not see them. | Veselības dati nav iekļauti: persona, kas veidoja šo kopiju, tos nedrīkst redzēt. |  |
| patientExport.sex | Sex | Dzimums |  |
| patientExport.language | Language | Valoda |  |
| patientExport.preferredDoctor | Preferred doctor | Vēlamais ārsts |  |
| patientExport.consentHistory | Consent history | Piekrišanu vēsture |  |
| patientExport.consentWhat | Consent | Piekrišana |  |
| patientExport.consentState | Given or withdrawn | Dota vai atsaukta |  |
| patientExport.consentRecorded | Recorded | Reģistrēts |  |
| patientExport.anticoagulants | Anticoagulants | Antikoagulanti |  |
| patientExport.smoker | Smoker | Smēķētājs |  |
| patientExport.toothHistory | Tooth history | Zobu vēsture |  |
| patientExport.historyDate | Date | Datums |  |
| patientExport.tooth | Tooth | Zobs |  |
| patientExport.historyWhat | What | Kas |  |
| patientExport.historyNote | Note | Piezīme |  |
| patientExport.historyEntry | Entry | Ieraksts |  |
| patientExport.historyImported | From before Wivo | No laika pirms Wivo |  |
| patientExport.historyWritten | Written {date} | Ierakstīts {date} |  |
| patientExport.historyCorrected | Corrected {date} | Labots {date} |  |
| patientExport.historyStruck | Marked as entered in error {date} | Atzīmēts kā kļūdaini ievadīts {date} |  |
| patientExport.historyEarlier | Before the correction | Pirms labojuma |  |

### 4.120. Throughput (`throughput.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| throughput.inTheLab | In the lab | Laboratorijā | В лаборатории |
| throughput.inTransit | In transit | Ceļā | В пути |
| throughput.delivered | Delivered | Piegādāts | Доставлено |
| throughput.job | Job | Darbs | Работа |

### 4.121. Top bar (`topBar.*`, 8)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| topBar.searchPatientsJobs | Job code, patient, work… | Darba kods, pacients, darbs… | Код работы, пациент, вид работы… |
| topBar.noJobFound | No job found: {q} | Darbs nav atrasts: {q} | Работа не найдена: {q} |
| topBar.manyJobsFound | {count} jobs match. Type the whole job code to open one. | Atbilst darbi: {count}. Ierakstiet pilnu darba kodu, lai to atvērtu. | Подходящих работ: {count}. Введите полный код работы, чтобы открыть её. |
| topBar.searchFailed | Search failed. Check the connection and try again. | Meklēšana neizdevās. Pārbaudiet savienojumu un mēģiniet vēlreiz. | Поиск не удался. Проверьте соединение и попробуйте снова. |
| topBar.searchResults | Search results | Meklēšanas rezultāti | Результаты поиска |
| topBar.newVisit | New visit | Jauna vizīte | Новый визит |
| topBar.newJob | New job | Jauns darbs | Новая работа |
| topBar.signOut | Sign out | Iziet | Выйти |

### 4.122. Two-factor sign-in (`mfa.*`, 36)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| mfa.wrongCode | That code didn't work. Check that it's the code next to Wivo, and type the one showing now: it changes every 30 seconds. | Šis kods neder. Pārbaudiet, vai tas ir kods blakus Wivo, un ierakstiet to, kas redzams tagad: tas mainās ik pēc 30 sekundēm. |  |
| mfa.lostPhone | Lost your phone or got a new one? Ask your Wivo administrator to reset your two-factor sign-in. | Pazaudējāt tālruni vai jums ir jauns? Palūdziet savam Wivo administratoram atiestatīt jūsu divpakāpju pieteikšanos. |  |
| mfa.verifyHow | Open the authenticator app on your phone (Google Authenticator, Microsoft Authenticator or Passwords on iPhone) and type the 6-digit code next to **Wivo**. | Atveriet autentifikatora lietotni tālrunī (Google Authenticator, Microsoft Authenticator vai Paroles iPhone tālrunī) un ierakstiet 6 ciparu kodu blakus **Wivo**. |  |
| mfa.afterSetup | From now on, Wivo asks for this code after your password. Open the app and type the code next to Wivo. | Turpmāk Wivo pēc paroles prasīs šo kodu. Atveriet lietotni un ierakstiet kodu blakus Wivo. |  |
| mfa.step3Body | The app now shows **Wivo** with a 6-digit code. The code changes every 30 seconds, so type the one you see now. | Lietotnē tagad redzams **Wivo** ar 6 ciparu kodu. Kods mainās ik pēc 30 sekundēm, tāpēc ierakstiet to, ko redzat tagad. |  |
| mfa.step3Title | Type the 6-digit code | Ierakstiet 6 ciparu kodu |  |
| mfa.copied | Copied | Nokopēts |  |
| mfa.copyKey | Copy key | Kopēt atslēgu |  |
| mfa.keyLabel | Setup key | Iestatīšanas atslēga |  |
| mfa.keyApple | In Passwords, tap **Codes**, tap **+**, then **Enter Setup Key**. Paste the key below and save it under the name Wivo. | Lietotnē Paroles pieskarieties **Kodi**, pieskarieties **+**, tad **Ievadīt iestatīšanas atslēgu**. Ielīmējiet zemāk redzamo atslēgu un saglabājiet to ar nosaukumu Wivo. |  |
| mfa.keyMicrosoft | In Microsoft Authenticator, tap **+**, choose **Other account**, then **Enter code manually**. Account name: Wivo. Secret key: paste the key below. Tap **Finish**. | Lietotnē Microsoft Authenticator pieskarieties **+**, izvēlieties **Cits konts**, tad **Ievadīt kodu manuāli**. Konta nosaukums: Wivo. Slepenā atslēga: ielīmējiet zemāk redzamo atslēgu. Pieskarieties **Pabeigt**. |  |
| mfa.keyGoogle | In Google Authenticator, tap **+**, then **Enter a setup key**. Account name: Wivo. Key: paste the key below. Tap **Add**. | Lietotnē Google Authenticator pieskarieties **+**, tad **Ievadīt iestatīšanas atslēgu**. Konta nosaukums: Wivo. Atslēga: ielīmējiet zemāk redzamo atslēgu. Pieskarieties **Pievienot**. |  |
| mfa.openInAppHint | If the app asks, save the code for Wivo. If nothing happens, add it by hand with the key below. | Ja lietotne jautā, saglabājiet kodu Wivo. Ja nekas nenotiek, pievienojiet to manuāli ar zemāk redzamo atslēgu. |  |
| mfa.openInApp | Open in the authenticator app | Atvērt autentifikatora lietotnē |  |
| mfa.step2PhoneTitle | Add Wivo to the app | Pievienojiet Wivo lietotnei |  |
| mfa.showQr | Setting up on another phone? Show the QR code | Iestatāt citā tālrunī? Parādīt QR kodu |  |
| mfa.cannotScanToggle | Can't scan? Type in a key instead | Nevarat noskenēt? Ievadiet atslēgu |  |
| mfa.scanApple | Open Passwords, tap **Codes**, tap **+**, then **Scan QR Code**, and point your phone's camera at this code. | Atveriet lietotni Paroles, pieskarieties **Kodi**, pieskarieties **+**, tad **Skenēt QR kodu** un pavērsiet tālruņa kameru pret šo kodu. |  |
| mfa.scanMicrosoft | Open Microsoft Authenticator, tap **+**, choose **Other account**, and point your phone's camera at this code. | Atveriet Microsoft Authenticator, pieskarieties **+**, izvēlieties **Cits konts** un pavērsiet tālruņa kameru pret šo kodu. |  |
| mfa.scanGoogle | Open Google Authenticator, tap **+**, then **Scan a QR code**, and point your phone's camera at this code. | Atveriet Google Authenticator, pieskarieties **+**, tad **Skenēt QR kodu** un pavērsiet tālruņa kameru pret šo kodu. |  |
| mfa.step2ScanTitle | Scan this code with the app | Noskenējiet šo kodu ar lietotni |  |
| mfa.getApple | Nothing to install: the **Passwords** app is already on your iPhone (iOS 18 or newer). | Nekas nav jāinstalē: lietotne **Paroles** jau ir jūsu iPhone tālrunī (iOS 18 vai jaunāka). |  |
| mfa.getMicrosoft | Install **Microsoft Authenticator** from the App Store (iPhone) or Google Play (Android). | Instalējiet **Microsoft Authenticator** no App Store (iPhone) vai Google Play (Android). |  |
| mfa.getGoogle | Install **Google Authenticator** from the App Store (iPhone) or Google Play (Android). | Instalējiet **Google Authenticator** no App Store (iPhone) vai Google Play (Android). |  |
| mfa.step1Body | Any of these works, and they are free. Pick the one you have or want to use: | Der jebkura no tām, un tās ir bez maksas. Izvēlieties to, kas jums ir vai ko vēlaties izmantot: |  |
| mfa.step1Title | Get an authenticator app on your phone | Instalējiet tālrunī autentifikatora lietotni |  |
| mfa.setUpWhy | To keep patient data safe, Wivo asks for two things when you sign in: your password and a 6-digit code from an app on your phone. Setting it up takes about two minutes, and you only do it once. | Lai pacientu dati būtu drošībā, piesakoties Wivo prasa divas lietas: jūsu paroli un 6 ciparu kodu no lietotnes jūsu tālrunī. Iestatīšana aizņem apmēram divas minūtes, un tā jāveic tikai vienreiz. |  |
| mfa.setUpTitle | Set up two-factor sign-in | Iestatiet divpakāpju pieteikšanos |  |
| mfa.confirm | Confirm | Apstiprināt |  |
| mfa.sixDigitCode | 6-digit code | 6 ciparu kods |  |
| mfa.signOut | Sign out | Iziet |  |
| mfa.enterCode | Enter the 6-digit code from your authenticator app. | Ievadiet 6 ciparu kodu no savas autentifikatora lietotnes. |  |
| mfa.cannotScan | Cannot scan? Enter this key in the app instead: | Nevarat noskenēt? Tā vietā ievadiet lietotnē šo atslēgu: |  |
| mfa.qrAlt | QR code for your authenticator app | QR kods jūsu autentifikatora lietotnei |  |
| mfa.enrollIntro | Wivo requires a second factor for everyone. Scan this code with an authenticator app (Google Authenticator, Microsoft Authenticator or your password manager), then enter the 6-digit code it shows. | Wivo visiem prasa otro faktoru. Noskenējiet šo kodu ar autentifikatora lietotni (Google Authenticator, Microsoft Authenticator vai jūsu paroļu pārvaldnieku), tad ievadiet 6 ciparu kodu, ko tā parāda. |  |
| mfa.twoFactorSignIn | Two-factor sign-in | Divpakāpju pieteikšanās |  |

### 4.123. Unsorted (job intake) (`unsorted.*`, 11)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| unsorted.attach | Attach | Pievienot | Прикрепить |
| unsorted.findJob | Find the job: code or patient | Atrast darbu: kods vai pacients | Найдите работу: код или пациент |
| unsorted.change | change | mainīt | изменить |
| unsorted.dismiss | Not a job file | Nav darba fails | Не файл работы |
| unsorted.nothingWaiting | Nothing waiting. | Nekas negaida. | Ничего не ждёт. |
| unsorted.intro | New files in the scanner's export folder appear here. Attach each one to its job: it is cleaned, named after the job code and uploaded. The original stays in the folder. | Šeit parādās jaunie faili no skenera eksporta mapes. Pievienojiet katru savam darbam: tas tiek attīrīts, nosaukts pēc darba koda un augšupielādēts. Oriģināls paliek mapē. | Здесь появляются новые файлы из папки экспорта сканера. Прикрепите каждый к его работе: файл очищается, получает имя по коду работы и загружается. Оригинал остаётся в папке. |
| unsorted.chooseFolder | Choose the scanner folder | Izvēlieties skenera mapi | Выбрать папку сканера |
| unsorted.changeFolder | Change folder | Mainīt mapi | Сменить папку |
| unsorted.noFolder | No folder chosen | Mape nav izvēlēta | Папка не выбрана |
| unsorted.unsorted | Scanner files | Skenera faili |  |
| unsorted.desktopOnly | The scanner folder works in the desktop app. | Skenera mape darbojas datora lietotnē. | Папка сканера работает в настольном приложении. |

### 4.124. Update banner (`updateBanner.*`, 20)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| updateBanner.updateReady | Restart to update | Restartējiet, lai atjauninātu | Перезапустите для обновления |
| updateBanner.versionWillBeAppliedTheNext | Wivo {version} is downloaded. Restart now, or it is applied the next time you start Wivo. | Wivo {version} ir lejupielādēts. Restartējiet tagad, vai tas tiks uzstādīts nākamreiz, kad startēsiet Wivo. | Wivo {version} загружен. Перезапустите сейчас, или обновление применится при следующем запуске Wivo. |
| updateBanner.restartNow | Restart now | Restartēt tagad | Перезапустить сейчас |
| updateBanner.updateFailed | Update failed | Atjaunināšana neizdevās | Обновление не удалось |
| updateBanner.wivoKeepsRunningVersion | Wivo keeps running version {running}. | Wivo turpina darboties ar versiju {running}. | Wivo продолжает работать в версии {running}. |
| updateBanner.updatePulled | Update pulled | Atjauninājums lejupielādēts | Обновление загружено |
| updateBanner.newVersionAvailable | New version available | Pieejama jauna versija | Доступна новая версия |
| updateBanner.restartTheApp | Restart the app. | Restartējiet lietotni. | Перезапустите приложение. |
| updateBanner.availableRunning | {diskAvailable} available, running {running}. | Pieejama {diskAvailable}, darbojas {running}. | Доступна {diskAvailable}, запущена {running}. |
| updateBanner.aNewerVersionIsAvailable | A newer version is available. | Pieejama jaunāka versija. | Доступна более новая версия. |
| updateBanner.pulling | Pulling… | Lejupielādē… | Загрузка… |
| updateBanner.updateAutomatically | Update automatically | Atjaunināt automātiski | Обновить автоматически |
| updateBanner.restart | Restart | Restartēt | Перезапустить |
| updateBanner.dismiss | Dismiss | Aizvērt | Скрыть |
| updateBanner.noDiskSpace | There isn't enough disk space for the update. | Atjauninājumam nepietiek vietas diskā. | Недостаточно места на диске для обновления. |
| updateBanner.downloadFailed | The update could not be downloaded. | Atjauninājumu neizdevās lejupielādēt. | Не удалось загрузить обновление. |
| updateBanner.installFailed | Update {version} did not install. | Atjauninājums {version} netika instalēts. | Обновление {version} не установилось. |
| updateBanner.installedBuildOnly | Updates are only available in an installed build. | Atjauninājumi ir pieejami tikai instalētā versijā. | Обновления доступны только в установленной версии. |
| updateBanner.checkFailed | The update check failed. | Atjauninājumu pārbaude neizdevās. | Проверка обновлений не удалась. |
| updateBanner.notSignedByWivo | This update isn't Wivo's signed release, so it wasn't installed. | Šis atjauninājums nav Wivo parakstīts laidiens, tāpēc tas netika instalēts. | Это обновление не является подписанным выпуском Wivo, поэтому оно не установлено. |

### 4.125. Update required (`updateRequired.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| updateRequired.restartingIn | Wivo restarts in {seconds} s to update to {version}. | Wivo pēc {seconds} s restartēsies, lai atjauninātos uz {version}. | Wivo перезапустится через {seconds} с, чтобы обновиться до {version}. |
| updateRequired.wait15 | Wait 15 min ({left} left) | Pagaidīt 15 min (atlicis {left}) | Подождать 15 мин (осталось {left}) |
| updateRequired.fetching | Getting the update… | Iegūst atjauninājumu… | Загрузка обновления… |
| updateRequired.phoneNotice | Update Wivo: this version can no longer save. Reload the page to get the new one. | Atjauniniet Wivo: šī versija vairs nevar saglabāt. Pārlādējiet lapu, lai iegūtu jauno. | Обновите Wivo: эта версия больше не может сохранять. Перезагрузите страницу, чтобы получить новую. |
| updateRequired.reload | Reload | Pārlādēt | Перезагрузить |

### 4.126. Updates (`updates.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| updates.staleTitle | Wivo can't confirm that this clinic has the latest updates. | Wivo nevar apstiprināt, ka šai klīnikai ir jaunākie atjauninājumi. | Wivo не может подтвердить, что у этой клиники установлены последние обновления. |
| updates.staleSince | The last confirmed list of updates expired on {date}. | Pēdējā apstiprinātā atjauninājumu saraksta derīgums beidzās {date}. | Срок действия последнего подтверждённого списка обновлений истёк {date}. |
| updates.staleNever | No list of updates has arrived yet. | Neviens atjauninājumu saraksts vēl nav saņemts. | Список обновлений ещё не поступил. |
| updates.staleWhatToDo | Updates wait until a current list arrives; everything else works as usual. If the internet connection works and this lasts more than a day, contact Wivo. | Atjauninājumi gaida, līdz pienāks aktuāls saraksts; viss pārējais darbojas kā parasti. Ja interneta savienojums darbojas un tas ilgst vairāk nekā dienu, sazinieties ar Wivo. | Обновления ждут, пока придёт актуальный список; всё остальное работает как обычно. Если интернет работает, а это длится больше суток, свяжитесь с Wivo. |

### 4.127. Visit (words) (`visit.*`, 9)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| visit.scheduled | Scheduled | Ieplānota | Запланирован |
| visit.arrived | Arrived | Ieradies | Пришёл |
| visit.completed | Completed | Pabeigta | Завершён |
| visit.noShow | No-show | Neieradās | Не пришёл |
| visit.cancelled | Cancelled | Atcelta | Отменён |
| visit.restore | Restore | Atjaunot | Вернуть |
| visit.arrived2 | Arrived | Ieradies | Пришёл |
| visit.handedOver | Handed over | Nodots | Завершить |
| visit.cancel | Cancel | Atcelt | Отменить |

### 4.128. Visit requests (`useVisitRequests.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| useVisitRequests.new | New | Jauns | Новый |
| useVisitRequests.confirmed | Confirmed | Apstiprināts | Подтверждён |
| useVisitRequests.declined | Declined | Noraidīts | Отклонён |
| useVisitRequests.spam | Spam | Surogātpasts | Спам |
| useVisitRequests.noClinic | No clinic. | Nav klīnikas. | Нет клиники. |

### 4.129. What's new (`whatsNew.*`, 5)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| whatsNew.close | Close | Aizvērt | Закрыть |
| whatsNew.gotIt | Got it | Skaidrs | Понятно |
| whatsNew.kicker | What's new · Wivo {version} | Kas jauns · Wivo {version} | Что нового · Wivo {version} |
| whatsNew.menu | What's new | Kas jauns | Что нового |
| whatsNew.versionHeading | Version {version} | Versija {version} | Версия {version} |

### 4.130. Wivo Network (`network.*`, 4)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| network.upper | Upper | Augšžoklis |  |
| network.lower | Lower | Apakšžoklis |  |
| network.workType | What work? | Kāds darbs? |  |
| network.addFiles | Add scans or photos | Pievienot skenējumus vai foto |  |

### 4.131. Wivo Network orders (`orders.*`, 174)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| orders.menu | Orders | Pasūtījumi |  |
| orders.title | Orders from outside | Pasūtījumi no ārpuses |  |
| orders.titleInfo | Technicians, doctors, clinics and labs with a Wivo Network account send orders straight into your Wivo. You decide who may send them and what they see. | Zobu tehniķi, ārsti, klīnikas un laboratorijas ar Wivo Network kontu sūta pasūtījumus tieši uz jūsu Wivo. Jūs izlemjat, kas drīkst tos sūtīt un ko viņi redz. |  |
| orders.offHint | Orders from outside are off. Turn on "Take orders from outside" when you are ready. | Pasūtījumi no ārpuses ir izslēgti. Ieslēdziet „Pieņemt pasūtījumus no ārpuses“, kad esat gatavi. |  |
| orders.setupTitle | Wivo Network | Wivo Network |  |
| orders.setupKey | Network key | Network atslēga |  |
| orders.setupKeyInfo | A code of 43 letters and digits that Wivo gives you. It lets your Wivo check that an order really comes from a Wivo Network account. | 43 burtu un ciparu kods, ko jums dod Wivo. Ar to jūsu Wivo pārbauda, vai pasūtījums tiešām nāk no Wivo Network konta. |  |
| orders.setupClinicId | Your clinic's Network number | Jūsu klīnikas Network numurs |  |
| orders.setupClinicIdInfo | Wivo gives you this number too. It is how the Network knows your clinic. | Arī šo numuru jums dod Wivo. Pēc tā Network atpazīst jūsu klīniku. |  |
| orders.setupHours | Hours a client stays signed in | Cik stundas klients paliek pieteicies |  |
| orders.setupNeedsBoth | Both codes are needed before orders can be turned on. | Lai ieslēgtu pasūtījumus, vajadzīgi abi kodi. |  |
| orders.directoryLoading | Asking the Wivo Network… | Sazinās ar Wivo Network… |  |
| orders.directoryListed | Show my clinic in the Wivo Network directory | Rādīt manu klīniku Wivo Network katalogā |  |
| orders.directoryListedInfo | When this is on, people with a Wivo Network account can find your clinic by searching for it. The directory shows only your clinic's name, city and country, nothing else. When it is off, they can reach you only through your invite link. | Kad tas ir ieslēgts, cilvēki ar Wivo Network kontu var atrast jūsu klīniku meklēšanā. Katalogā redzams tikai klīnikas nosaukums, pilsēta un valsts, nekas cits. Kad tas ir izslēgts, pie jums var nokļūt tikai ar jūsu uzaicinājuma saiti. |  |
| orders.directoryShownAs | Shown as: {name}, {place} | Redzams kā: {name}, {place} |  |
| orders.directoryListedButOff | Orders are off, but your clinic is still in the directory. Turn this off, or turn orders on. | Pasūtījumi ir izslēgti, bet jūsu klīnika joprojām ir katalogā. Izslēdziet šo vai ieslēdziet pasūtījumus. |  |
| orders.directoryNotAllowed | Only the clinic's owner can change this. | To var mainīt tikai klīnikas īpašnieks. |  |
| orders.directoryOrdersOff | Turn on orders through Wivo Network first. | Vispirms ieslēdziet pasūtījumus caur Wivo Network. |  |
| orders.directoryTryAgain | Another change was saved at the same moment. Try again. | Tajā pašā brīdī tika saglabātas citas izmaiņas. Mēģiniet vēlreiz. |  |
| orders.directoryUnreachable | The Wivo Network can't be reached right now. Try again later. | Wivo Network pašlaik nav sasniedzams. Mēģiniet vēlāk. |  |
| orders.inviteLink | Invite link | Uzaicinājuma saite |  |
| orders.inviteLinkInfo | Send this link to a technician, doctor, clinic or lab. It opens your clinic in the Wivo Network, where they can ask to connect. It works whether or not your clinic is in the directory. You still confirm everyone yourself. | Nosūtiet šo saiti zobu tehniķim, ārstam, klīnikai vai laboratorijai. Tā atver jūsu klīniku Wivo Network, kur viņi var lūgt savienojumu. Tā darbojas neatkarīgi no tā, vai jūsu klīnika ir katalogā. Katru jūs tik un tā apstiprināt paši. |  |
| orders.copyInvite | Copy invite link | Kopēt uzaicinājuma saiti |  |
| orders.inviteCopied | Copied | Nokopēts |  |
| orders.acceptForPrice | Accept · {price} | Pieņemt · {price} |  |
| orders.setPrice | Set price | Norādīt cenu |  |
| orders.noPrice | No price | Nav cenas |  |
| orders.noPriceHelp | This job was accepted without a price. Set it now: the invoice uses it. | Šis darbs tika pieņemts bez cenas. Norādiet to tagad: rēķinā tiek izmantota šī cena. |  |
| orders.priceLabel | Price (€) | Cena (€) |  |
| orders.priceForClient | Price for the client to approve (€) | Cena, ko klients apstiprina (€) |  |
| orders.priceFromEngine | Worked out from your prices and this client's: {price}. You can change it. | Aprēķināts pēc jūsu cenām un šī klienta cenām: {price}. Varat to mainīt. |  |
| orders.priceMissing | No price in your list for this: type the price. | Jūsu cenrādī šim nav cenas: ierakstiet cenu. |  |
| orders.clientEstimate | The client saw an estimate of {price}. | Klients redzēja aptuveno cenu {price}. |  |
| orders.quoteHelp | On request or a custom request: the client approves this price before the work starts. | Cena pēc pieprasījuma vai individuāls pieprasījums: klients apstiprina šo cenu pirms darba sākuma. |  |
| orders.quotedWaiting | Sent to the client: {price}. Waiting for approval; you can send a new price. | Nosūtīts klientam: {price}. Gaida apstiprinājumu; varat nosūtīt jaunu cenu. |  |
| orders.quotedDeclined | The client declined {price}. Send a new price or reject the order. | Klients noraidīja {price}. Nosūtiet jaunu cenu vai noraidiet pasūtījumu. |  |
| orders.sendPrice | Send price to client | Nosūtīt cenu klientam |  |
| orders.sendNewPrice | Send new price | Nosūtīt jaunu cenu |  |
| orders.needsPrice | Needs a price | Vajadzīga cena |  |
| orders.noPriceInList | No price in list | Cenrādī nav cenas |  |
| orders.priceWaiting | Waiting for approval · {price} | Gaida apstiprinājumu · {price} |  |
| orders.priceDeclinedChip | Price declined | Cena noraidīta |  |
| orders.tabCancelled | Cancelled | Atcelti |  |
| orders.statusCancelled | Cancelled by clinic | Klīnika atcēla |  |
| orders.cancelledBecause | Reason: {reason} | Iemesls: {reason} |  |
| orders.cancelledOn | Cancelled by clinic {date}: its job was deleted. | Klīnika atcēla {date}: tā darbs tika dzēsts. |  |
| orders.cancelledRestoreHint | Restoring the job takes the order back to where it was, and the client is told. | Atjaunojot darbu, pasūtījums atgriežas iepriekšējā stāvoklī, un klients par to tiek informēts. |  |
| orders.restoreJob | Restore the job | Atjaunot darbu |  |
| orders.tabReceived | Received | Saņemti |  |
| orders.tabProblem | Problem | Problēma |  |
| orders.attachFiles | Attach files | Pievienot failus |  |
| orders.needsReview | Needs the client's review | Vajadzīga klienta pārbaude |  |
| orders.orderConversation | Order conversation | Pasūtījuma sarakste |  |
| orders.removeFile | Remove {name} | Noņemt {name} |  |
| orders.reviewApproved | Approved by the client | Klients apstiprināja |  |
| orders.reviewChanges | The client asks for changes | Klients lūdz izmaiņas |  |
| orders.reviewWaiting | Waiting for the client's review | Gaida klienta pārbaudi |  |
| orders.sending | Sending… | Sūta… |  |
| orders.markSent | Mark as sent | Atzīmēt kā nosūtītu |  |
| orders.markSentTitle | Mark as sent? | Atzīmēt kā nosūtītu? |  |
| orders.markSentText | The job is marked as on its way. | Darbs tiek atzīmēts kā ceļā esošs. |  |
| orders.markSentTextOrder | The job is marked as on its way and the order moves to Sent. The client is told "Your order is on its way"; a courier, tracking number or note below reaches them as a message. | Darbs tiek atzīmēts kā ceļā esošs, un pasūtījums pāriet uz Nosūtīti. Klients saņem ziņu „Jūsu pasūtījums ir ceļā“; kurjers, izsekošanas numurs vai piezīme zemāk viņam pienāk kā ziņa. |  |
| orders.courier | Courier (optional) | Kurjers (nav obligāti) |  |
| orders.trackingNumber | Tracking number (optional) | Izsekošanas numurs (nav obligāti) |  |
| orders.sentNote | Note (optional) | Piezīme (nav obligāti) |  |
| orders.sentTitle | Your order is on its way. | Jūsu pasūtījums ir ceļā. |  |
| orders.sentCourier | Courier: {courier} | Kurjers: {courier} |  |
| orders.sentTracking | Tracking number: {tracking} | Izsekošanas numurs: {tracking} |  |
| orders.implants | Implants | Implanti |  |
| orders.abutment | Screw / abutment | Skrūve / abatments |  |
| orders.takeOrders | Take orders from outside | Pieņemt pasūtījumus no ārpuses |  |
| orders.turnOffAsk | Stop taking orders from outside? Everyone connected is signed out of your clinic at once. Their orders and jobs stay. | Pārtraukt pieņemt pasūtījumus no ārpuses? Visi savienotie uzreiz tiek izrakstīti no jūsu klīnikas. Viņu pasūtījumi un darbi paliek. |  |
| orders.turnOff | Stop taking orders | Pārtraukt pieņemt pasūtījumus |  |
| orders.wivoSetsUp | Wivo will set this up for you. Contact Wivo. | Wivo to iestatīs jūsu vietā. Sazinieties ar Wivo. |  |
| orders.advanced | Advanced (Wivo support) | Papildu (Wivo atbalsts) |  |
| orders.heading | Orders | Pasūtījumi |  |
| orders.subtitle | Work sent to you by technicians and clinics through Wivo Network. | Darbi, ko jums caur Wivo Network sūta zobu tehniķi un klīnikas. |  |
| orders.taking | Taking orders | Pasūtījumi tiek pieņemti |  |
| orders.notTaking | Not taking orders | Pasūtījumi netiek pieņemti |  |
| orders.visibleInDirectory | visible in directory | redzama katalogā |  |
| orders.statNew | New | Jauni |  |
| orders.statNewSub | waiting for you | gaida jūs |  |
| orders.statInProgress | In progress | Procesā |  |
| orders.statInProgressSub | on the board | uz dēļa |  |
| orders.statReady | Ready to send | Gatavi nosūtīšanai |  |
| orders.statReadySub | done, not sent | pabeigti, nav nosūtīti |  |
| orders.statClients | Clients | Klienti |  |
| orders.statAsking | {n} asking to connect | Lūdz savienojumu: {n} |  |
| orders.statConnected | connected | savienoti |  |
| orders.tabNew | New | Jauni |  |
| orders.tabInProgress | In progress | Procesā |  |
| orders.tabReady | Ready | Gatavi |  |
| orders.tabSent | Sent | Nosūtīti |  |
| orders.tabRejected | Rejected | Noraidīti |  |
| orders.tabEmpty | Nothing here. | Šeit nekā nav. |  |
| orders.refShort | Ref | Atsauce |  |
| orders.teethChip | Teeth {teeth} | Zobi {teeth} |  |
| orders.toothChip | Tooth {teeth} | Zobs {teeth} |  |
| orders.shadeChip | Shade {shade} | Tonis {shade} |  |
| orders.dueChip | Due {date} | Termiņš {date} |  |
| orders.oneFile | 1 file | 1 fails |  |
| orders.nFiles | {n} files | Faili: {n} |  |
| orders.oneMessage | 1 message | 1 ziņa |  |
| orders.nMessages | {n} messages | Ziņas: {n} |  |
| orders.acceptShort | Accept | Pieņemt |  |
| orders.open | Open | Atvērt |  |
| orders.addAs | Add as | Pievienot kā |  |
| orders.inviteTitle | Invite clients | Uzaicināt klientus |  |
| orders.inviteText | Send this link to a technician or clinic. They make a Wivo Network account and ask to connect. | Nosūtiet šo saiti zobu tehniķim vai klīnikai. Viņi izveido Wivo Network kontu un lūdz savienojumu. |  |
| orders.copy | Copy | Kopēt |  |
| orders.directoryShort | Show my clinic in the directory | Rādīt manu klīniku katalogā |  |
| orders.connectedTitle | Connected clients | Savienotie klienti |  |
| orders.allN | All {n} → | Visi {n} → |  |
| orders.showFewer | Show fewer | Rādīt mazāk |  |
| orders.oneOrder | 1 order | 1 pasūtījums |  |
| orders.nOrders | {n} orders | Pasūtījumi: {n} |  |
| orders.save | Save | Saglabāt |  |
| orders.requests | Asking to connect | Lūdz savienojumu |  |
| orders.requestsInfo | These people or companies want to send you orders. Confirm the ones you know; they then appear in your Clients or Clinics list. | Šie cilvēki vai uzņēmumi vēlas sūtīt jums pasūtījumus. Apstipriniet tos, kurus pazīstat; tad viņi parādīsies jūsu klientu vai klīniku sarakstā. |  |
| orders.addTo | Add to | Pievienot sarakstam |  |
| orders.addToClients | Clients (a person) | Klienti (persona) |  |
| orders.addToClinics | Clinics (a clinic or a lab) | Klīnikas (klīnika vai laboratorija) |  |
| orders.theySee | What they see | Ko viņi redz |  |
| orders.seeStatus | How far their work is | Cik tālu ir viņu darbs |  |
| orders.seeMessages | Messages | Ziņas |  |
| orders.seeFiles | Files | Faili |  |
| orders.seePrices | Prices | Cenas |  |
| orders.confirm | Confirm | Apstiprināt |  |
| orders.decline | Decline | Noraidīt |  |
| orders.declineAsk | Decline {name}? They cannot send you orders. | Noraidīt {name}? Viņi nevarēs sūtīt jums pasūtījumus. |  |
| orders.ownerDecides | The owner confirms who may send orders. | Īpašnieks apstiprina, kas drīkst sūtīt pasūtījumus. |  |
| orders.newOrders | New orders | Jauni pasūtījumi |  |
| orders.noNewOrders | No new orders. | Jaunu pasūtījumu nav. |  |
| orders.decided | Accepted and rejected ({n}) | Pieņemtie un noraidītie ({n}) |  |
| orders.connected | Connected ({n}) | Savienoti ({n}) |  |
| orders.end | End | Beigt |  |
| orders.endAsk | End the connection with {name}? They can no longer send orders or see anything. Their jobs stay. | Beigt savienojumu ar {name}? Viņi vairs nevarēs sūtīt pasūtījumus un neko neredzēs. Viņu darbi paliek. |  |
| orders.newCount | {n} new | Jauni: {n} |  |
| orders.statusNew | New | Jauns |  |
| orders.statusAccepted | Accepted | Pieņemts |  |
| orders.statusRejected | Rejected | Noraidīts |  |
| orders.ref | Patient reference | Pacienta atsauce |  |
| orders.refInfo | The sender's own reference for the patient. Never a name: Wivo does not ask for one. | Sūtītāja paša atsauce uz pacientu. Nekad ne vārds: Wivo to neprasa. |  |
| orders.dueOn | Needed by {date} | Vajadzīgs līdz {date} |  |
| orders.close | Close | Aizvērt |  |
| orders.teeth | Teeth | Zobi |  |
| orders.shade | Shade | Tonis |  |
| orders.due | Needed by | Vajadzīgs līdz |  |
| orders.options | Options | Opcijas |  |
| orders.notes | Notes | Piezīmes |  |
| orders.files | Files | Faili |  |
| orders.messages | Messages | Ziņas |  |
| orders.us | Us | Mēs |  |
| orders.writeMessage | Write a message | Rakstiet ziņu |  |
| orders.send | Send | Nosūtīt |  |
| orders.rejectedBecause | Rejected: {reason} | Noraidīts: {reason} |  |
| orders.template | Make the job with | Izveidot darbu ar |  |
| orders.templateInfo | The job gets the stages and people of this template, as a job you make yourself. | Darbs saņem šīs veidnes posmus un cilvēkus, tāpat kā darbs, ko izveidojat paši. |  |
| orders.templateDefault | The default template | Noklusējuma veidne |  |
| orders.accept | Accept: make the job | Pieņemt: izveidot darbu |  |
| orders.reject | Reject | Noraidīt |  |
| orders.rejectWhy | Why? The sender reads this. | Kāpēc? Sūtītājs to izlasīs. |  |
| orders.rejectSend | Reject the order | Noraidīt pasūtījumu |  |
| orders.back | Back | Atpakaļ |  |
| orders.caseItems | The case's items | Darba pozīcijas |  |
| orders.kickerNew | New order · from Wivo Network | Jauns pasūtījums · no Wivo Network |  |
| orders.clientDiscount | Client discount {pct}% | Klienta atlaide {pct}% |  |
| orders.priceSentOnAccept | Price sent on Accept | Cena, ko nosūta, pieņemot pasūtījumu |  |
| orders.priceSentToApprove | Price sent to approve | Cena, ko nosūta apstiprināšanai |  |
| orders.acceptPrice | Accept · {price} | Pieņemt · {price} |  |
| orders.clientFilesToJob | {n} files from the client: on Accept they go to the job's Files, marked “From client”. | Faili no klienta: {n}. Pieņemot tie nonāk darba failos ar atzīmi „No klienta“. |  |
| orders.flowTitle | Flow that will be created | Process, kas tiks izveidots |  |
| orders.flowAllItems | all | visi |  |
| orders.flowHelp | Built from your work types' steps and their people. Change it here before you accept: press a step to change who does it (or leave nobody yet), skip it, add a step after it, or do steps together. Accept makes the job with exactly this flow. The client never sees these steps. | Veidots no jūsu darba veidu soļiem un to izpildītājiem. Mainiet to šeit pirms pieņemšanas: nospiediet soli, lai mainītu, kas to veic (vai pagaidām neizvēlētos nevienu), izlaistu to, pievienotu soli pēc tā vai veiktu soļus kopā. Pieņemot darbs tiek izveidots tieši ar šo procesu. Klients šos soļus nekad neredz. |  |

### 4.132. Work type catalogue (`catalogue.*`, 20)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| catalogue.open | Add from catalogue | Pievienot no kataloga |  |
| catalogue.title | Work type catalogue | Darba veidu katalogs |  |
| catalogue.subtitle | Common lab work. Add what you make: it becomes one of your work types, named in your clinic's language, and you set its price. | Izplatīti laboratorijas darbi. Pievienojiet to, ko izgatavojat: tas kļūst par vienu no jūsu darba veidiem, nosaukts jūsu klīnikas valodā, un cenu nosakāt jūs. |  |
| catalogue.search | Search the catalogue | Meklēt katalogā |  |
| catalogue.close | Close | Aizvērt |  |
| catalogue.nothingFound | Nothing in the catalogue matches. | Katalogā nekas neatbilst. |  |
| catalogue.perTooth | per tooth | par zobu |  |
| catalogue.perJob | per job | par darbu |  |
| catalogue.add | Add | Pievienot |  |
| catalogue.added | Added | Pievienots |  |
| catalogue.alreadyHave | You already have: {names} | Jums jau ir: {names} |  |
| catalogue.kindCrown | Crowns and single units | Kronīši un atsevišķas vienības |  |
| catalogue.kindBridge | Bridges | Tilti |  |
| catalogue.kindImplant | On implants | Uz implantiem |  |
| catalogue.kindDenture | Dentures | Protēzes |  |
| catalogue.kindGuard | Guards and appliances | Kapes un aparāti |  |
| catalogue.kindModel | Models and trays | Modeļi un karotes |  |
| catalogue.kindDigital | Digital | Digitālie |  |
| catalogue.kindOther | Other | Citi |  |
| catalogue.kindFramework | Frameworks (one for several items) | Karkasi (viens vairākiem darbiem) |  |

### 4.133. Worker pay (`useWorkerPay.*`, 2)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| useWorkerPay.noClinic | No clinic. | Nav klīnikas. | Нет клиники. |
| useWorkerPay.thereIsNothingToPayOut | There is nothing to pay out for this period. | Par šo periodu nav ko izmaksāt. | За этот период нечего выплачивать. |

### 4.134. Workflow and stages (`workflow.*`, 107)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| workflow.showSkipped | Show skipped stages ({n}) | Rādīt izlaistos posmus ({n}) |  |
| workflow.hideSkipped | Hide skipped stages | Paslēpt izlaistos posmus |  |
| workflow.stageSwitchedOff | This stage is switched off for this job. To switch it on, open the job, press Edit flow and turn the step on. | Šis posms šim darbam ir izslēgts. Lai to ieslēgtu, atveriet darbu, nospiediet „Rediģēt plūsmu” un ieslēdziet soli. | Этот этап отключён для этой работы. Чтобы включить его, откройте работу, нажмите «Изменить поток» и включите шаг. |
| workflow.turnOnAndMove | Turn on and move | Ieslēgt un pārvietot |  |
| workflow.moveNotOnStage | Only the people on the stage this job is at, or on the very next stage, can move it. Ask one of them or your clinic's owner. | Pārvietot šo darbu var tikai cilvēki, kas ir posmā, kurā darbs atrodas, vai tieši nākamajā posmā. Palūdziet kādam no viņiem vai klīnikas īpašniekam. |  |
| workflow.moveRefused | You can't move this job to that stage. Only the people on its current stage or the next one can move it, and never into a stage switched off for this job. | Jūs nevarat pārvietot šo darbu uz šo posmu. Pārvietot to var tikai pašreizējā vai nākamā posma cilvēki, un nekad uz posmu, kas šim darbam ir izslēgts. |  |
| workflow.moveAgainstRule | Your clinic's stage rules don't allow this move. The owner can change them in Settings. | Jūsu klīnikas posmu noteikumi neatļauj šo pārvietošanu. Īpašnieks tos var mainīt sadaļā Iestatījumi. |  |
| workflow.notYourStage | Only the people on the stage this job is at can do this. | To var izdarīt tikai cilvēki, kas ir posmā, kurā darbs atrodas. |  |
| workflow.partnerStageNotYours | This job is at a stage your organisation is not working on. | Šis darbs ir posmā, pie kura jūsu organizācija nestrādā. |  |
| workflow.partnershipPaused | The partnership is paused, so this can't be changed now. | Partnerība ir apturēta, tāpēc to tagad nevar mainīt. |  |
| workflow.onlyClinicMembers | Only people of this clinic can be put on a stage. | Posmā var norīkot tikai šīs klīnikas cilvēkus. |  |
| workflow.offForThisJob | Switched off for this job | Šim darbam izslēgts |  |
| workflow.sectionTitle | Workflow | Darba plūsma | Процесс |
| workflow.sectionHelp | The stages this job goes through. They come from the template; they can be changed on the job later. | Posmi, kuriem šis darbs iziet cauri. Tie ņemti no veidnes; vēlāk tos var mainīt darbā. | Этапы, которые проходит эта работа. Они берутся из шаблона; позже их можно изменить в работе. |
| workflow.template | Template | Veidne | Шаблон |
| workflow.impressionType | Impression | Nospiedums | Оттиск |
| workflow.impressionDigital | Digital scan | Digitālā skenēšana | Цифровое сканирование |
| workflow.impressionConventional | Conventional impression | Tradicionāls nospiedums | Обычный оттиск |
| workflow.notSaid | Not said | Nav norādīts | Не указано |
| workflow.productionMethod | Made by | Izgatavošanas veids | Способ изготовления |
| workflow.methodPrint | Printing | Drukāšana | Печать |
| workflow.methodMill | Milling | Frēzēšana | Фрезерование |
| workflow.implantsCounted | Implants marked on this job: {n} | Šajā darbā atzīmētie implanti: {n} | Имплантов отмечено в этой работе: {n} |
| workflow.printedModelYes | Printed model: yes (from the Model priority) | Drukāts modelis: jā (no prioritātes „Modelis“) | Печатная модель: да (из приоритета «Модель») |
| workflow.printedModelNo | Printed model: no (choose the Model priority to add one) | Drukāts modelis: nē (izvēlieties prioritāti „Modelis“, lai to pievienotu) | Печатная модель: нет (выберите приоритет «Модель», чтобы добавить её) |
| workflow.switches | Optional stages | Neobligātie posmi | Необязательные этапы |
| workflow.plan | Stages of this job | Šī darba posmi | Этапы этой работы |
| workflow.planEmpty | This template has no stages for this job. | Šai veidnei nav posmu šim darbam. | В этом шаблоне нет этапов для этой работы. |
| workflow.nobody | nobody named | neviens nav norādīts | никто не назначен |
| workflow.you | you | jūs | вы |
| workflow.someone | someone | kāds | кто-то |
| workflow.stagesTitle | Stages | Posmi | Этапы |
| workflow.addStage | Add stage | Pievienot posmu | Добавить этап |
| workflow.addAfter | Add after | Pievienot pēc | Добавить после |
| workflow.atTheStart | At the start | Sākumā | В начало |
| workflow.afterStage | After {stage} | Pēc posma {stage} | После: {stage} |
| workflow.noMoreStages | Every stage of the clinic is already on this job. | Visi klīnikas posmi jau ir šajā darbā. | Все этапы клиники уже есть в этой работе. |
| workflow.myTurnNext | You are on the next stage. | Jūs esat nākamajā posmā. | Вы на следующем этапе. |
| workflow.myTurnIn | Your stage comes after {n} more. | Jūsu posms ir pēc vēl {n}. | До вашего этапа осталось этапов: {n}. |
| workflow.done | Done | Pabeigts | Готово |
| workflow.nowHere | The job is here | Darbs ir šeit | Работа здесь |
| workflow.skipped | Skipped | Izlaists | Пропущен |
| workflow.skip | Skip | Izlaist | Пропустить |
| workflow.unskip | Take back | Atcelt izlaišanu | Вернуть |
| workflow.changePeople | Change people | Mainīt cilvēkus | Изменить людей |
| workflow.quickAssign | Quick assign: one person, several stages | Ātrā norīkošana: viens cilvēks, vairāki posmi | Быстрое назначение: один человек, несколько этапов |
| workflow.quickAssignPerson | Person | Persona | Человек |
| workflow.quickAssignChoose | Choose a person… | Izvēlieties personu… | Выберите человека… |
| workflow.quickAssignApply | Apply to ticked stages | Piemērot atzīmētajiem posmiem | Применить к отмеченным этапам |
| workflow.planNote | Stages from the template. Change people or skip a stage here; it is applied when the job is made. | Posmi no veidnes. Šeit mainiet cilvēkus vai izlaidiet posmu; tas tiks piemērots, kad darbs tiks izveidots. | Этапы из шаблона. Здесь можно изменить людей или пропустить этап; это применяется при создании работы. |
| workflow.couldNotApplyStages | The job was made, but some stage changes were not saved: {e} | Darbs tika izveidots, bet dažas posmu izmaiņas netika saglabātas: {e} | Работа создана, но некоторые изменения этапов не сохранены: {e} |
| workflow.addPerson | Add person | Pievienot personu | Добавить человека |
| workflow.assignToOther | Assign to other stages too | Norīkot arī citiem posmiem | Назначить и на другие этапы |
| workflow.previousStage | Previous stage | Iepriekšējais posms | Предыдущий этап |
| workflow.nextStage | Next stage | Nākamais posms | Следующий этап |
| workflow.moveToNextStage | Move to next stage | Pāriet uz nākamo posmu |  |
| workflow.back | Back | Atpakaļ |  |
| workflow.startedMark | Started | Sākts | Начат |
| workflow.savePeople | Save people | Saglabāt cilvēkus | Сохранить людей |
| workflow.startedBy | Started by {who}, {when} | Sāka {who}, {when} | Начал(а) {who}, {when} |
| workflow.doneBy | Done by {who}, {when} | Pabeidza {who}, {when} | Выполнил(а) {who}, {when} |
| workflow.iStarted | I started | Esmu sācis | Я начал(а) |
| workflow.moveOn | Move to {stage} | Pārvietot uz posmu {stage} | Перейти на этап {stage} |
| workflow.moveBack | Back to {stage} | Atpakaļ uz posmu {stage} | Назад на этап {stage} |
| workflow.templatesTitle | Workflow templates | Darba plūsmas veidnes | Шаблоны процессов |
| workflow.templatesHelp | A template is one procedure: its stages in order, who is on each, and which are optional. A new job is made from one; jobs already made keep their own stages. | Veidne ir viena procedūra: tās posmi secībā, kas ir katrā no tiem un kuri ir neobligāti. Jauns darbs tiek izveidots no veidnes; jau izveidotie darbi saglabā savus posmus. | Шаблон — это одна процедура: её этапы по порядку, кто на каждом и какие из них необязательны. Новая работа создаётся по шаблону; уже созданные работы сохраняют свои этапы. |
| workflow.default | default | noklusējums | по умолчанию |
| workflow.newTemplate | New template | Jauna veidne | Новый шаблон |
| workflow.templateName | Template name | Veidnes nosaukums | Название шаблона |
| workflow.taskText | Task text (optional) | Uzdevuma teksts (nav obligāts) | Текст задачи (необязательно) |
| workflow.optionalSwitch | Optional (a switch when the job is made) | Neobligāts (slēdzis, veidojot darbu) | Необязательный (переключатель при создании работы) |
| workflow.switchOnByDefault | On by default | Pēc noklusējuma ieslēgts | Включён по умолчанию |
| workflow.ordererDoesIt | The doctor who orders the job does it | To veic ārsts, kurš pasūta darbu | Делает врач, заказавший работу |
| workflow.payKind | Pay | Apmaksa | Оплата |
| workflow.noPay | No pay | Bez apmaksas | Без оплаты |
| workflow.onlyWhen | Only when: | Tikai, ja: | Только когда: |
| workflow.people | People: | Cilvēki: | Люди: |
| workflow.addStageToTemplate | Add a stage… | Pievienot posmu… | Добавить этап… |
| workflow.moveUp | Move up | Pārvietot uz augšu | Выше |
| workflow.moveDown | Move down | Pārvietot uz leju | Ниже |
| workflow.removeStage | Remove stage | Noņemt posmu | Удалить этап |
| workflow.saveTemplate | Save template | Saglabāt veidni | Сохранить шаблон |
| workflow.archiveTemplate | Remove template | Noņemt veidni | Удалить шаблон |
| workflow.defaultsTitle | Who a stage falls back to | Kam posms tiek piešķirts pēc noklusējuma | Кому достаётся этап по умолчанию |
| workflow.defaultsHelp | Used when a template names nobody on a stage. | Tiek izmantots, ja veidne posmā nenorāda nevienu. | Используется, когда в шаблоне на этапе никто не назначен. |
| workflow.payToo | Piecework | Gabaldarbs | Сдельная |
| workflow.payDisain | Design | Dizains | Дизайн |
| workflow.payMudel | Model | Modelis | Модель |
| workflow.payMuudatus | Revision | Labojums | Переделка |
| workflow.ruleDigital | digital scan | digitālā skenēšana | цифровое сканирование |
| workflow.ruleConventional | conventional impression | tradicionāls nospiedums | обычный оттиск |
| workflow.ruleImplantsGt1 | more than one implant | vairāk nekā viens implants | больше одного импланта |
| workflow.rulePrint | printed | drukāts | печать |
| workflow.ruleMill | milled | frēzēts | фрезерование |
| workflow.rulePrintedModel | printed model | drukāts modelis | печатная модель |
| workflow.problemPayRoleTwice | {role} pay is on both {first} and {second}. Each kind of pay goes on one stage. | {role}: apmaksa ir gan posmā {first}, gan posmā {second}. Katrs apmaksas veids ir tikai vienā posmā. | Оплата «{role}» указана и на этапе {first}, и на этапе {second}. Каждый вид оплаты — только на одном этапе. |
| workflow.problemStageTwice | {stage} is in the template twice. | {stage} veidnē ir divreiz. | Этап {stage} встречается в шаблоне дважды. |
| workflow.problemPositionTwice | Two stages have the same place in the order. | Diviem posmiem secībā ir viena un tā pati vieta. | У двух этапов одинаковое место в порядке. |
| workflow.problemSwitchAndRule | {stage} is optional and has a rule. It can be one or the other. | {stage} ir izvēles posms, un tam ir noteikums. Var būt tikai viens no tiem. | Этап {stage} необязательный и при этом имеет правило. Может быть только что-то одно. |
| workflow.problemDefaultOnWithoutSwitch | {stage} is on by default but is not optional. | {stage} pēc noklusējuma ir ieslēgts, bet nav izvēles posms. | Этап {stage} включён по умолчанию, но не является необязательным. |
| workflow.problemUnknownRule | {stage} has a rule this version does not know. | Posmam {stage} ir noteikums, ko šī versija nepazīst. | У этапа {stage} правило, неизвестное этой версии. |
| workflow.problemUnknownPayRole | {stage} has a kind of pay this version does not know. | Posmam {stage} ir apmaksas veids, ko šī versija nepazīst. | У этапа {stage} вид оплаты, неизвестный этой версии. |
| workflow.problemEmptyStage | A stage has no name. | Kādam posmam nav nosaukuma. | У этапа нет названия. |
| workflow.markDone | Mark done | Atzīmēt kā paveiktu |  |
| workflow.doneNext | Mark done → next step | Paveikts → nākamais solis |  |
| workflow.markDoneStay | Mark done, leave it here | Atzīmēt kā paveiktu, atstāt šeit |  |
| workflow.doneWaiting | This step is done. The job waits for the next step. | Šis solis ir paveikts. Darbs gaida nākamo soli. |  |

### 4.135. Working hours (`workingHours.*`, 13)

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| workingHours.title | Working hours | Darba laiks |  |
| workingHours.sub | Step times and the estimated ready date count only these hours, so a step started on Friday afternoon and done on Monday morning is a few hours, not three days. | Posmu laiki un paredzamais gatavības datums ieskaita tikai šīs stundas, tāpēc posms, kas sākts piektdienas pēcpusdienā un pabeigts pirmdienas rītā, ilgst dažas stundas, nevis trīs dienas. |  |
| workingHours.use | Count only working hours | Skaitīt tikai darba laiku |  |
| workingHours.calendar | Not set: every hour of every day counts (calendar hours). | Nav iestatīts: skaitās katra katras dienas stunda (kalendāra stundas). |  |
| workingHours.days | Working days | Darba dienas |  |
| workingHours.from | From | No |  |
| workingHours.to | To | Līdz |  |
| workingHours.perWeek | {day} h a day, {week} h a week | {day} h dienā, {week} h nedēļā |  |
| workingHours.invalid | Choose at least one day, and a start before the end. | Izvēlieties vismaz vienu dienu un sākumu pirms beigām. |  |
| workingHours.usualTitle | Usually takes | Parasti aizņem |  |
| workingHours.usualSub | Working hours per step. The estimated ready date uses these for a step with fewer than 5 done steps to go by. Empty: not set. | Darba stundas vienam posmam. Paredzamais gatavības datums tās izmanto posmam, kuram ir mazāk nekā 5 pabeigti posmi, pēc kā spriest. Tukšs: nav iestatīts. |  |
| workingHours.usualFor | Usually takes, {step} | Parasti aizņem, {step} |  |
| workingHours.h | h | h |  |

### 4.136. Jobs board: the Done column's view and search (`doneCards.*`, 24)

Added 2026-12-10 (Gary's request): how done cards look (Full, Compact, Custom, with the fields to tick and a preview) and the Done column's own search. Check the three view names first: they also appear in What's new 2.5.0 (4.0, row 18). `doneCards.dateFormat` is a date pattern (d day, MMM month, yyyy year): only its order and punctuation may change.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| doneCards.view | How done cards look | Gatavo karšu skats | Вид готовых карточек |
| doneCards.full | Full | Pilns | Полный |
| doneCards.compact | Compact | Kompakts | Компактный |
| doneCards.custom | Custom | Pielāgots | Свой |
| doneCards.compactHelp | One line per job: patient · work (teeth), with the job number and the finish date. | Viena rinda katram darbam: pacients · darbs (zobi), darba numurs un pabeigšanas datums. | Одна строка на работу: пациент · работа (зубы), номер работы и дата готовности. |
| doneCards.customHelp | Tick what a done card shows. The order stays the same on every card. | Atzīmējiet, ko rāda gatavā karte. Secība visās kartēs ir vienāda. | Отметьте, что показывает готовая карточка. Порядок на всех карточках одинаковый. |
| doneCards.preview | Preview | Priekšskatījums | Предпросмотр |
| doneCards.noPreview | No finished job this week to preview. | Šonedēļ nav gatava darba priekšskatījumam. | На этой неделе нет готовой работы для предпросмотра. |
| doneCards.fullPreview | Done cards look as they do on the rest of the board. | Gatavās kartes izskatās tāpat kā pārējā dēlī. | Готовые карточки выглядят так же, как на остальной доске. |
| doneCards.dateFormat | d MMM yyyy | d. MMM yyyy | d MMM yyyy |
| doneCards.fieldPatient | Patient | Pacients | Пациент |
| doneCards.fieldClient | Client | Klients | Клиент |
| doneCards.fieldWork | Work type | Darba veids | Вид работы |
| doneCards.fieldTeeth | Teeth | Zobi | Зубы |
| doneCards.fieldJobCode | Job number | Darba numurs | Номер работы |
| doneCards.fieldFinished | Finish date | Pabeigšanas datums | Дата готовности |
| doneCards.fieldDoer | Who did it | Kas izdarīja | Кто сделал |
| doneCards.fieldMaterial | Material | Materiāls | Материал |
| doneCards.fieldShade | Shade | Tonis | Оттенок |
| doneCards.fieldPrice | Price | Cena | Цена |
| doneCards.search | Search done jobs | Meklēt gatavos darbus | Поиск готовых работ |
| doneCards.searchPlaceholder | Patient, client, job no., work… | Pacients, klients, darba nr., darbs… | Пациент, клиент, № работы, работа… |
| doneCards.searchClear | Clear search | Notīrīt meklēšanu | Очистить поиск |
| doneCards.noMatch | No done job matches. | Neviens gatavs darbs neatbilst. | Нет подходящих готовых работ. |

### 4.137. Jobs board: why a job did not move (`workflow.*`, 4)

Added 2026-12-10 (Dentiks 2.4.2 bug, fixed in 2.5.0): a step-by-step job dragged on the board told even the owner "Only the people on the stage…". Now the reason is said for the move tried, with an **Open job** button. `workflow.stageSwitchedOff` is changed (also in 4.134). The quoted button names must match the buttons themselves: `flow.done` ("Mark done") and `flow.edit` ("Edit flow"); a test checks that each text contains them.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| workflow.moveFlowJob | This job's steps are marked done one by one. Open the job and press Mark done on the current step. | Šī darba soļus atzīmē kā pabeigtus pa vienam. Atveriet darbu un pie pašreizējā soļa nospiediet „Atzīmēt kā pabeigtu”. | Шаги этой работы отмечаются выполненными по одному. Откройте работу и нажмите «Отметить выполненным» на текущем шаге. |
| workflow.moveStageNotOnJob | This job has no such step. To add it, open the job and press Edit flow. | Šim darbam nav šāda soļa. Lai to pievienotu, atveriet darbu un nospiediet „Rediģēt plūsmu”. | У этой работы нет такого шага. Чтобы добавить его, откройте работу и нажмите «Изменить поток». |
| workflow.stageSwitchedOff | This stage is switched off for this job. To switch it on, open the job, press Edit flow and turn the step on. | Šis posms šim darbam ir izslēgts. Lai to ieslēgtu, atveriet darbu, nospiediet „Rediģēt plūsmu” un ieslēdziet soli. | Этот этап отключён для этой работы. Чтобы включить его, откройте работу, нажмите «Изменить поток» и включите шаг. |
| workflow.openJob | Open job | Atvērt darbu | Открыть работу |

### 4.138. A job's pay card (`jobPay.*`, 8; `payRates.movedToTable` changed)

Added 2026-12-11 (test copy, job FUL-26-0140): the job page now lists everyone the job pays, by step and by the old rules, each line "expected" (not done yet, by today's rates) or "paid" (done), with a total per person and for the job. "Both pay" marks a rule and a step that pay one person for the same work. `jobDetail.technicianPay`, `jobDetail.designerPay` and `jobDetail.payProjectionNote` are gone (the old card). `payRates.movedToTable` is changed: a price added to the step table now also reaches open jobs.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobPay.title | Pay on this job | Atalgojums par šo darbu | Оплата по этой работе |
| jobPay.expected | expected | gaidāms | ожидается |
| jobPay.paid | paid | samaksāts | оплачено |
| jobPay.bothPay | both pay | maksā abi | оплачиваются оба |
| jobPay.bothPayHelp | Both pay: a rule and a step pay this person for the same work on this job. The payroll manager decides which to keep. | Maksā abi: noteikums un posms maksā šim darbiniekam par to pašu šajā darbā. Kuru paturēt, izlemj algu aprēķina atbildīgais. | Оплачиваются оба: правило и этап платят этому сотруднику за одно и то же в этой работе. Какой оставить, решает ответственный за оплату. |
| jobPay.notAssigned | Not assigned yet | Vēl nav piešķirts | Ещё не назначено |
| jobPay.jobTotal | Job total | Darbs kopā | Итого по работе |
| jobPay.note | Expected: by today's rates, once the step or the job is done. Paid: earned when it was done. Revisions are paid separately. | Gaidāms: pēc šodienas likmēm, kad posms vai darbs būs pabeigts. Samaksāts: nopelnīts, kad tas tika pabeigts. Pārtaisījumi tiek apmaksāti atsevišķi. | Ожидается: по сегодняшним ставкам, когда этап или работа будут готовы. Оплачено: заработано, когда было готово. Переделки оплачиваются отдельно. |
| payRates.movedToTable | In the table now, for open jobs too (their steps not done yet). Their own rules still pay until you end them: until then both pay. | Tagad tabulā, arī atvērtajiem darbiem (to nepabeigtajiem posmiem). Viņu pašu noteikumi maksā, līdz tos izbeidzat: līdz tam maksā abi. | Теперь в таблице, и для открытых работ (их невыполненных этапов). Собственные правила платят, пока вы их не завершите: до тех пор оплачиваются оба. |

### 4.139. A remake's start and the steps it redoes (`jobDetail.revision*`, 7)

Added 2026-12-11 (2.5.0): a new remake ("revision") starts again from a step of the job, for example back to Scan, and lists the steps it will redo; it needs at least one reason. "Remake" here is the word already used for a revision in each language (et "muudatus", lv "pārtaisījums", ru "переделка").

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobDetail.revisionStartFrom | Start again from | Sākt no jauna no | Начать заново с |
| jobDetail.revisionStartFromHelp | The step the remake goes back to. Every step from there on is done again. | Solis, uz kuru pārtaisījums atgriežas. Visi soļi no tā tiek veikti no jauna. | Шаг, к которому возвращается переделка. Все шаги начиная с него выполняются заново. |
| jobDetail.revisionStartedFrom | Started again from | Sākts no jauna no | Начато заново с |
| jobDetail.revisionRedoSteps | Steps it will redo | Soļi, kas tiks veikti no jauna | Шаги, которые будут выполнены заново |
| jobDetail.revisionRedoes | Redoes | Atkārto | Повторяет |
| jobDetail.revisionNeedsReason | Pick at least one reason. | Izvēlieties vismaz vienu iemeslu. | Выберите хотя бы одну причину. |
| jobDetail.revisionNeedsStart | Pick the step the remake starts from. | Izvēlieties soli, no kura sākas pārtaisījums. | Выберите шаг, с которого начинается переделка. |

### 4.140. Who pays for a remake (`jobDetail.revision*`, 9)

Added 2026-12-11 (2.5.0): a remake is either the lab's own cost, never on an invoice (the default, and what every older remake is), or charged to the client: then it goes on the client's invoice like a normal item, at its client price (filled from the price list, editable). `{amount}` is filled in by the app.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobDetail.revisionWhoPays | Who pays | Kas maksā | Кто платит |
| jobDetail.revisionLabCost | Lab's cost (not invoiced) | Laboratorijas izmaksas (bez rēķina) | Расход лаборатории (без счёта) |
| jobDetail.revisionChargeClient | Charge the client | Iekļaut klienta rēķinā | Выставить клиенту |
| jobDetail.revisionClientPrice | Client price | Cena klientam | Цена для клиента |
| jobDetail.revisionClientPriceHelp | Added to the client's invoice like a normal item. | Tiek pievienota klienta rēķinam kā parasta pozīcija. | Добавляется в счёт клиента как обычная позиция. |
| jobDetail.revisionFromPriceList | From the price list: {amount} €. | Pēc cenrāža: {amount} €. | По прайс-листу: {amount} €. |
| jobDetail.revisionNeedsClientPrice | Enter the client price. | Ievadiet cenu klientam. | Укажите цену для клиента. |
| jobDetail.revisionChargedToClient | Charged to the client | Iekļauts klienta rēķinā | Выставлено клиенту |
| jobDetail.revisionsChargedToClient | Remakes charged to the client | Klienta rēķinā iekļautie pārtaisījumi | Переделки, выставленные клиенту |

### 4.141. Pay again on redo, and a remake's pay on the job (`payRates.*`, 3 new, 2 changed; `jobPay.note` changed)

Added 2026-12-11 (2.5.0): a remake's redone steps are paid by each step's "Pay again on redo" setting, which Pay rates now says in words beside each box ("pays again" / "free") with a line explaining it. The job's pay card now lists a remake's pay lines too. The setting's name must read the same in `payRates.redoPays` and inside `payRates.redoHelp` and `jobPay.note`.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| payRates.redoPays (changed) | Pay again on redo | Maksāt par atkārtojumu | Оплачивать повтор |
| payRates.redoFor (changed) | Pay {step} again when it is done again: the job went back, or a remake redoes it | Maksāt par posmu {step} vēlreiz, ja tas tiek veikts atkārtoti: darbs tika atgriezts vai pārtaisījums to veic no jauna | Оплачивать этап {step} повторно, если он выполнен снова: работа вернулась или переделка выполняет его заново |
| jobPay.note (changed) | Expected: by today's rates, once the step or the job is done. Paid: earned when it was done. A remake's lines are named with it: its pay by the rules once it is finished, its redone steps by each step's "Pay again on redo". | Gaidāms: pēc šodienas likmēm, kad posms vai darbs būs pabeigts. Samaksāts: nopelnīts, kad tas tika pabeigts. Pārtaisījuma rindas ir apzīmētas ar to: tā samaksa pēc noteikumiem, kad tas ir pabeigts, un atkārtoti veiktie posmi pēc katra posma iestatījuma „Maksāt par atkārtojumu”. | Ожидается: по сегодняшним ставкам, когда этап или работа будут готовы. Оплачено: заработано, когда было готово. Строки переделки помечены ею: её оплата по правилам, когда она готова, и повторно выполненные этапы по настройке этапа «Оплачивать повтор». |
| payRates.redoHelp | Pay again on redo: when a step is done again (the job went back, or a remake starts again before it), the person who does it is paid for it again. Off: done again without pay. | Maksāt par atkārtojumu: ja posms tiek veikts vēlreiz (darbs tika atgriezts vai pārtaisījums sākas pirms tā), tā veicējs saņem samaksu par to vēlreiz. Izslēgts: atkārtojums bez samaksas. | Оплачивать повтор: когда этап выполняется снова (работа вернулась или переделка начинается до него), исполнитель получает оплату за него ещё раз. Выключено: повтор без оплаты. |

### 4.142. A workflow per item in Add Job (`flow.itemTemplate*`, 5)

Added 2026-12-11 (2.5.0): in Add Job's step 2, next to the steps, each item's workflow can be chosen; by default the one its work type is linked to (now in Settings → Stages & templates, "Steps per work type"), else the job's. The settings path must match `settingsHome.stages`. "Workflow" is the word the app already uses for a template (lv "darbplūsma", ru "процесс").

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| flow.itemTemplates | Workflow per item | Darbplūsma katrai pozīcijai | Процесс для каждой позиции |
| flow.itemTemplatesHelp | Each item's steps come from its workflow. A work type linked to a workflow in Settings → Stages & templates picks it by itself; choose another here for this job. | Katras pozīcijas posmi nāk no tās darbplūsmas. Darba veids, kas sadaļā Iestatījumi → Posmi un veidnes ir saistīts ar darbplūsmu, to izvēlas pats; šeit šim darbam var izvēlēties citu. | Этапы каждой позиции берутся из её процесса. Тип работы, связанный с процессом в Настройки → Этапы и шаблоны, выбирает его сам; здесь можно выбрать другой для этой работы. |
| flow.itemTemplateFor | Workflow for {item} | Darbplūsma: {item} | Процесс для {item} |
| flow.itemTemplateByType | {name} (by its work type) | {name} (pēc darba veida) | {name} (по типу работы) |
| flow.itemTemplateJob | {name} (the job's) | {name} (darba darbplūsma) | {name} (процесс работы) |

### 4.143. One doer per step (`flow.possibleDoer`, `flow.oneDoerOnly`, 2)

Added 2026-12-11 (2.5.0): a template step can name several people, but a job's step has one doer. In a step's editor the template's people are listed first, each marked "can do it" (short, beside a name); choosing one makes them the doer. The second is shown when a save would put a second person on a step.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| flow.possibleDoer | can do it | var veikt | может выполнить |
| flow.oneDoerOnly | A step has one person doing it. Choose one person for this step. | Posmam ir viens izpildītājs. Izvēlieties šim posmam vienu cilvēku. | У этапа один исполнитель. Выберите для этапа одного человека. |

### 4.144. Free steps: take a step yourself (`freeSteps.*`, 21; `notifications.step*`, 4)

Added 2026-12-11 (2.5.0): a step with nobody on it is free. Everyone who may do it sees it (on the board, the phone's Home and the job page) with their own pay, and takes it with one button; the clinic may ask for the owner's OK first (Settings → Stages & templates). "Take" is the word for making a step one's own; "give back" makes it free again. The teeth count is written as "teeth: 4" in Latvian and Russian so that no plural form is needed.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| freeSteps.title | Free steps | Brīvie posmi | Свободные этапы |
| freeSteps.oneTooth | 1 tooth | zobi: 1 | зубов: 1 |
| freeSteps.teeth | {n} teeth | zobi: {n} | зубов: {n} |
| freeSteps.yourPay | your pay {amount} | jūsu samaksa {amount} | ваша оплата {amount} |
| freeSteps.take | Take this step | Uzņemties šo posmu | Взять этот этап |
| freeSteps.later | Its turn comes later | Tā kārta būs vēlāk | Его очередь позже |
| freeSteps.asks | {name} asks to take it | {name} lūdz to uzņemties | {name} просит взять его |
| freeSteps.waitingOk | Waiting for the owner's OK | Gaida īpašnieka piekrišanu | Ждёт согласия владельца |
| freeSteps.approve | Approve | Apstiprināt | Одобрить |
| freeSteps.decline | Decline | Noraidīt | Отклонить |
| freeSteps.withdraw | Withdraw | Atsaukt | Отозвать |
| freeSteps.alreadyTaken | This step is already taken. | Šis posms jau ir uzņemts. | Этот этап уже взят. |
| freeSteps.yours | {step}: yours, not started yet | {step}: jūsu, vēl nav sākts | {step}: ваш, ещё не начат |
| freeSteps.giveBack | Give back | Atdot atpakaļ | Вернуть |
| freeSteps.settingTitle | Taking steps | Posmu uzņemšanās | Взятие этапов |
| freeSteps.settingSub | How a free step gets its doer | Kā brīvs posms iegūst izpildītāju | Как свободный этап получает исполнителя |
| freeSteps.settingHelp | A step with nobody on it is free: everyone who may do it (the template's people for that step, else everyone who works on jobs) sees it with their own pay and can take it. Assigning a step yourself stays possible. | Posms, kuram nav neviena, ir brīvs: visi, kas to drīkst veikt (veidnes cilvēki šim posmam, citādi visi, kas strādā ar darbiem), redz to ar savu samaksu un var to uzņemties. Posmu joprojām var piešķirt arī pats. | Этап без исполнителя свободен: все, кто может его выполнить (люди шаблона для этого этапа, иначе все, кто работает с работами), видят его со своей оплатой и могут взять. Назначать этап самому по-прежнему можно. |
| freeSteps.instant | At once | Uzreiz | Сразу |
| freeSteps.instantHelp | Whoever takes a free step first is its doer. | Kas pirmais uzņemas brīvu posmu, tas ir tā izpildītājs. | Кто первым взял свободный этап, тот и исполнитель. |
| freeSteps.needsOk | With the owner's OK | Ar īpašnieka piekrišanu | С согласия владельца |
| freeSteps.needsOkHelp | Taking a step asks the owner, who says yes or no. | Posma uzņemšanās jautā īpašniekam, kurš atbild jā vai nē. | Взятие этапа отправляет запрос владельцу, который отвечает да или нет. |
| notifications.stepFree | {stage} on job {code} is free: you can take it | Darba {code} posms {stage} ir brīvs: varat to uzņemties | Этап {stage} работы {code} свободен: можно взять |
| notifications.stepTakeRequest | Someone asks to take {stage} on job {code} | Kāds lūdz uzņemties darba {code} posmu {stage} | Кто-то просит взять этап {stage} работы {code} |
| notifications.stepTakeOk | {stage} on job {code} is yours | Darba {code} posms {stage} ir jūsu | Этап {stage} работы {code} ваш |
| notifications.stepTakeDeclined | Your request to take {stage} on job {code} was declined | Jūsu lūgums uzņemties darba {code} posmu {stage} tika noraidīts | Ваш запрос взять этап {stage} работы {code} отклонён |

### 4.145. A job's pay card: every line keeps its place (`jobPay.*`, 5 new, `jobPay.note` changed, `jobPay.paid` removed)

Added 2026-12-12 (2.5.0, Kevin's hand test): each line of the pay card has a chip saying where it stands: earned (with the date), in a payout (with its period), or expected. The footer adds "Earned" and "Expected" above the job's total.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobPay.earned | earned | nopelnīts | заработано |
| jobPay.earnedOn | earned {date} | nopelnīts {date} | заработано {date} |
| jobPay.inPayout | in payout · {period} | izmaksā · {period} | в выплате · {period} |
| jobPay.earnedTotal | Earned | Nopelnīts | Заработано |
| jobPay.expectedTotal | Expected | Gaidāms | Ожидается |
| jobPay.note | Earned: the step or the job is done, on that day. In payout: a confirmed payout holds the line. Expected: by today's rates, once the step or the job is done. A remake's lines are named with it: its pay by the rules once it is finished, its redone steps by each step's "Pay again on redo". | Nopelnīts: posms vai darbs ir pabeigts, tajā dienā. Izmaksā: rinda ir apstiprinātā izmaksā. Gaidāms: pēc šodienas likmēm, kad posms vai darbs būs pabeigts. Pārtaisījuma rindas ir apzīmētas ar to: tā samaksa pēc noteikumiem, kad tas ir pabeigts, un atkārtoti veiktie posmi pēc katra posma iestatījuma „Maksāt par atkārtojumu”. | Заработано: этап или работа готовы, в тот день. В выплате: строка входит в подтверждённую выплату. Ожидается: по сегодняшним ставкам, когда этап или работа будут готовы. Строки переделки помечены ею: её оплата по правилам, когда она готова, и повторно выполненные этапы по настройке этапа «Оплачивать повтор». |

### 4.146. Free steps: one card per step, a hand button (`freeSteps.*`, 21 new, `freeSteps.yours` removed)

Added 2026-12-12 (2.5.0, Kevin's hand test): the board's Free steps mode has a column per kind of step and one small card per free step, with a round hand button that takes it. A job card on the normal board shows only a small chip with the number of its free steps. "Ready now" is a step whose turn has come; "After {step}" names the step that comes before it.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| freeSteps.someoneElse | Someone else took it | To uzņēmās kāds cits | Его взял кто-то другой |
| freeSteps.noRate | no rate | nav likmes | нет ставки |
| freeSteps.revision | Revision #{n} | Pārtaisījums Nr. {n} | Переделка №{n} |
| freeSteps.readyNow | Ready now | Var sākt tagad | Можно начинать |
| freeSteps.after | After {step} | Pēc posma {step} | После этапа {step} |
| freeSteps.overdue | Overdue | Nokavēts | Просрочено |
| freeSteps.yoursShort | Yours | Jūsu | Ваш |
| freeSteps.asked | Asked · waiting | Pajautāts · gaida | Запрошено · ждёт |
| freeSteps.filterAll | All · {n} | Visi · {n} | Все · {n} |
| freeSteps.filterReady | Ready now · {n} | Tagad · {n} | Сейчас · {n} |
| freeSteps.filterLater | Later · {n} | Vēlāk · {n} | Позже · {n} |
| freeSteps.onlyMyRate | Only steps with my rate | Tikai posmi ar manu likmi | Только этапы с моей ставкой |
| freeSteps.allJobs | All jobs | Visi darbi | Все работы |
| freeSteps.payHelp | Pay = what you get for it: your rate, else the clinic's, × teeth. | Samaksa = ko jūs par to saņemsiet: jūsu likme, citādi klīnikas, × zobi. | Оплата = что вы за это получите: ваша ставка, иначе ставка клиники, × зубы. |
| freeSteps.none | No free steps right now. | Pašlaik brīvu posmu nav. | Сейчас свободных этапов нет. |
| freeSteps.chipTitle | {n} free steps: take one (changed: see 4.148) | Brīvi posmi: {n}, uzņemieties vienu | Свободных этапов: {n}, возьмите один |
| freeSteps.takeOn | Take this step: {step}, {code} | Uzņemties šo posmu: {step}, {code} | Взять этот этап: {step}, {code} |
| freeSteps.askOn | Ask to take this step: {step}, {code} | Lūgt šo posmu: {step}, {code} | Попросить этот этап: {step}, {code} |
| freeSteps.ask | Ask to take this step | Lūgt šo posmu | Попросить этот этап |
| freeSteps.takeWithPay | Take this step · {amount} (removed: see 4.151) | Uzņemties šo posmu · {amount} | Взять этот этап · {amount} |
| freeSteps.assignInstead | Assign instead | Piešķirt citam | Назначить вместо этого |

### 4.147. The login screen: accounts on this device, dev accounts (`auth.*`, 6)

Added 2026-12-12 (2.5.0): the login screen lists the accounts signed in on this device (name and login only; a click fills it in, the password is still typed). "Dev accounts" appear only in a developer's build, never in an installed Wivo, so those four keys are seen by developers only.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| auth.onThisDevice | Signed in on this device | Pieslēgušies šajā ierīcē | Входили на этом устройстве |
| auth.forgetAccount | Forget {name} on this device | Aizmirst {name} šajā ierīcē | Забыть {name} на этом устройстве |
| auth.devAccounts | Dev accounts | Izstrādātāja konti | Аккаунты разработчика |
| auth.devOtherProject | Another Supabase project ({url}): not this build's | Cits Supabase projekts ({url}): nav šīs versijas | Другой проект Supabase ({url}): не этой сборки |
| auth.devNoSession | password needed | vajadzīga parole | нужен пароль |
| auth.devSignInAgain | The saved session of {email} no longer works: sign in once with the password, and it is saved again. | Saglabātā {email} sesija vairs nedarbojas: piesakieties vienreiz ar paroli, un tā tiks saglabāta no jauna. | Сохранённый сеанс {email} больше не действует: войдите один раз с паролем, и он сохранится снова. |

### 4.148. Free steps: the hand chip on a job card (`freeSteps.chip*`, 2)

Added 2026-12-12 (2.5.0): the orange hand chip in a job card's top-right corner, its tooltip and its name for a screen reader. `chipTitle` (in 4.146 above) has new words.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| freeSteps.chipTitle | {n} free steps: take one | Brīvi posmi: {n}, uzņemieties vienu | Свободных этапов: {n}, возьмите один |
| freeSteps.chipOne | 1 free step: take it | 1 brīvs posms: uzņemieties to | 1 свободный этап: возьмите его |

### 4.149. The revision editor in three steps (`revisionEditor.*`, 49)

Added 2026-12-12 (2.5.0): Add revision and Edit revision open one editor in three steps (Remake, Teeth & work, Review). Step 1 shows the job's steps as a row: kept, start here, done again, and whether each redo pays.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| revisionEditor.chip | Revision #{n} | Pārtaisījums Nr. {n} | Переделка №{n} |
| revisionEditor.title | Remake of {code} | {code} pārtaisījums | Переделка {code} |
| revisionEditor.titleNoCode | Remake | Pārtaisījums | Переделка |
| revisionEditor.firstDone | first done {date} | pirmoreiz gatavs {date} | впервые готово {date} |
| revisionEditor.steps | Steps of the remake | Pārtaisījuma soļi | Шаги переделки |
| revisionEditor.stepRemake | Remake | Pārtaisījums | Переделка |
| revisionEditor.stepWork | Teeth & work | Zobi un darbs | Зубы и работа |
| revisionEditor.stepReview | Review | Pārskats | Проверка |
| revisionEditor.startHelp | Click a step. It and every step after it are done again. | Noklikšķiniet uz posma. Tas un visi posmi pēc tā tiek veikti no jauna. | Нажмите на этап. Он и все этапы после него делаются заново. |
| revisionEditor.startHere | Start here | Sākt šeit | Начать здесь |
| revisionEditor.kept | Kept | Saglabāts | Сохраняется |
| revisionEditor.notDoneAgain | not done again | netiek veikts no jauna | не делается заново |
| revisionEditor.doneAgain | Done again | Tiek veikts no jauna | Делается заново |
| revisionEditor.paysAgain | pays again | tiek apmaksāts vēlreiz | оплачивается снова |
| revisionEditor.noRedoPay | no pay for the redo | par atkārtošanu nemaksā | переделка не оплачивается |
| revisionEditor.paysNobody | pays nobody | nemaksā nevienam | никому не оплачивается |
| revisionEditor.summaryAfter | {step} and the {n} steps after it are done again. | {step} un nākamie posmi ({n}) tiek veikti no jauna. | {step} и следующие за ним этапы ({n}) делаются заново. |
| revisionEditor.summaryOne | {step} is done again. | {step} tiek veikts no jauna. | {step} делается заново. |
| revisionEditor.summaryKept | Kept, not done again: {steps}. | Saglabāts, netiek veikts no jauna: {steps}. | Сохраняется, не делается заново: {steps}. |
| revisionEditor.summaryPay | Pay for the redo follows each step's "Pay again on redo" (Payroll → Pay rates); the job's step doers do it. | Atkārtošanas samaksa seko katra posma iestatījumam „Maksāt par atkārtojumu” (Algas → Likmes); to veic darba posmu izpildītāji. | Оплата переделки следует настройке каждого этапа «Оплачивать повтор» (Зарплата → Ставки); делают исполнители этапов работы. |
| revisionEditor.summaryNotPaid | Marked "Not paid" (on Review): nobody is paid for the redo. | Atzīmēts “Neapmaksāts” (Pārskatā): par atkārtošanu nemaksā nevienam. | Отмечено «Не оплачивается» (в Проверке): за переделку никому не платят. |
| revisionEditor.noStartStep | This remake was made before start steps existed: it keeps its status. | Šis pārtaisījums izveidots pirms sākuma posmiem: tas saglabā savu statusu. | Эта переделка сделана до появления начальных этапов: её статус сохраняется. |
| revisionEditor.whatWentWrong | What went wrong | Kas nogāja greizi | Что пошло не так |
| revisionEditor.needsNote | Describe what has to change. | Aprakstiet, kas jāmaina. | Опишите, что нужно изменить. |
| revisionEditor.labCost | Lab's cost · not invoiced | Laboratorijas izmaksas · netiek rēķinātas | Расход лаборатории · без счёта |
| revisionEditor.labCostHelp | The default. Cost to the lab: about {amount} € (the remake cost on Review). | Pēc noklusējuma. Izmaksas laboratorijai: ap {amount} € (pārtaisījuma izmaksas Pārskatā). | По умолчанию. Расход лаборатории: около {amount} € (стоимость переделки в Проверке). |
| revisionEditor.labCostHelpNone | The default. The lab carries the cost. | Pēc noklusējuma. Izmaksas sedz laboratorija. | По умолчанию. Расходы несёт лаборатория. |
| revisionEditor.chargeClientHelp | On the client's next invoice, at the price you set here. | Klienta nākamajā rēķinā, par šeit norādīto cenu. | В следующем счёте клиента, по цене, указанной здесь. |
| revisionEditor.date | Due date | Termiņš | Срок |
| revisionEditor.time | Time | Laiks | Время |
| revisionEditor.noDue | no due date | bez termiņa | без срока |
| revisionEditor.summary | Summary | Kopsavilkums | Сводка |
| revisionEditor.startsFrom | Starts again from | Sākas no jauna no | Начинается снова с |
| revisionEditor.startAndAfter | {step} and the {n} steps after it | {step} un nākamie posmi ({n}) | {step} и следующие этапы ({n}) |
| revisionEditor.descriptionShort | Description | Apraksts | Описание |
| revisionEditor.due | Due | Termiņš | Срок |
| revisionEditor.change | Change | Mainīt | Изменить |
| revisionEditor.whoAndIds | Who and references | Kas un atsauces | Кто и ссылки |
| revisionEditor.paidHelp | Paid: the redo is paid by the pay rules. Not paid: the lab's fault, nobody is paid for the redo. | Apmaksāts: atkārtošanu apmaksā pēc samaksas noteikumiem. Neapmaksāts: laboratorijas kļūda, par atkārtošanu nemaksā nevienam. | Оплачивается: переделка оплачивается по правилам оплаты. Не оплачивается: ошибка лаборатории, за переделку никому не платят. |
| revisionEditor.amount | Amount | Summa | Сумма |
| revisionEditor.removeCost | Remove this cost | Noņemt šīs izmaksas | Удалить этот расход |
| revisionEditor.workHelp | The work as it is now: change only what the remake changes. | Darbs, kāds tas ir tagad: mainiet tikai to, ko maina pārtaisījums. | Работа как сейчас: меняйте только то, что меняет переделка. |
| revisionEditor.backToJob | Back to the job | Atpakaļ pie darba | Назад к работе |
| revisionEditor.back | Back | Atpakaļ | Назад |
| revisionEditor.sameWork | Same teeth & work → Review | Tie paši zobi un darbs → Pārskats | Те же зубы и работа → Проверка |
| revisionEditor.continueWork | Continue · Teeth & work | Turpināt · Zobi un darbs | Далее · Зубы и работа |
| revisionEditor.continueReview | Continue · Review | Turpināt · Pārskats | Далее · Проверка |
| revisionEditor.fillMarked | Fill in the marked fields first. | Vispirms aizpildiet atzīmētos laukus. | Сначала заполните отмеченные поля. |
| revisionEditor.footerHelp | Step 2 opens with the job's teeth and work filled in: change only what the remake changes. Print ID, design ID and extra costs are on Review. | 2. solis atveras ar jau aizpildītiem darba zobiem un darbu: mainiet tikai to, ko maina pārtaisījums. Drukas ID, dizaina ID un papildu izmaksas ir Pārskatā. | Шаг 2 открывается с уже заполненными зубами и работой: меняйте только то, что меняет переделка. ID печати, ID дизайна и доп. расходы — в Проверке. |

### 4.150. The job's pay card: what the chips mean (`jobPay.*`, 6)

Added 2026-12-12 (2.5.0): the long note under the pay card (`jobPay.note`, removed) became the three chips with one short line each, the Undo done line and the remake line. In 4.149, `revisionEditor.summaryPay` now uses the app's own names for the setting and the tab (Pay rates).

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| jobPay.inPayoutPlain | in payout | izmaksā | в выплате |
| jobPay.legendEarned | written when the step was marked done; stays on the job | ierakstīts, kad posms atzīmēts kā pabeigts; paliek pie darba | записывается, когда этап отмечен готовым; остаётся на работе |
| jobPay.legendPayout | a payout took it; frozen | iekļauts izmaksā; vairs nemainās | вошло в выплату; больше не меняется |
| jobPay.legendExpected | step not done yet: by today's rates | posms vēl nav pabeigts: pēc šodienas likmēm | этап ещё не готов: по сегодняшним ставкам |
| jobPay.legendUndo | Undo done removes the earned line (unless it is in a payout). The completion-date line shows only on a done job. | Pabeigšanas atcelšana noņem nopelnīto rindu (ja tā nav izmaksā). Pabeigšanas datuma rinda redzama tikai pabeigtam darbam. | Отмена готовности убирает строку «заработано» (если она не в выплате). Строка даты готовности видна только у готовой работы. |
| jobPay.legendRemake | A remake's lines carry its name; its redone steps pay by each step's "Pay again on redo". | Pārtaisījuma rindas ir apzīmētas ar to; atkārtoti veiktos posmus apmaksā pēc katra posma iestatījuma „Maksāt par atkārtojumu”. | Строки переделки помечены ею; повторно выполненные этапы оплачиваются по настройке этапа «Оплачивать повтор». |

### 4.151. Free steps in the job's step boxes (`freeSteps.forYou`, 1)

Added 2026-12-12 (2.5.0): the job page takes a free step inside its step box, with my pay on its own line above "Take this step". `freeSteps.takeWithPay` (4.146) is removed.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| freeSteps.forYou | {amount} for you | {amount} jums | {amount} вам |

### 4.152. Dev accounts: "Forget on this computer" (`auth.devForget`, 1)

Added 2026-12-12 (2.5.0): a development build only. Sign out keeps a dev account's saved session; the "x" beside the account ends it and removes the account.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| auth.devForget | Forget {name} on this computer (ends its saved session) | Aizmirst {name} šajā datorā (beidz saglabāto sesiju) | Забыть {name} на этом компьютере (завершает сохранённый сеанс) |

### 4.153. The 2026 look (2.6.0): the menu's groups, the job page, Overview, the Jobs views, the job card (28)

Added 2026-12-14 (2.6.0, a visual release): the menu in four groups and
the person's own menu at its foot; the job page's four cards; Overview's
three panels; the Jobs page's views (Board, Table, Free steps, Done) and
the new job card ("3 of 7" steps, the due date, "Overdue · {date}");
Export on a list page; Wivo, the new look's theme. `jobCard.stepsTitle`
now uses the step word of `flow.stepsDone` (lv "posms", ru "этап");
`topBar.searchShortcut` is a key name and stays as it is.
Added 2026-12-15: the foot of the menu, in a window with room for the
full menu: "Keep menu open" (the menu opened over the page from its
icons) and "Collapse menu" (the wide menu).

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| sidebar.groupWork | Work | Darbs | Работа |
| sidebar.groupPeople | People | Cilvēki | Люди |
| sidebar.groupMoney | Money | Nauda | Деньги |
| sidebar.groupLab | Lab | Laboratorija | Лаборатория |
| sidebar.account | Your account | Jūsu konts | Ваш аккаунт |
| page.export | Export | Eksportēt | Экспорт |
| jobPage.details | Job details | Darba dati | Данные работы |
| jobPage.revisionDetails | Revision details | Pārtaisījuma dati | Данные переделки |
| jobPage.production | Production | Izgatavošana | Производство |
| jobPage.price | Price and payment | Cena un apmaksa | Цена и оплата |
| jobPage.back | Back | Atpakaļ | Назад |
| overviewPage.jobStatus | Job status | Darbu statuss | Статус работ |
| overviewPage.dueToday | Due today | Termiņš šodien | Срок сегодня |
| overviewPage.activity | Recent activity | Pēdējās darbības | Последние действия |
| jobsView.views | Job views | Darbu skati | Виды работ |
| jobsView.board | Board | Dēlis | Доска |
| jobsView.done | Done | Gatavs | Готово |
| jobCard.steps | {done} of {total} | {done} no {total} | {done} из {total} |
| jobCard.stepsTitle | {done} of {total} steps done | Pabeigti {done} no {total} posmiem | Выполнено этапов: {done} из {total} |
| jobCard.due | Due {date} | Termiņš {date} | Срок {date} |
| jobCard.overdue | Overdue · {date} | Nokavēts · {date} | Просрочено · {date} |
| jobCard.nobody | Nobody has it yet | Vēl neviens nav paņēmis | Пока никто не взял |
| topBar.searchShortcut | Ctrl K | Ctrl K | Ctrl K |
| useSettings.defaultWhite | White page, light menu | Balta lapa, gaiša izvēlne | Белая страница, светлое меню |
| useSettings.wivoHint | Wivo's own look: navy menu, warm page | Wivo izskats: tumši zila izvēlne, silts fons | Собственный вид Wivo: тёмно-синее меню, тёплый фон |
| settingsPage.clinicThemeWivo | Not set: Wivo, unless a person chose their own | Nav iestatīta: Wivo, ja cilvēks nav izvēlējies savu | Не задана: Wivo, если человек не выбрал свою |
| sidebar.keepMenuOpen | Keep menu open | Paturēt izvēlni atvērtu | Не сворачивать меню |
| sidebar.collapseMenu | Collapse menu | Sakļaut izvēlni | Свернуть меню |

### The phone app's new look (2026-12-16)

The phone app: its menu, Today, My jobs, the job page's steps and its big
button ("Start {step}", "Mark {step} done", "Take this step", Undo), and
Reduce transparency in the phone's Settings. `{step}` is a step's name as
the clinic wrote it, so it stays in its basic form: the Russian and Latvian
drafts put it after or before a colon to avoid declining it.

| Key | English | Latvian (draft) | Russian (draft) |
|---|---|---|---|
| phone.menu.open | Open the menu | Atvērt izvēlni | Открыть меню |
| phone.menu.close | Close the menu | Aizvērt izvēlni | Закрыть меню |
| phone.menu.label | Menu | Izvēlne | Меню |
| phone.menu.today | Today | Šodien | Сегодня |
| phone.menu.myJobs | My jobs | Mani darbi | Мои работы |
| phone.menu.freeSteps | Free steps | Brīvie posmi | Свободные этапы |
| phone.menu.jobs | Jobs | Darbi | Работы |
| phone.menu.orders | Orders | Pasūtījumi | Заказы |
| phone.menu.recent | Recent | Nesenie | Недавние |
| phone.menu.search | Search jobs | Meklēt darbus | Искать работы |
| phone.today.yourSteps | Your steps today | Jūsu šodienas posmi | Ваши этапы на сегодня |
| phone.today.viewAll | View all | Skatīt visus | Все |
| phone.today.seeAll | See all | Skatīt visus | Все |
| phone.today.noSteps | No steps for you right now. | Pašlaik jums nav neviena posma. | Сейчас у вас нет этапов. |
| phone.today.dueToday | Due today | Termiņš šodien | Срок сегодня |
| phone.today.overdue | Overdue | Nokavēti | Просрочено |
| phone.today.freeSteps | Free steps | Brīvie posmi | Свободные этапы |
| phone.today.asked | Asked | Prasīts | Запрошено |
| phone.step.inProgress | In progress | Procesā | В работе |
| phone.step.ready | Ready | Var sākt | Можно начать |
| phone.step.next | Next | Nākamais | Далее |
| phone.step.waiting | Waiting | Gaida | Ожидает |
| phone.step.skipped | Skipped | Izlaists | Пропущен |
| phone.step.done | Done | Pabeigts | Выполнен |
| phone.step.doneAt | Done {date} | Pabeigts {date} | Выполнен {date} |
| phone.step.free | Free | Brīvs | Свободен |
| phone.step.freePay | Free · {amount} | Brīvs · {amount} | Свободен · {amount} |
| phone.step.chat | Step chat | Posma sarakste | Чат этапа |
| phone.step.tooth | tooth {teeth} | zobs {teeth} | зуб {teeth} |
| phone.step.teeth | teeth {teeth} | zobi {teeth} | зубы {teeth} |
| phone.my.now | Now | Tagad | Сейчас |
| phone.my.next | Next | Nākamie | Далее |
| phone.my.doneToday | Done today | Šodien paveikts | Сделано сегодня |
| phone.my.empty | You have no steps on any job right now. | Pašlaik jums nav posmu nevienā darbā. | Сейчас у вас нет этапов ни в одной работе. |
| phone.free.empty | No free steps right now. | Pašlaik brīvu posmu nav. | Сейчас свободных этапов нет. |
| phone.jobs.filterDueToday | Due today | Termiņš šodien | Срок сегодня |
| phone.jobs.filterOverdue | Overdue | Nokavētie | Просроченные |
| phone.jobs.clearFilter | Show all jobs | Rādīt visus darbus | Показать все работы |
| phone.job.sections | Job sections | Darba sadaļas | Разделы работы |
| phone.job.steps | Steps | Posmi | Этапы |
| phone.job.chat | Chat | Sarakste | Чат |
| phone.job.photos | Photos | Foto | Фото |
| phone.job.details | Details | Dati | Данные |
| phone.job.history | History | Vēsture | История |
| phone.job.allItems | All | Visi | Все |
| phone.job.itemSwitch | Steps of which work item | Kuras pozīcijas posmi | Этапы какой позиции |
| phone.job.more | More | Vairāk | Ещё |
| phone.job.editSteps | Edit steps | Mainīt posmus | Изменить этапы |
| phone.job.due | Due {date} | Termiņš {date} | Срок {date} |
| phone.job.overdue | Overdue {date} | Nokavēts {date} | Просрочено {date} |
| phone.job.teeth | Teeth | Zobi | Зубы |
| phone.job.noSteps | This job has no steps. | Šim darbam nav posmu. | У этой работы нет этапов. |
| phone.job.addFile | Add a photo or file | Pievienot foto vai failu | Добавить фото или файл |
| phone.action.start | Start {step} | Sākt: {step} | Начать: {step} |
| phone.action.done | Mark {step} done | {step}: pabeigts | {step}: готово |
| phone.action.take | Take this step | Paņemt šo posmu | Взять этот этап |
| phone.action.ask | Ask to take this step | Lūgt šo posmu | Попросить этот этап |
| phone.action.chooseStart | Start {step} for which item? | Kurai pozīcijai sākt: {step}? | Для какой позиции начать: {step}? |
| phone.action.chooseDone | Mark {step} done for which item? | Kurai pozīcijai pabeigts: {step}? | Для какой позиции готово: {step}? |
| phone.action.chooseTake | Which step do you take? | Kuru posmu ņemat? | Какой этап вы берёте? |
| phone.action.startAll | All {n} | Visi {n} | Все {n} |
| phone.action.cancel | Cancel | Atcelt | Отмена |
| phone.action.undo | Undo | Atsaukt | Отменить |
| phone.action.started | {step} started | {step}: sākts | {step}: начато |
| phone.action.markedDone | {step} marked done | {step}: atzīmēts kā pabeigts | {step}: отмечено готовым |
| phone.action.taken | {step} is yours | {step} tagad ir jūsu | {step} теперь ваш |
| phone.action.asked | Asked for {step} | Prasīts posms: {step} | Запрошен этап: {step} |
| phone.glass.reduceHelp | On this phone only: Wivo Glass without the frosted blur, with more solid surfaces. Quicker on a slower phone. | Tikai šajā tālrunī: Wivo Glass bez matētā izpludinājuma, ar blīvākām virsmām. Ātrāk lēnākā tālrunī. | Только на этом телефоне: Wivo Glass без матового размытия, с более плотными поверхностями. Быстрее на медленном телефоне. |
| phone.sound.intro | For this phone only. A sound never says anything on its own — whatever it accompanies is always on screen too. | Tikai šim tālrunim. Skaņa pati neko nepasaka — viss, ko tā pavada, vienmēr ir redzams arī ekrānā. | Только для этого телефона. Звук никогда не сообщает ничего сам по себе — то, что он сопровождает, всегда видно и на экране. |
| phone.glass.autoOn | Turned on automatically: this phone drew Wivo Glass slowly. You can turn it off. | Ieslēgts automātiski: šis tālrunis Wivo Glass zīmēja lēni. To var izslēgt. | Включено автоматически: этот телефон рисовал Wivo Glass медленно. Можно выключить. |
| phone.glass.gpuOff | Always on here: this phone has no graphics acceleration for the frosted blur. | Šeit vienmēr ieslēgts: šim tālrunim nav grafikas paātrinājuma matētajam izpludinājumam. | Здесь всегда включено: у этого телефона нет графического ускорения для матового размытия. |
| phone.glass.noticeTitle | Wivo Glass, lighter on this phone | Wivo Glass, vieglāks šajā tālrunī | Wivo Glass, облегчённый на этом телефоне |
| phone.glass.noticeBody | This phone drew the frosted glass slowly, so Wivo now shows it with more solid surfaces. To change it: Settings → Reduce transparency. | Šis tālrunis matēto stiklu zīmēja lēni, tāpēc Wivo tagad rāda blīvākas virsmas. Lai mainītu: Iestatījumi → Samazināt caurspīdīgumu. | Этот телефон рисовал матовое стекло медленно, поэтому Wivo показывает более плотные поверхности. Изменить: Настройки → Уменьшить прозрачность. |

## Wivo Network, part 1: the new look (2026-12-16)

Frame (sidebar, tab bar), My orders, New order, Labs and clinics, drafts and the privacy line. Latvian and Russian are drafts.

| key | en | lv | ru |
| --- | --- | --- | --- |
| network.navLabs | Labs | Laboratorijas | Лаборатории |
| network.sideOrders | Orders | Pasūtījumi | Заказы |
| network.sideNetwork | Network | Tīkls | Сеть |
| network.sideAccount | Account | Konts | Аккаунт |
| network.labsTitle | Labs and clinics | Laboratorijas un klīnikas | Лаборатории и клиники |
| network.tabDrafts | Drafts | Melnraksti | Черновики |
| network.nOpen | {n} open | Atvērti: {n} | Открытых: {n} |
| network.nDone | {n} done | Pabeigti: {n} | Завершённых: {n} |
| network.nAll | {n} in all | Kopā: {n} | Всего: {n} |
| network.searchAll | Order, your reference, lab… | Pasūtījums, jūsu atsauce, laboratorija… | Заказ, ваш номер, лаборатория… |
| network.searchLabs | Lab, clinic or city | Laboratorija, klīnika vai pilsēta | Лаборатория, клиника или город |
| network.selectOrder | Choose an order to see it here. | Izvēlieties pasūtījumu, lai to redzētu šeit. | Выберите заказ, чтобы увидеть его здесь. |
| network.orderLabel | Order | Pasūtījums | Заказ |
| network.orderTo | To {clinic} · your reference {ref} · no patient name sent | Saņēmējs: {clinic} · jūsu atsauce {ref} · pacienta vārds nav nosūtīts | Кому: {clinic} · ваш номер {ref} · имя пациента не отправлено |
| network.statusTitle | Status | Statuss | Статус |
| network.progressNote | You see the order’s progress, not the lab’s internal steps or people. | Jūs redzat pasūtījuma gaitu, nevis laboratorijas iekšējos soļus vai cilvēkus. | Вы видите ход заказа, но не внутренние этапы и людей лаборатории. |
| network.pdf | PDF | PDF | PDF |
| network.addFile | Add file | Pievienot failu | Добавить файл |
| network.addFileTitle | Check before sending | Pārbaudiet pirms nosūtīšanas | Проверьте перед отправкой |
| network.addFileCheck | These go to {clinic}, with your order {ref}. Make sure they are the right files, and that no file name or note names the patient. | Faili aizies saņēmējam {clinic}, ar jūsu pasūtījumu {ref}. Pārbaudiet, vai tie ir īstie faili un vai pacienta vārda nav ne faila nosaukumā, ne piezīmē. | Файлы уйдут получателю {clinic}, с вашим заказом {ref}. Проверьте, что это нужные файлы и что имени пациента нет ни в названиях файлов, ни в заметке. |
| network.addFileNote | Note (optional) | Piezīme (nav obligāta) | Заметка (необязательно) |
| network.addFileSend | Send to {clinic} | Nosūtīt: {clinic} | Отправить: {clinic} |
| network.addFileCancel | Cancel | Atcelt | Отмена |
| network.addFilePartial | Not every file was sent. The ones listed have not gone yet: try again. | Ne visi faili tika nosūtīti. Sarakstā redzamie vēl nav aizgājuši: mēģiniet vēlreiz. | Отправлены не все файлы. Файлы из списка ещё не ушли: попробуйте ещё раз. |
| network.priceEstimatedShort | {price} (estimated) | {price} (aptuveni) | {price} (ориентировочно) |
| network.priceWaitingShort | Price to come | Gaidām cenu | Ждём цену |
| network.priceDeclinedShort | {price} (declined) | {price} (noraidīta) | {price} (отклонена) |
| network.privacyLine | Your patient’s name never leaves your clinic. Only your reference goes with the order. | Pacienta vārds nekad neatstāj jūsu klīniku. Ar pasūtījumu aiziet tikai jūsu atsauce. | Имя пациента никогда не покидает вашу клинику. С заказом уходит только ваш номер. |
| network.stepLab | Lab | Laboratorija | Лаборатория |
| network.stepTeethWork | Teeth and work | Zobi un darbs | Зубы и работа |
| network.stepFilesSend | Files and send | Faili un nosūtīšana | Файлы и отправка |
| network.yourOrder | Your order | Jūsu pasūtījums | Ваш заказ |
| network.nothingChosen | Nothing chosen yet. | Vēl nekas nav izvēlēts. | Пока ничего не выбрано. |
| network.oneItem | 1 item | 1 pozīcija | 1 позиция |
| network.nItems | Items: {n} | Pozīcijas: {n} | Позиций: {n} |
| network.whatToMake | What to make | Ko izgatavot | Что изготовить |
| network.otherShade | Other shade | Cita nokrāsa | Другой оттенок |
| network.archUpper | Upper | Augšējais | Верхняя |
| network.archLower | Lower | Apakšējais | Нижняя |
| network.archBoth | Both | Abi | Обе |
| network.saveDraft | Save draft | Saglabāt melnrakstu | Сохранить черновик |
| network.draftSaveFailed | This browser would not keep the draft. | Šī pārlūkprogramma neļāva saglabāt melnrakstu. | Этот браузер не дал сохранить черновик. |
| network.noDrafts | No drafts on this device. | Šajā ierīcē melnrakstu nav. | На этом устройстве черновиков нет. |
| network.draftsHelp | Drafts are kept on this device only. Files are chosen again when you continue. | Melnraksti tiek glabāti tikai šajā ierīcē. Turpinot faili jāizvēlas vēlreiz. | Черновики хранятся только на этом устройстве. Файлы выбираются заново, когда вы продолжите. |
| network.draftRemove | Delete this draft | Dzēst melnrakstu | Удалить черновик |
| network.draftRemoveAsk | Delete this draft? It is kept only on this device, so it cannot be brought back. | Dzēst šo melnrakstu? Tas glabājas tikai šajā ierīcē, tāpēc to nevarēs atgūt. | Удалить черновик? Он хранится только на этом устройстве, вернуть его будет нельзя. |
| network.draftLabGone | You are not connected to this lab now. | Pašlaik jūs neesat savienots ar šo laboratoriju. | Сейчас вы не подключены к этой лаборатории. |
| network.allCountries | All countries | Visas valstis | Все страны |
| network.connectedOnly | Connected only | Tikai savienotās | Только подключённые |
| network.yourLabs | Your labs and clinics | Jūsu laboratorijas un klīnikas | Ваши лаборатории и клиники |
| network.otherLabs | On Wivo Network | Wivo Network | В Wivo Network |
| network.pricesForYou | Prices for you | Cenas jums | Цены для вас |
| network.noPricesShown | This lab shows you no prices. | Šī laboratorija jums cenas nerāda. | Эта лаборатория не показывает вам цены. |
| network.sendAnOrder | Send an order | Nosūtīt pasūtījumu | Отправить заказ |
| network.ordersWithLab | Orders with this lab | Pasūtījumi šajā laboratorijā | Заказы в эту лабораторию |
| network.notConnected | Not connected | Nav savienota | Не подключена |
| network.connectToSee | Once they confirm, you can send them orders and see the prices they set for you. | Kad viņi apstiprinās, varēsiet sūtīt viņiem pasūtījumus un redzēt cenas, ko viņi jums nosaka. | Когда они подтвердят, вы сможете отправлять им заказы и видеть цены, которые они для вас установят. |
| network.chooseLab | Choose a lab to see it here. | Izvēlieties laboratoriju, lai to redzētu šeit. | Выберите лабораторию, чтобы увидеть её здесь. |
| network.glassNoticeBody | This device drew the frosted glass slowly, so it is now shown with more solid surfaces. To change it: Profile → Reduce transparency. | Šī ierīce matēto stiklu zīmēja lēni, tāpēc tagad virsmas ir blīvākas. Lai mainītu: Profils → Samazināt caurspīdīgumu. | Это устройство медленно рисовало матовое стекло, поэтому теперь поверхности более плотные. Изменить: Профиль → Уменьшить прозрачность. |
| network.listPricing | Lab is working out the price | Laboratorija aprēķina cenu | Лаборатория считает цену |
| network.listWaits | Waiting for the lab to accept | Gaida, kad laboratorija pieņems | Ждёт, когда лаборатория примет |
| network.listWorking | Lab is working on it | Laboratorija pie tā strādā | Лаборатория работает над ним |
| network.listReady | Ready at the lab | Gatavs laboratorijā | Готово в лаборатории |
| network.listSent | On its way: tell us when it arrives | Ceļā: paziņojiet, kad pienāk | В пути: сообщите, когда придёт |
| network.listProblem | Lab is answering | Laboratorija atbild | Лаборатория отвечает |
| network.listRate | Rate the work, 10 seconds | Novērtējiet darbu, 10 sekundes | Оцените работу, 10 секунд |
| network.listRejected | The lab could not take it | Laboratorija to nevarēja pieņemt | Лаборатория не смогла взять |
| network.listCancelled | Cancelled | Atcelts | Отменён |
