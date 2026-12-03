Test in this order — it's sequenced so a failure early explains failures later, rather than you chasing three symptoms of one cause.

1. Clinic settings sync — do this first
Everything downstream reads these, and if the first-run seeding went wrong, prices and colours will be wrong everywhere else.

Open Seaded → Valikud. Are your work types, colours and prices there — or did it reset to defaults? (Defaults = seeding failed, stop and tell me.)
Green banner at the top of clinic sections saying settings apply clinic-wide? Orange means it fell back to local — read what it says.
Change a work type colour → calendar cards and legend repaint together.
Seaded → Kasutajaliides → Teksti suurus at 125%: whole UI scales, no scrollbars, job panel still fits the window.
If you have a second computer or login: change a price there, confirm it appears here without a restart.

2. Calendar
Muudatused show as their own cards on their own deadline day, navy badge.
Filter icon next to Esmaspäev → work type list shows your configured types, not raw text like "D14 abutmendile kroon".
Patient filter has a search box; red dots mark matching days; the 1/N arrows jump and scroll.
3. Invoicing — the most critical untested path
Create an invoice for a test patient. Number should be 2026-0001.
Pick lines from unbilled work → check net / KM / total are right (those are computed by a database trigger, so this is the real test).
Change the KM % on the invoice → totals restate.
Prindi / salvesta PDF → your clinic details, reg code, IBAN present; missing-field banner if not.
Record a partial payment → tasumata drops correctly. Then pay the rest → status flips to Makstud on its own.
Open the create form again → that job must no longer be offered (double-billing guard).
Create a second invoice → number goes to 0002.


4. Payroll
Set a rule for yourself: 15 €/hammas. Assign yourself as Teostaja on a finished job.
Töötasud → line appears with correct teeth × rate.
Add a work-type rule (e.g. Allon4 = 200 €/töö) → on an Allon4 job it must beat the per-tooth rule.
Add a disain rule and set yourself as Disainija → it adds on top.
Kinnita väljamakse → lines vanish from unpaid, appear as välja makstud.
Now change your rate → the already-paid amount must not move.
5. Rahandus
Statistika → Rahandus. Coverage warnings should be honest ("12/20 tööl on teostaja").
Kate = arveldatud − tööjõud − materjal.
Muudatuste kahju splits by reason.
Expect this tab to be mostly zeros until steps 3 and 4 have produced real data — that's correct behaviour, not a bug.

Known gaps, so you don't report them as faults: no refunds or credit notes (your call, deliberate); overheads aren't in the margin so it's gross, not profit; pipeline.write doesn't grant a real edit since clinic settings are owner-only writes.

For feedback, the most useful format is: which step, what you expected, what happened — screenshots for anything visual. If something throws, the message text matters, since a 42501 is a permissions problem and a PGRST is a schema problem and they need different fixes.

Start with steps 1 and 3. If the settings banner is orange or the invoice number comes out wrong, send that immediately and stop — both would mean something structural I should fix before you spend time on the rest.
---

## Kaks inimest korraga (2.2.3)

Kaks test-akent, kummalgi oma userData kaust (sisselogimine, seaded, lukk):

```
npm run dev:test      # esimene aken: %APPDATA%/wivo-test-copy
npm run dev:test:2    # teine aken:   %APPDATA%/wivo-test-copy-2, pealkirjas [test 2]
```

Käivita need kahes terminalis. Teine Vite võtab ise järgmise vaba pordi.
Kolmas aken: `node scripts/dev-test-profile.mjs 3`. Logi aknad sisse kahe
eri kasutajana (või sama kasutajaga, kui proovid ühte omanikku kahes masinas).

Proovi:
- Sama töö mõlemas aknas lahti, Edit. Ühes muuda etappi, teises tähtaega.
  Salvesta mõlemad: mõlemad muudatused jäävad, etapp ei lähe tagasi.
- Mõlemas muuda sama välja (tehnik) erinevaks: teine salvestus näitab
  „Someone else changed this while you were editing" + Reload.
- Settings → Prices: ühes muuda üht töötüüpi, teises teist: mõlemad jäävad.
  Sama hind mõlemas: teise aknas bänner, mis nimetab töötüübi.
- Lisa märge mõlemas peaaegu korraga: mõlemad jäävad.
- Töö juures Duplicate → Save: uus töö, algne jääb samaks.

## Auto-uuenduse suitsutest

Jooksuta see iga kord, kui `electron`, `electron-updater` või `electron-builder`
versiooni tõstad. Kolm astet; ainult kolmas tõestab, et funktsioon töötab.

### 1. Ainult UI, ilma võrguta

```powershell
npm run build
```
Ava `out/renderer/updater.html` brauseris. Peab näitama „Uuendan Wivot…",
liikuvat riba ja „Kontrollin uuendust". Silla puudumine on lubatud — aken ei
tohi viskuda, vaid näitab staatilist teksti.

**Kontrolli ka, et fail üldse tekkis** — `out/renderer/updater.html`. Teine
Vite'i sisend on vaikne koht, kus asjad ära kaovad, ja puuduv splash on valge
kast täpselt sel hetkel, kui ta ei tohi olla.

### 2. Päris uuendaja, pakendamata

```powershell
$env:WIVO_UPDATER_DEV=1; npm run dev
```
`dev-app-update.yml` suunab feed'i ja `updaterCacheDirName: wivo-updater-dev`
hoiab testiprahi päris vahemälust eemal.

Jälgi `%APPDATA%\Wivo\updater.log`. Peab nägema `checking-for-update` →
`update-available` → `download-progress`. Fail maandub kausta
`%LOCALAPPDATA%\wivo-updater-dev\pending\`, marker tekib
`%APPDATA%\Wivo\update-state.json`.

**Paigaldust siin ei toimu** — pakendamata jooksul peatub voog sammu võrra
varem ja logi ütleb `would install … (unpackaged run, stopping)`. See on
tahtlik: `quitAndInstall` paigaldaks päriselt arendaja masinale.

Kordusluku test: kirjuta `update-state.json` käsitsi
`{"version":"99.9.9","stagedAt":"","attempts":2}` → järgmine käivitus teeb ühe
katse, siis marker kaob ja rakendus avaneb tavaliselt.

### 3. Päris masinal, kahe versiooniga *(ainus tõestus)*

1. Paigalda päris `.exe`-ga vanem versioon. Kontrolli:
   `%LOCALAPPDATA%\Programs\Wivo\` (kasutajapõhine, `perMachine: false`)
2. Jäta app lahti, avalda uuem versioon, vajuta **Seaded → Litsents →
   Kontrolli uuendusi**
3. Peab tulema nurgateade „Uuendus on valmis" ja fail
   `%LOCALAPPDATA%\wivo-updater\pending\`-sse
4. **Sulge app. Kontrolli, et sulgemisel EI paigaldata** — Task Manageris ei
   tohi olla `Wivo Setup`, Programs and Features näitab vana versiooni
5. Ava Start-menüüst → väike aken ≤1 s, „Paigaldan uuendust…", aknad kaovad,
   **Wivo avaneb ise uue versioonina**
6. Sidebar näitab uut versiooni, `update-state.json` on kadunud
7. Ava veel kord → akent ei tohi tulla

**Tõrketest, ilma milleta see ei ole testitud:**
- Lülita võrk välja, marker paigas → app peab avanema **≤ 6 s**, vanana, ilma
  ühegi dialoogita
- Käivita kaks korda kiiresti järjest → teine instants peab kohe väljuma ja
  esimese akna fookusesse tooma

## Raviplaan (2.5, neli osa: docs/PLAN-TREATMENT-PLAN.md)

Testkoopias, mitte kunagi tootmises. Migratsioonid enne: 174, 175, 176, 177,
178, igaüks eraldi SQL Editoris, järjekorras, igaühe järel
`notify pgrst, 'reload schema';` ja selle kontroll (`sql/maintenance/`:
check-patient-price-list, check-treatment-plans, check-treatment-plan-pdf,
check-treatment-plan-visits, check-accept-treatment-plan: kõik ok). Litsentsis
moodul `treatment_plans` (või litsents ilma moodulite nimekirjata) ja
Seaded → kliiniline pool sees.

1. **Hinnakiri.** Seaded → Patsiendi hinnakiri: tahvli viis ravi (kroon:
   tsirkoon 320 / metallkeraamika 240 oma laboris; e.max 420 partner Dentiks,
   5 + 4 päeva; implantaat 1 150, kirurgia 60 min „makstakse sellel
   visiidil", skann 90 päeva pärast; sild tsirkoon 240 ühiku kohta;
   eemaldamine 90), sammud (skann, siis paigaldus „ootab laborit"),
   patsiendi sõnad en/et/ru/lv. Veebilehe eelvaade ei muutu.
2. **Koostaja.** Patsient → „Raviplaan": plaan A (eemaldamine 47, implantaat
   36, sild 35–37 tsirkoon, e.max 21 22 A2, kroon 17 tsirkoon „Otsusta
   hiljem"), paketi allahindlus 5 %: **3 120 / −156 / 2 964**, „≈ 4
   visiiti". Salvesta, sulge, ava uuesti (Detailid ja visiidid →
   Raviplaanid). + Variant B, „soovitab" B-l, siis A-l.
3. **Patsiendile.** „Võrdle variante": kaardid arsti järjekorras; keel läbi
   kõigi nelja. „Näita patsiendile" (läti keeles puuduva nime nimekiri),
   täisekraan, partnerit, labori märget ega „Hind muudetud" pole; „Tagasi
   arsti vaatesse" hoides + autentimiskood. „Tee PDF": PDF plaani keeles,
   auditis enne „PDF: Raviplaan", siis „Raviplaan antud patsiendile".
4. **Visiidid ja makse.** Neli visiiti, „makstakse sellel visiidil" **678 /
   0 / 988 / 798**, ettemaks 500 esimesena, kokku 2 964; „Korraga" 2 875,08
   (3 %). Lohista e.max paigaldus visiidile 1: liigub ja märgitakse, viska
   tagasi. Igale visiidile kellaaeg, salvesta.
5. **Kinnitamine.** Arst ilma maksete muutmise õiguseta: „Ettemaks arvel;
   vastuvõtt märgib makse"; linnuke „patsient nõustus" → „Kinnita plaan ·
   broneeri 4 visiiti" → kood. Kalendris 4 visiiti, Arvetes ettemaksu arve,
   auditis plan_accept (hinnata). Kinnitatud plaan on ainult lugemiseks.
6. **Tööd skannivisiidil.** Kinnitatud plaan → Visiidid ja makse → visiit 2
   → **„Tee tööd"**: kolm tööd (sild 35–37 koos implantaadiga 36 oma
   laboris; e.max 21 22 partner Dentiks; kroon 17 „toon: vali töö
   lisamises"), igaühel tähtaeg = paigaldusvisiidile eelnev tööpäev 17:00.
   - Märgi töö 1 ja 2 → „Liida" on keelatud („Üheks tööks saab liita ainult
     ühe tegija töö"). Märgi töö 1 ja 3 → „Liida" → üks töö; „Jaga" → jälle
     eraldi.
   - Töö 1 → „Ava töö lisamises": patsient seotud, samm 2 sild 35–37,
     36 implantaadil, toon A2; samm 3 tähtaeg õige. **Loo töö** →
     visiidil „→ Töö 2026-…", nimekirjas „Tehtud tööd".
   - Kroon 17: samm 2 ei lase edasi enne, kui toon on valitud („Raviplaanis
     jäeti see hilisemaks"). Vali A1, loo.
   - e.max: samm 3 „Määra etapid partnerile" on juba Dentiks, töö laboritöö;
     vali etapid ja partneri hind (patsiendi hinda seal pole). Loo. Kui
     labori märkus nimetab patsienti, jagamine keeldutakse („eemalda nimi").
   - Dentiksi kontol: töö on näha (hambad, materjal, toon, märkus,
     tähtaeg), patsiendi nime, plaani, hinda ega visiidi kuupäeva mitte.
   - Kui töö lisamises on pooleli teine töö: „Tee tööd" ütleb seda; see
     avaneb esimesena, „Alusta algusest" annab plaani töö. Sellest teisest
     mustandist tehtud töö plaaniga ei seota.
   - Kõik tööd tehtud: „Tee tööd" kaob, visiidil kaks „→ Töö …".
7. **Patsiendi kaart.** Suu ja ajalugu → **„Näita plaani"**: kinnitatud
   plaani valitud variant katkendjoonega tänase suu peal (eemaldus punase
   ristiga), selle kõrval „Plaan, versioon 1 · variant A · Kinnitatud";
   uuesti vajutades kaob. Hammas 21 → **„Plaan hambale 21"**: uus plaan,
   21 valitud („Valitud: 21. Vali selle ravi ülalt."), vali Kroon → kroon
   21-l. Sekretär (ainult lugemine): „Näita plaani" on, „Plaan hambale 21"
   pole. Tehnik või moodul väljas: kumbagi pole.
8. **Uus versioon ja tühistamine.** „Uus versioon": v2 mustand, muuda
   visiidi aeg, eemalda visiit, kinnita: v1 ülejäänud broneeringud
   loetletakse („Tühista need visiidid" / „Jäta alles"), v1 „Asendatud",
   teist ettemaksu arvet pole. „Tühista plaan" (põhjusega): visiidid
   loetletakse, midagi ei tühistata ise.
9. **Patsiendi koopia.** Patsiendi kaart → „Eksport patsiendile": plaanid
   sees (mustand märgitud, esitatud kuupäeva ja räsiga), partnerit ega
   labori märget pole.

## Ühine raam (2.4.x, docs/PLAN-FRAMEWORK.md)

Testkoopias; migratsiooni pole. Hinnakirjas raamitüüp (Seaded → Hinnad →
kataloogist → Raamid → Titanium bar, „Asendab valikut" Metal bar).

1. **Add Job.** Implantaadisild 15–13 ja kroonid 12, 11, „Lisa raam": mõlemad
   linnukesega, 15–11 · 5 ühikut, hind kord. Kaardil joon hammaste all,
   voos raami oma etapid ja siis ühised. Loo töö.
2. **Tahvel ja töö leht.** Kaardil üks kiip „Titanium bar 15–11"; töö lehel
   raam üks rida „15–11 · 5 ühikut · Under …", kroonidel „On the bar 15–11";
   Prindi; „Mouth map" näitab joont.
3. **Edit job.** Märgi raami freesimine tehtuks, siis Edit bar → võta kroonid
   ära → Salvesta: hoiatus (kuupäev, kes) ja „Tee raam uuesti" / „Tee uus
   raam". Hinna all raami hinnarida, hind muutub ainult nupust.
4. **Arve.** Töö arvel, raam suuremaks: „Arvelda vahe" → uus arve pakub vahet
   eraldi reana; väiksemaks: arve number kreeditarve jaoks.
5. **Etapid, ajalugu, palk.** Töö lehel „Uuenda etapid"; Ajalugu: „Items on
   the bar changed"; palgareegel „ainult valikuga Metal bar" maksab raami
   eest korra.
6. **„Tee üks raam" (vanad tööd).** Töö, mille kahel osal on valik Metal bar
   (tehtud enne raame): töö lehel „Metal bar is on 2 items … Make one bar" →
   Edit job raamiga; hinna all „Now: Metal bar on 2 items … As one bar …",
   hind muutub ainult nupust; Tühista: töö jääb nagu oli. Arvel: vahe eraldi
   reana või kreeditarve. Hindade ümberarvutus ei muuda selliseid töid.
7. **Network v4 (pärast sql/191 ja `network-client` uuesti).** Klient: uus
   tellimus, sild 15–13 ja kroonid 12, 11, „Add bar" → mõlemad; hinnang raam
   kord. Labor: tellimuses raam „Under …", Accept → töö, raami `on` uued
   id-d, voos raami oma etapid ja siis ühised. Labor ilma 191-ta: kliendil
   pole „Add bar" nuppu, tellimus läheb v3-na.
