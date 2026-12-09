# Plan: a smile illustration for treatment plans

**Status: plan only, nothing built (2026-12-04).** Kevin's brief is quoted in
§1. Kevin's decisions of 2026-12-04 are written in as **decided (Kevin)**.
Where Kevin has not decided, the plan takes a default, marked
**decided: default**. The real questions are in §18.

**On the ladder:** after the treatment plan's release 4
(docs/PLAN-TREATMENT-PLAN.md §12), as small release steps (§16). The patient
sees it, so it lands by 2.5.0 or after it, not in 2.6–2.9 (Q1).

**Read with:**
- docs/PLAN-TREATMENT-PLAN.md §1 (the locked principle), §7, §8.2–8.3 (the
  builder and the options), §8.6 (the PDF), §10 (the access copy), §14 (the
  tests);
- `shared/plan/wording.ts` (the forbidden words) and
  `shared/plan/patientText.ts` (the patient dictionary);
- `resources/teeth.glb.SOURCE.md` and `scripts/teeth-to-glb.mjs` (the
  purchased tooth model);
- sql/181 (`patients.sex`), sql/183 (patient files), sql/180 (consents);
- `src/renderer/src/config/vita.ts` (today's shade swatches).

---

## In short

1. **A 2D picture, not 3D.** It is a front view of a face with a gentle
   smile. The teeth are drawn in the shade the doctor chose for each tooth.
   It is built from four layers: the mouth interior, the gums, one layer per
   tooth, and a face photo with the mouth cut out (§3). There is no WebGL and
   no 3D rotation.
2. **It is an illustration and never a shade match.** It always carries the
   label "Illustration, not a shade match", on screen, inside the image
   itself and in the PDF. It measures nothing, finds nothing and suggests
   nothing, so it stays outside the MDR (§1).
3. **The faces are AI-made photos:**
   - 6 skin tones × 2 age bands (under 50, 50+), for women and for men, and
     for men also with and without a short beard;
   - that is **36 images**, or 18 for a first set of 3 tones;
   - all use the same framing, and each image's mouth is painted solid
     black.

   A build script finds each mouth from that black area and writes the
   mouth box and the mask into a manifest (§4, §5).
4. **The front-view teeth are rendered from the tooth model Wivo already
   owns** (`resources/teeth.glb`, TurboSquid, 32 separate teeth). The
   renders are greyscale, one per tooth, plus a crown version, made once by
   a script. New art is the fallback (§6).
5. **The tint is done in code.** A greyscale tooth texture is mapped
   through a curve whose midpoint is the shade's sRGB colour. This keeps the
   highlights and the translucent incisal edge. The VITA colour table is an
   approximation, and the doc says so. "Decide later" and unknown shades are
   drawn in one neutral tooth colour (§8).
6. **Canvas 2D in the renderer.** The code is a lazy chunk, loaded only
   when the illustration is opened.
   - The builder redraws live.
   - The option cards and the PDF get a JPEG drawn once per change.
   - The PDF window runs with JavaScript off, so the PDF gets the image as a
     data URL (§10, §13).
7. **The face is chosen by default from the patient's sex and age**
   (`patients.sex`, `synniaeg`). For "other" or an empty sex, the doctor
   picks. Skin tone and beard are one click each (decided, Kevin).
8. **The skin tone is never stored on the patient.** It can reveal ethnic
   origin, which is GDPR Art. 9 data.
   - It is kept only with the plan's presentation: in the presented
     snapshot's data, and on the device until the first presentation.
   - That needs **no migration** (§11, decided: default).
9. **The data model is ready for more angles.** A face can later have
   front, three-quarter left and three-quarter right views, each with its
   own image, mask and teeth render. Version 1 is front only (decided,
   Kevin).
10. **Later, the patient's own smile photo** goes through the same pipeline.
    The photo is a patient file (sql/183, kind `photo`). The doctor marks the
    mouth by hand on the device, and the photo never leaves the clinic's
    project (§14).
11. **Effort:** about **19 working days** for v1, plus Kevin's image work
    (§16). The own-photo phase is about 11 more days, after the lawyer.

---

## 1. What it is, and what it is not

**Kevin's brief (2026-12-04, replacing the first 3D brief):**

> Layers, bottom up: 1. dark mouth interior with corner shadows; 2. gums;
> 3. front-view teeth, upper 15–25 and lower 45–35, each tooth its own layer:
> a greyscale texture tinted in code by the chosen VITA shade; crown, implant
> crown and missing tooth swap inside that layer; 4. an AI-generated face
> photo (6 skin tones × female/male, same framing) with the mouth cut out as a
> transparent mask. Per face image, store the mouth box and mask, so the teeth
> fit. Shown in the builder, on the option cards and in the plan PDF.
> Labelled "illustration, not a shade match". The same pipeline later takes
> the patient's own smile photo instead of a generated face, with the photo
> kept in the clinic's database. […] Design the data so a face set can later
> have more angles (front, ¾ left, ¾ right), each with its own image, mouth
> mask and teeth render. Version 1 is front only. Full 3D rotation is not
> planned.

**And (decided, Kevin, 2026-12-04):**
- The face's default comes from the patient's sex (sql/181) and from the age
  in the birth date (under 50 / 50+). For sex "other" or empty, the doctor
  picks.
- The doctor picks the skin tone and the beard (men: clean-shaven or a short
  beard) with one click each.
- The lip colour is a small tint in code.
- **The skin tone is not stored on the patient** (GDPR). It is remembered
  only in that plan's presentation settings, so the PDF matches.
- The set is 6 tones × 2 ages, with men in 2 beard versions: 36 images.
  Start with 3 tones if needed.
- The faces are found automatically from the solid black mouth.

### 1.1 The rule, screen by screen

The locked principle of the treatment plan holds: **"The doctor decides the
treatment; Wivo only adds up prices and times."** The illustration only
draws what the doctor already chose. In practice:

| Place | Rule |
|---|---|
| The teeth | Drawn from the option's items only: their teeth, their kind (crown, implant crown, pontic, extraction) and their shade (§7). Nothing is added, and no tooth is marked as needing anything. |
| The shade | Only the shade the doctor set on an item (`treatment_plan_items.shade`). **The illustration has no shade control of its own:** no "try A1", no slider, no "whiter". A shade changes only in the item's card in the builder, by the doctor. |
| Decide later, and unknown shades | One neutral tooth colour, the same for every case. It is never a guess of a VITA shade (§8.4). |
| The face | A default from sex and age, changed with one click. The face is a drawing aid. It is never "the patient" and never "your new smile". |
| The order | The options keep the doctor's order (A, B, C), as now. Nothing compares, scores or ranks the pictures. |
| Wording | "Illustration", "smile illustration". **Never** "simulation", "prediction", "result", "preview of your result", "your new smile", "after treatment you will look like", "shade match", "AI" or "generated" in anything the patient or the doctor reads (§17). |
| Measurement | None. Wivo reads no colour from any photo, measures no tooth and finds no shade. This holds in the later own-photo phase too (§14). |

### 1.2 Why it stays outside the MDR

The MDR (Art. 2(1)) makes software a medical device when its intended
purpose is medical: diagnosis, prevention, monitoring, **prediction**,
prognosis, treatment or alleviation of disease. MDCG 2019-11 adds a test:
the software must act on data beyond storing, showing or sending it, **for
the benefit of one patient's health**.

The illustration:
- **diagnoses nothing:** it reads no patient image in v1, and it shows only
  the doctor's choices;
- **measures nothing:** no colour, no size and no distance is taken from
  anything;
- **recommends nothing:** it has no shade, treatment or option of its own,
  and no ranking;
- **predicts nothing:** it is labelled as an illustration of the plan's
  words and colour names, on a face that is not the patient's.

**Its intended purpose, written once and used in the docs and the What's
new text:** "A picture that helps explain the treatment plan's work and
shade names to the patient. It shows only the doctor's choices. It is an
illustration: it does not measure, analyse, diagnose, predict or recommend,
and its colours are not a shade match."

The own-photo phase (§14) is the one place this needs care. A drawing on
the patient's own face comes closer to "prediction". The lawyer reads that
phase's wording before it is built (Q9).

### 1.3 The label

**Decided: default.** The label's words live in the patient dictionary
(`shared/plan/patientText.ts`), in four languages. The builder uses the same
entry in the app's language, so the exact wording has one source. The
Russian and Latvian need a native speaker's check, as the rest of the
dictionary does.

| Key | en | et | ru | lv |
|---|---|---|---|---|
| `smileLabel` (under every picture) | Illustration, not a shade match. Colours vary between screens and on paper. | Illustratsioon, mitte hambatooni määramine. Värvid on ekraaniti ja paberil erinevad. | Иллюстрация, а не подбор цвета зубов. Цвета на разных экранах и на бумаге отличаются. | Ilustrācija, nevis zobu toņa noteikšana. Krāsas dažādos ekrānos un uz papīra atšķiras. |
| `smileStamp` (inside the image, a corner) | Illustration · not a shade match | Illustratsioon · mitte hambatooni määramine | Иллюстрация · не подбор цвета | Ilustrācija · nevis toņa noteikšana |
| `smileFaceNote` (once per screen and in the PDF) | The face is an illustration, not a real person. | Nägu on illustratsioon, mitte päris inimene. | Лицо на картинке — иллюстрация, а не реальный человек. | Seja ir ilustrācija, nevis īsts cilvēks. |

All of these pass today's `FORBIDDEN_PLAN_WORDS` (no "parim", "лучш",
"предлага", "labāk", "ieteik", "AI" or "generat").

**Where the label must always be visible:**
1. **Stamped into the image itself,** bottom right, in the plan's language,
   by the one function that makes the image (§10.3). A screenshot, a crop or
   a forwarded PDF page still carries it.
2. **Under every picture** on screen: the builder, every option card (the
   doctor's view and the patient's full-screen view), and the PDF's cards.
3. **The face note,** once on each screen that shows the picture, and once
   in the PDF under the options.

**On the faces being AI-made.** The patient-facing words say "illustration,
not a real person", which is true and stays clear of the forbidden words
"AI" and "generated". The fact that the faces were made with an image
generator is written in the licences page (Settings → About) and in
`resources/smile/SOURCE.md` (§5.4).

### 1.4 The name

**Decided: default.** In the UI it is called a **"Smile illustration"**,
never a "preview". "Preview" suggests an outcome. The doc's file name keeps
Kevin's word.

It is also not "smile design": `smile_design` is already a lab work type
(`shared/case/types.ts`, an overlay), and a second meaning would confuse
both.

---

## 2. What exists today, and what it plugs into

| Piece | Where | What it gives the illustration |
|---|---|---|
| The builder | `TreatmentPlan/PlanBuilder.tsx`: rail │ map │ items; the map card has Today / Plan on top / Only plan (`PLAN_VIEWS`, line ~517) and the footer line | The place for the "Map / Smile" switch and the live picture (§12.1). The map view already says "today" or "after the option". |
| The option cards | `TreatmentPlan/PlanOptions.tsx`, `OptionCard` (line ~199): a live `CaseChart` per option; modes `doctor` and `patient` (the full-screen view, left only with a long press and a code) | The card's map is swapped for the picture (§12.2). |
| The PDF | `TreatmentPlan/planPdf.ts`: HTML → `wivo:html-to-pdf`; the window runs with `javascript: false`, loaded as a `data:` URL (`src/main/index.ts` line ~249); maps are static SVG through `safeSvg`, which **refuses `<image>`** | The picture must arrive as a finished image. A new guard admits only a JPEG data URL (§13). |
| The snapshot | `shownForSnapshot()` (`shared/plan/patientView.ts`) → `treatment_plan_snapshots.data` (jsonb, hashed, never changed) | The place for the presentation settings, with no migration (§11). |
| Shades on items | `treatment_plan_items.shade` (text, ≤ 40), `shade_later` (sql/175); `planDraft.ts` puts it in `case_item.shade.base` | One shade per item, so per tooth through the item's teeth. Incisal and cervical shades exist in `Shade` but not on plan items. |
| VITA swatches | `src/renderer/src/config/vita.ts`: 17 entries with a `hex` ("approximate tooth color for the swatch chip") | The first draft of the colour table (§8.2). Note: `ShadeField` shows `VITA_SHADES.slice(0, 16)`, which includes `A2.5` (not a VITA classical shade) and leaves out `D4` (Q7). There is no 3D-Master list; `BL1`/`BL2` appear in `MATERIAL_SHADES` (`types/job.ts`). |
| The tooth model | `resources/teeth.glb` (4 MB, 32 named teeth `tooth_11`…`tooth_48`, a `gingiva` node, diffuse and normal maps), `teeth.glb.SOURCE.md` (TurboSquid Standard licence), `Odontogram3D.tsx` (off: `SHOW_3D_TEETH = false`), and a `front` camera in `odontogram3dCore.ts` | The source of the front-view teeth (§6). |
| The mouth map art | `assets/mouthmap/teeth/<fdi>@1x/@2x.png` (colour, about 85×98 px, seen from above), made by `scripts/mouth-map.py` | **Not usable:** the wrong view and in colour. It only shows the pattern of a build script that cuts committed assets from source art kept outside git. |
| Three.js | `three` 0.169 in `dependencies` (used by `Odontogram3D` and `lib/previews.ts`) | Used only by the one-off render script (§6.3). It is **not used at run time** by the illustration. |
| The patient | `patients.sex` (female, male, other; sql/181), `patients.synniaeg` (date of birth) | The face's default (§11.1). |
| Patient files | sql/183 `patient_files` (kind `photo`), private bucket `job-files` under `patients/<clinic>/<patient>/<id>`, download only through the `file-link` Edge Function (60 s) | The own-photo phase (§14). |
| Consents | sql/180 `patient_consents`, kinds `data_processing`, `sms_reminders`, `recording` | The own-photo phase needs a decision on consent (§14.3). |
| Preview shots | `npm run plan:shots` (`scripts/plan-preview-shots.mjs`, `dev/planPreview.tsx`) | New shots of the picture in four languages and every face (§16). |
| The phone app | It has no plan screens (PLAN-TREATMENT-PLAN §13) | Nothing in v1. The tablet view comes later, and the picture works there unchanged (§10.5). |

---

## 3. The layer stack

Bottom up. Every layer is drawn in the face image's own pixel frame, so the
face never moves and the rest is fitted to it.

| # | Layer | What it is | Made by |
|---|---|---|---|
| 1 | **Mouth interior** | A dark red-brown fill of the mouth box, darker towards the two corners (the commissures) and the top. Two radial gradients. | Code (no asset). |
| 2 | **Gums** | The upper and lower gum, from the same render as the teeth (the model's `gingiva` node), tinted a little per face (`gumTint`, §4.2). | Render script (§6.3); tint in code. |
| 3a | **Lower teeth** 45 → 35 | One sprite per tooth, back teeth first, then 41 and 31 last. | Render script; tint in code (§8). |
| 3b | **Upper teeth** 15 → 25 | The same, drawn **after** the lower teeth, because the upper incisors cover the lower edges in a closed bite. 11 and 21 are drawn last. | Render script; tint in code. |
| 4 | **Lip tint and shadow** | A soft band just outside the mouth mask, in a lip colour per skin tone at low strength (Kevin: "a small tint in code"), and a 1–2 px inner shadow along the lip line, so the teeth sit inside the lips and do not float on top. | Code. |
| 5 | **The face** | The face photo with the mouth transparent (its alpha comes from the black mouth, §5.2). | Kevin's images, cut by the build script. |
| 6 | **The stamp** | `smileStamp` in the plan's language, bottom right, small, on a light plate. | Code (§1.3). |

**A tooth's layer swaps its content** by the tooth's state (§7): natural,
crown, implant crown (crown art in v1), pontic, or empty. An empty layer is
a gap that shows the interior and the gum beneath it.

**Outside the picture:** 16–18, 26–28, 36–38 and 46–48 are not drawn. An
item there shows as a hint under the picture in the builder only ("Not in
the picture: 16, 26").

---

## 4. The asset set: the data model

### 4.1 The keys

```ts
// shared/smile/types.ts (new; pure, no imports from the renderer)
export const SMILE_ANGLES = ['front', 'three_quarter_left', 'three_quarter_right'] as const
export type SmileAngle = (typeof SMILE_ANGLES)[number]      // v1 ships 'front' only

export const FACE_SEXES = ['female', 'male'] as const      // the drawing's, not the patient's
export const AGE_BANDS = ['under50', 'from50'] as const    // "under 50", "50+"
export const BEARDS = ['none', 'short'] as const           // men only
export type SkinTone = 1 | 2 | 3 | 4 | 5 | 6                // neutral numbers, never names (§5.3)

export interface FaceKey {
  sex: (typeof FACE_SEXES)[number]
  age: (typeof AGE_BANDS)[number]
  tone: SkinTone
  /** Men: 'none' or 'short'. Women: null. */
  beard: (typeof BEARDS)[number] | null
}
```

**The full set:**
- women: 6 tones × 2 ages = 12 images;
- men: 6 tones × 2 ages × 2 beards = 24 images;
- **36 images per angle.**

A first set of 3 tones has 18. The manifest lists which tones a set has, and
the tone picker shows only those.

### 4.2 The manifest

The manifest is made by the build script (§5.2) and committed:
`resources/smile/<setId>/manifest.json`.

```ts
export interface FaceSet {
  id: string                    // 'wivo-1'
  version: number               // raised whenever any image or render changes
  tones: SkinTone[]             // [1, 3, 5] at first, [1..6] later
  angles: SmileAngle[]          // ['front']
  teeth: Partial<Record<SmileAngle, TeethRender>>
  faces: FaceEntry[]
  /** Lip and gum colours per tone: small tints, set by eye once. */
  lipTint: Record<SkinTone, string>   // sRGB hex
  gumTint: Record<SkinTone, string>
}

export interface FaceEntry {
  key: FaceKey
  views: Partial<Record<SmileAngle, FaceView>>
}

export interface FaceView {
  file: string                  // 'front/f-under50-t3.webp' (the face, mouth transparent)
  size: [number, number]        // pixels
  /** Found from the black mouth (§5.2). */
  mouthBox: { x: number; y: number; w: number; h: number }
  maskArea: number              // pixels with alpha below 0.5, to spot a broken image
  sha256: string                // of `file`, so a stale manifest fails the test
  /** Hand nudges, only when the automatic fit looks wrong (§9.3). Usually absent. */
  fit?: { dx?: number; dy?: number; scale?: number; lowerDy?: number }
}

export interface TeethRender {
  angle: SmileAngle
  file: string                  // one sprite sheet, greyscale + alpha (WebP lossless)
  /** The render's own frame: where the arch's reference points are (§9.1). */
  frame: { midX: number; upperIncisalY: number; canineSpan: number; lowerIncisalY: number }
  gums: { upper: Sprite; lower: Sprite }
  /** 15..25 and 45..35, by FDI. */
  teeth: Record<number, { natural: Sprite; crown: Sprite; implantCrown?: Sprite; order: number }>
}

/** A rectangle in the sheet, where it goes in the render's frame, and its translucency map. */
export interface Sprite { sx: number; sy: number; w: number; h: number; dx: number; dy: number; tx?: number; ty?: number }
```

**Why this shape:**
- **A new angle is new entries, not new code.** It is one `TeethRender` for
  the angle and one `FaceView` per face. A face missing an angle falls back
  to `front`.
- **The teeth render is per angle and shared by all faces.** Only the fit
  is per face.
- **`implantCrown` is optional.** v1 draws an implant crown with the crown
  art (§7), and the field lets art for it come later with no code change.

### 4.3 Files and size budget

```
resources/smile/                  beside teeth.glb: the desktop reads them as bytes over IPC (§10.3);
                                  the web build copies them as static files
  SOURCE.md                       where the faces and the renders came from (§5.4, §6.4)
  wivo-1/manifest.json
  wivo-1/front/f-under50-t1.webp  … 36 faces (18 at first)
  wivo-1/front/teeth.webp         the sprite sheet (natural, crown, gums, translucency maps)
```

The manifest is also imported as JSON by the renderer, so the types and the
tests read it directly.

| Asset | Size each | Count | Total |
|---|---|---|---|
| A face, 1024 × 768, WebP q80 with alpha | 70–110 KB | 36 (18) | 2.5–4 MB (1.3–2 MB) |
| Teeth sprite sheet, 2× scale, lossless WebP | 300–500 KB | 1 per angle | ≤ 0.5 MB |
| Manifest | < 20 KB | 1 | – |

- **Budget: at most 5 MB for the set, front only.** A test fails above it.
- **Only the chosen face is fetched and decoded,** when the picture is
  first opened. Nothing is in the main bundle.
- **The source images with their black mouths are not in git** (Kevin's
  drive, as `docs/design/` for the mouth map). The committed output and the
  manifest's `sha256` are what the tests check.

---

## 5. The faces

### 5.1 Making them (Kevin)

**The brief for every image:**
- **The same framing:**
  - the head straight on;
  - the eyes on the same line;
  - the face filling the same width;
  - the mouth near the same point (about 62 % down, centred);
  - a plain light background.
- **The light:** soft and even, from the front and a little above. This is
  the light the teeth render uses (§6.3). If the face is lit from the side
  and the teeth from the front, the picture looks wrong.
- **A gentle smile with the lips parted.** The upper teeth would show, and a
  little of the lower edges.
- **The mouth painted solid black** after generating it: the whole opening
  inside the inner lip line, as pure `#000000`, with a clean edge, in a
  lossless file (PNG). Generators do not make pure black reliably, so this
  is an editing step.
- **No other pure black anywhere** in the image: no black clothing, no black
  background. Very dark hair is fine, because the script looks only for the
  mouth (§5.2), but it is safer above `#101010`.
- 36 images: 6 tones × 2 ages for women, and the same × 2 beards for men.
  Start with tones 1, 3 and 5 if needed (18 images).

### 5.2 Finding the mouth automatically (the build script)

The script is `scripts/smile-faces.mjs`, written once with no new
dependency, like `teeth-to-glb.mjs`. It is run by hand when the images
change, and its output is committed.

1. **Read each source PNG.** Its file name gives the key, for example
   `m-from50-t4-short.png`.
2. **Mark the black pixels:** a pixel is mouth if `max(r, g, b) ≤ 8`.
3. **Connected regions** (4-connected): keep the **largest region whose
   centre lies in the middle third across and the lower half down.** Refuse
   the image, with a clear message, if:
   - there is no such region;
   - its area is outside 1–8 % of the image;
   - a second region inside the mouth zone is more than 2 % of the first
     (a stray black patch).
4. **Fill the holes** in the region, so a missed speck inside the mouth is
   still mouth.
5. **The soft edge:** pixels next to the region with `8 < max ≤ 48` get a
   partial alpha (`1 − smoothstep(8, 48, max)`). The artist's own
   anti-aliasing then becomes the lip edge, with no hard rim.
6. **The mouth box** is the region's bounding box, with a few pixels added.
7. **Write the face** as WebP with alpha: the mouth transparent, the rest
   opaque. Write the manifest entry: size, `mouthBox`, `maskArea` and
   `sha256`.
8. **Print a contact sheet** (all faces composited with A2 teeth) for
   checking by eye: `npm run smile:shots` (§16).

**A test, `shared/smile/manifest.test.ts`, checks:**
- every key of the set exists for `front`, for the tones the manifest
  lists;
- each `sha256` matches its file;
- each box lies inside its image and in the expected zone;
- `maskArea` is in range;
- the set is within the size budget.

A changed image without a rerun of the script fails the test.

### 5.3 Skin tones: the words

- **The tones are numbers, "Skin tone 1 of 6" to "6 of 6",** shown as six
  round swatches. They have no names in any language.
- **No ethnic or national labels, and no Fitzpatrick types.** Fitzpatrick is
  a medical scale of how skin reacts to the sun and does not belong in an
  illustration.
- **The words are "the drawing's skin tone",** never "the patient's skin
  tone": it is a choice about a picture, not a statement about a person
  (§11.2).

### 5.4 The image generator's terms and likeness

Kevin chooses the generator. **Before any image enters the repo, check its
terms for:**

| Check | Why |
|---|---|
| Commercial use allowed on the plan used (some tools need a paid or company tier above a revenue level) | Wivo is sold. |
| Output may be used **inside a software product and redistributed** with it (the desktop installer and the web app) | The images ship in every copy. |
| No visible watermark and no attribution required in the UI | Nothing on the patient's screen but the label. |
| Wivo may edit the output (the black mouth, cropping, compression) | The pipeline changes every image. |
| No "editorial only" or "personal use" limit | – |
| Who owns the output, and is there an IP indemnity (some business tiers have one) | Purely AI-made images may not be protected by copyright, so others could copy them. That is acceptable, but it should be known. |

**No real person:**
- **Prompts never name or describe a real person,** and no reference photo
  of a real person is used.
- **Each image gets a reverse image search before use.** Any image that
  resembles an identifiable person is replaced, and so is any image someone
  later complains about.
- **No model release is needed** only because no real person is shown.
  That rests on the two steps above, so they are not optional.

**Transparency (the EU AI Act, Art. 50):**
- The "deep fake" disclosure duty is about content that resembles existing
  people, which these must not.
- Generators may add machine-readable provenance (C2PA metadata), and WebP
  conversion strips it. `SOURCE.md` keeps the record instead:
  - the generator, the plan and its terms' date;
  - the date and the prompt of every image;
  - who edited the mouth.
- **Settings → About states it plainly:** "The faces in the smile
  illustration were made with an image generator; they show no real
  person."

---

## 6. The front-view teeth

### 6.1 What exists, and what it can give

**The mouth map's tooth PNGs are seen from above and in colour, so they
cannot be used.** `resources/teeth.glb` can be used, and it is the
recommended source (**decided: default**):
- **It has 32 separate teeth,** already named by FDI (`tooth_11` …
  `tooth_48`).
- **It has a separate `gingiva`,** which gives the gum layer.
- **It has diffuse and normal maps at 1024².** A front render of 15–25
  gives each tooth roughly 60–120 px wide at 2×, which is enough for a
  picture about 600 px across.
- **It is the closed-bite variant,** with the upper incisors over the lower
  edges. That is right for a gentle smile.
- **Wivo already owns the licence,** and new angles later cost one more
  render run, not new art (§15).

**The weak points:**
- the model has no incisal translucency map (the thickness map was
  dropped), so translucency is added per sprite (§6.3, step 4);
- the model may look a little too regular. A light retouch of the
  greyscale sprites in an image editor fixes that, and the retouched sheet
  becomes the committed asset.

### 6.2 New art, the fallback

**If the renders do not sit well with photographic faces, an illustrator
paints the set:**
- 20 front-view teeth, as natural and as a crown;
- the two gums;
- the same sprite-sheet layout and manifest.

It costs about 1–2 weeks of the illustrator's time plus a fee, and new
angles would need new art each time. The pipeline does not change, so this
can be decided after step 2 (§16) has shown the renders.

### 6.3 The render script

The script is `scripts/smile-teeth-render.mjs`. It is a dev page rendered by
headless Edge or Chrome, the same way `plan-preview-shots.mjs` drives one,
using the `three` already in the dependencies.

1. **Load `teeth.glb`** from `resources/`.
2. **Set up the camera:** front, a long lens (a field of view of about 15°,
   nearly orthographic, so the face photo's perspective matches), at the
   height of the occlusal plane. The light comes from the front and a little
   above, soft, with `RoomEnvironment`.
3. **Render each visible tooth alone,** with the others hidden but still
   blocking the depth buffer. The overlaps between neighbours are then
   right, and each sprite has a clean alpha.
4. **Save each sprite as greyscale luminance,** normalised so the tooth's
   body averages **0.5**. That midpoint is the tint curve's anchor (§8.3).
   A second channel holds the **translucency** (0 at the body, rising
   towards the incisal third), painted once as a gradient along each
   tooth's long axis.
5. **The crown version:** the same tooth rendered smoother (the normal map
   weakened, the roughness lower), more even in its luminance, and with
   less translucency. This is how a crown reads from the front.
6. **Render the gums alone,** upper and lower.
7. **Pack everything into one sheet** with the frame's reference points
   (§9.1), and write `TeethRender` into the manifest.

### 6.4 The model's licence for this use

`teeth.glb.SOURCE.md` records the TurboSquid **Standard License**,
"royalty-free use in commercial business projects". Two things for Kevin to
confirm in the licence text (Q4):
- **Rendered images of the model shipped in a product,** in the desktop
  app and on the web, are normally within Standard. The sprites are renders
  inside an app, not the model's files.
- **The renders must not be offered as a downloadable asset pack.** They
  are not: they sit inside the app's bundle like any image.

The assignment clause already noted in `SOURCE.md` (rights move with a sale
of Wivo only with TurboSquid's permission) covers the renders too.

---

## 7. Each tooth's state, from the plan

The picture shows **today** or **after the option**. It follows the
builder's map view: Today → today; Plan on top and Only plan → after the
option. On an option card it is always after that option. A pure function,
`smileTeeth(today, option, priceList)`, gives each visible tooth its state
and colour, and it reads the same `mouthToday()` and plan layer that the map
draws, so the two never disagree.

| What the data says about a tooth | State drawn | Colour |
|---|---|---|
| Nothing (a natural tooth) | `natural` | neutral tooth colour (§8.4) |
| Today: missing (a job or a hand mark) and nothing planned | empty (a gap) | – |
| Planned crown, veneer, partial crown, temporary | `crown` | the item's shade |
| Planned implant + crown on it | `implantCrown` (the crown art in v1) | the item's shade |
| Planned implant with no crown item in the option | empty (healing) | – |
| Bridge: abutment teeth | `crown` | the item's shade |
| Bridge: pontics (`pontics`) | `crown` (pontic) | the item's shade |
| Implant bridge | `implantCrown` for the implants, `crown` for the pontics | the item's shade |
| Extraction, nothing replacing it | empty | – |
| Filling, inlay, onlay, root canal | `natural` (not visible from the front) | neutral |
| Whole-arch work (denture, All-on-X) | `crown` on every visible tooth of that arch | the item's shade |
| Overlays (guard, splint, tray, wax-up, smile design), framework | ignored | – |
| Today: an existing crown from a job | `crown` | **neutral** in v1 (decided: default; the job's recorded shade is an order, not a reading) |
| Primary teeth (51–85) | not drawn | – |

**Decided: default:**
- **A shade that is a group of teeth** ("A2 for 11–21") colours each of its
  teeth.
- **Two items on one tooth** (a crown on an implant): the item that draws
  last on the map wins, the same rule as the map.

---

## 8. Shade to colour

### 8.1 What can and cannot be promised

**A VITA shade is a physical tab, not a colour on a screen.** Published
CIELAB values for the VITA classical tabs differ from study to study, often
by 2–5 ΔE. They depend on the instrument, the background, the tab batch and
whether the middle third or the whole tab was measured. Converting Lab to
sRGB adds another approximation.

**On the screen:**
- the app assumes sRGB;
- clinic screens are not calibrated;
- wide-gamut laptops show colours stronger;
- the room light shifts what the eye sees;
- a printer changes everything again.

**The face's own skin tone also changes how white the teeth look**
(simultaneous contrast). This is the reason for the label: **the picture
shows that a choice has a shade, not what the shade looks like in the
mouth.** No ΔE, accuracy claim or "true colour" ever appears in the UI or
the docs.

### 8.2 The table

**`shared/smile/shadeColour.ts` (new):** one sRGB value per shade code. It
uses the approximations in `config/vita.ts` as its first draft, checked by
eye against a published Lab table. The file's header states:
- that the values are an approximation for illustration;
- which source was used.

**As built (Kevin, 2026-12-04):** the table is `shared/smile/shade.ts`
(`SHADE_LAB`, in CIELAB), and `config/vita.ts` takes its codes, groups and
swatch colours from it. 19 shades, in the ladder's order, each family held
to VITA's description by the ladder test (`shared/smile/smile.test.ts`):

| Group | Codes | Look |
|---|---|---|
| Bleached 0M (first, apart from B) | 0M1, 0M2, 0M3 | near-neutral snow white; 0M1 the brightest, each step a little less bright and slightly greyer; almost no yellow |
| A | A1, A2, A3, A3.5, A4 | reddish-brownish: warm white, darker and more yellow-brown at each step |
| B | B1, B2, B3, B4 | reddish-yellowish: B1 the lightest classical shade, B2–B4 clearly more yellow |
| C | C1, C2, C3, C4 | greyish: lower chroma and darker (older, worn teeth) |
| D | D2, D3, D4 | reddish-grey |

Not offered: A2.5 (not a VITA classical tab) and the first bleach scale
BL1–BL4. A saved one still shows as typed; BL1–BL4 are drawn as the nearest
0M (BL1 0M1, BL2 0M2, BL3 and BL4 0M3). `MATERIAL_SHADES` (`types/job.ts`)
still lists BL1/BL2 for Crown HT: that is product data, not the picker.

Later, not now: a whitening item's target on the VITA Bleachedguide
3D-MASTER scale (29 steps, 0M1 to 5M3), to show progress in steps.

**Display brightness (Kevin, 2026-12-04):** the measured table showed too
dark on a screen (0M1 looked like A1 should). One display transform, used
by both the chips and the picture, lifts every shade toward white by the
same share of its distance to white and scales its chroma by the same
gentle factor (`displayLab`); the hue is kept, so the order and the
families hold (the ladder test runs on the shown values too). It starts at
a lift of 40 (A1 L* 88, 0M1 95.2, C4 77.8), is set by eye with the
"Display brightness" slider on the calibration screen, and is kept in
faces.json (`display`). The picture has no per-face exposure or white
balance (the sclera calibration is gone), converts Lab to sRGB once, has no
tone mapping, and its light is set so the body of a front tooth comes out
at the shown lightness (within about 1.5 L*, measured on rendered faces).
The shadows (the model's occlusion, between the teeth, under the lip) are
at half the strength they had.

**Decided: default:** the swatches (`vita.ts`) and the illustration read
**one table**. A chip and the picture then never show two different "A2".
Moving the swatches onto it is part of step 1 (§16). It changes the chips'
colours only slightly.

**Free text** ("A2/A3", "3M2", a typo): it is not looked up "nearly". It is
drawn neutral, with "Shade 3M2 is drawn in a neutral colour" in the doctor's
builder only (§8.4).

### 8.3 The tint method

Each sprite is greyscale luminance `L` (0–1, the body ≈ 0.5) with alpha and
a translucency value `T` (0–1).

**For a shade colour `C` (per channel, linear light):**

```
body(L) = L ≤ 0.5 ? C × (L / 0.5)                       // shadows go darker than C
                  : C + (1 − C) × ((L − 0.5) / 0.5)      // highlights go towards white
out     = mix(body(L), incisalTone, T × 0.6)             // a cool, slightly see-through edge
alpha   = spriteAlpha × (1 − T × 0.25)                   // the interior shows a little through the edge
```

- **The curve keeps a shade's value (light or dark),** which matters most
  in VITA. A plain multiply would turn every highlight grey. A "color"
  blend mode would keep the sprite's lightness and lose the difference
  between A1 and A4.
- **`incisalTone`** is one fixed cool grey-blue. Plan items carry no incisal
  shade, so v1 does not draw `Shade.incisal`.
- **On screen** it is done per pixel on the small tooth sprites
  (`getImageData` on about 20 sprites of about 120 × 160 px), in a few
  milliseconds. The result is cached per tooth and colour.
- **The same curve as an SVG filter** (`feComponentTransfer`, `type="table"`,
  `tableValues="0 C 1"` per channel) gives exactly the same two-segment
  mapping. It is written down here for a later pure-SVG output, but v1
  does not need it (§13).
- **Gums and lips:** one small multiply tint each, per tone, from the
  manifest (`gumTint`, `lipTint`). They are set by eye once.

### 8.4 The neutral colour

**One fixed light ivory, between the A and B groups, named nowhere.** It is
used for:
- natural teeth;
- "Decide later";
- an item with no shade yet;
- a shade not in the table;
- today's existing crowns.

The patient sees no difference between these cases, which is honest: none
of them has a shade to show. The builder lists "Decide later: 21, 22" under
the picture for the doctor.

**Not a default shade:** the neutral colour is never stored, never put on an
item and never shown as a VITA code.

---

## 9. Alignment: making the teeth fit each face

### 9.1 The teeth render's frame

**The render script records four numbers** in the render's own pixels:
- `midX`: the midline between 11 and 21;
- `upperIncisalY`: the incisal edge of 11/21;
- `lowerIncisalY`: the edge of 31/41;
- `canineSpan`: from the tip of 13 to the tip of 23.

### 9.2 The automatic fit

From the face's `mouthBox` (§5.2):
- **Scale:** `canineSpan` becomes 78 % of the box width. The share is one
  constant per set, set by eye on the contact sheet.
- **Across:** `midX` goes to the box's centre.
- **Down:** `upperIncisalY` goes to 62 % of the box height, so the upper
  edge sits just above the lower lip, as in a gentle smile. The lower
  teeth's offset follows the render's own `lowerIncisalY`.
- **The lips cover the rest:** layer 5 (the face) is drawn over the teeth,
  so a tooth's root end and the back teeth's edges disappear under the lip,
  as in life.

This is a scale and a move, nothing more. Face photos made to one framing
need no more than that.

### 9.3 When the automatic fit is wrong

A face whose smile is wider or more open than the rest gets a hand nudge in
its manifest entry (`fit: { dx, dy, scale, lowerDy }`). It is written by
hand after looking at the contact sheet and kept by the script on reruns.
**The test refuses** a nudge larger than 10 % of the box, so a broken image
cannot be "fixed" with a big nudge.

**No calibration tool is needed** while the faces share one framing. If they
do not, fix the images rather than build a tool.

---

## 10. Rendering and performance

### 10.1 The approach

- **Canvas 2D,** in the renderer. There is no WebGL, so there is no WebGL
  fallback to build. It works on every desktop, in a VM, over remote
  desktop, and in Safari for the later tablet view.
- **A pure function in `shared/smile/`, `smileDrawList(set, face, angle,
  teeth, lang)`,** returns the layers in order:
  - each sprite with its place and colour;
  - the masks;
  - the stamp.

  It is testable without a DOM (vitest's jsdom has no canvas).
- **The renderer component, `smile/SmileIllustration.tsx`,** only plays the
  draw list onto a canvas. **`smileImage(drawList, { width, type })`**
  returns a JPEG data URL for the cards and the PDF. **It is the only
  function that makes a picture, and it always draws the stamp** (§17).

### 10.2 Loaded only when opened

- `React.lazy(() => import('./smile/SmileIllustration'))`. The code (a few
  KB) and the assets are not in the main bundle.
- The manifest is read when the switch is first pressed. Only the one chosen
  face's image and the teeth sheet are fetched.

### 10.3 Packaged builds: file:// and the canvas

**This is the trap `Odontogram3D` already met** (`src/main/index.ts`, the
comment on `readTeethModel`):
- the packaged renderer runs from `file://`;
- an image loaded from a `file://` URL can **taint** the canvas;
- on a tainted canvas, `getImageData` (the tint) and `toDataURL` (the
  cards and the PDF) throw.

This works in development (http://localhost) and fails in every
installation.

**Decided: default:**
- **The images are loaded as bytes and turned into a `Blob`,** then
  decoded with `createImageBitmap`. A blob is same-origin, so the canvas
  stays clean.
- **On the desktop the bytes come over IPC,** as for `teeth.glb`. The
  assets then live in `resources/smile/`, beside `teeth.glb`.
- **In the web app they come by `fetch`,** from the Pages site.
- **Step 4 (§16) is checked in a packaged build,** not only in
  `npm run dev`.

### 10.4 Targets

| Measure | Target |
|---|---|
| First picture after pressing "Smile", first time (one face of about 100 KB, the sheet of about 400 KB, decoded) | ≤ 400 ms on a 2020 office laptop |
| Redraw after a change of shade, item or tone in the builder | ≤ 16 ms (one frame); tinted sprites are cached by tooth and colour |
| One card or PDF image (800 × 600, JPEG) | ≤ 60 ms; four options ≤ 250 ms |
| Memory while open | ≤ 30 MB: one decoded face (about 3 MB), the sheet, the tint cache. Other faces are released. |
| Idle | Nothing runs: no animation loop; drawing happens only on a change. |

**The cards cache their images by a hash of the draw list,** so a card is
redrawn only when its option, the face or the language changes. Nothing is
live per card.

### 10.5 The web app

**The phone app has no plan screens in v1.** When the tablet options view
comes (PLAN-TREATMENT-PLAN §13), the same component works there:
- canvas 2D, `createImageBitmap`, and WebP with alpha all work in Safari
  14+;
- the assets come from Cloudflare Pages and are cached by the browser;
- no `ctx.filter` is used anywhere, because Safari lacks it; blurs use
  `shadowBlur`.

---

## 11. Choosing the face, and what is stored

### 11.1 The defaults (decided, Kevin)

| Field | Default | Then |
|---|---|---|
| Sex of the drawing | `patients.sex` when it is `female` or `male` | `other` or empty: **the doctor picks** before the first picture shows ("Choose a face"). |
| Age band | From `patients.synniaeg` on the day the picture is made: under 50 or 50+ | No birth date: the doctor picks. Under 18: the doctor picks (decided: default; there are no young faces in the set, Q6). |
| Beard (men) | None | One click: none / short. |
| Skin tone | The middle tone of the set (tone 3, or the middle of 3 tones) | One click on a swatch. **Never derived from anything about the patient.** |

**The defaults are worked out each time and never stored.** What the doctor
picks is stored only as the plan's presentation settings (§11.3), never on
the patient.

### 11.2 Why the skin tone needs care (GDPR)

**A skin tone chosen to look like the patient can reveal racial or ethnic
origin,** a special category under GDPR Art. 9. The plan is already health
data under Art. 9, so the plan's legal basis (health care, Art. 9(2)(h))
covers presenting it. Even so, the tone is treated with extra care:
- **Never a patient attribute:** no column, no field on the patient card,
  no "remember for this patient".
- **Never searchable or counted:** no list, filter, report, statistic or
  CSV by tone or face. No audit entry holds it (`plan_present` keeps the
  hash only).
- **Never to a partner** (no plan data reaches one, PLAN-TREATMENT-PLAN
  §5.9), never to the admin console, and never across clinics.
- **The words:** "the drawing's skin tone". The swatches are numbers.
- **Minimal:** only the tone's number and the face key, never a name for
  them.

### 11.3 Where the presentation settings live

```ts
export interface SmilePresentation {
  set: string; setVersion: number
  angle: SmileAngle                 // 'front'
  face: FaceKey                     // sex, age, tone, beard: the drawing's
}
```

| Option | How | Migration | For | Against |
|---|---|---|---|---|
| **A. A column** `treatment_plans.presentation jsonb` | Saved with the draft | **Yes**, numbered after this batch's migrations (**192 or later**; another session is writing 192+ now) | Remembered from the first click, on every computer | A migration and its leak test; the freeze trigger must let it change (or freeze it) after accepting; an editable copy of Art. 9-adjacent data that can drift from what was shown |
| **B. In the snapshot's data**, and on the device until the first presentation | `shownForSnapshot()` gains `illustration: SmilePresentation \| null`; before the first presentation, the device keeps it with the plan's local draft (the same storage and clearing as Add Job's draft) | **No** | The PDF and its snapshot are made in the same step from the same settings, so **the PDF always matches** what is recorded. A snapshot is never changed, so it is the exact record of what the patient saw. Re-presenting, and a new version, start from the latest snapshot's settings. | Before the first presentation, another computer starts from the defaults (one click). |

**Recommended, and decided: default: B.** It needs no migration and keeps
the PDF and the record consistent. It also stores the tone only where it
was actually shown to the patient, which is the narrowest place. If drafts
must remember the face across computers, option A follows later as its own
migration (192+).

**Two details of B:**
- **The `illustration` field is in the hashed data:** a snapshot records
  "shown with face woman 50+, tone 3, angle front, set wivo-1 v1".
- **A face changed in the patient's full-screen view** after it was
  presented does not make a new snapshot: the offer did not change. The
  next PDF records the face in use. (The language switch presents again,
  because the words change.)

### 11.4 The patient's access copy

**Recommended (decided: default; the lawyer confirms, Q8):**
- **The tone appears only as part of the plan's presentation,** in the
  plans section, beside the snapshot's date and hash: "Smile illustration
  shown: drawing, woman 50+, skin tone 3 of 6".
- **It never appears in the patient's details.**

**Why it is in the copy at all:** Art. 15 covers every piece of personal
data the clinic holds about the person, inferences included. Leaving out the
one item that touches Art. 9 would be the riskier choice. A plan with no
illustration shows nothing.

---

## 12. Screens

### 12.1 The builder (step 1)

**In the middle card,** beside Today / Plan on top / Only plan, there is a
second switch, **Map │ Smile** (`plan.smile.switch`, with a lucide `Smile`
icon). With Smile on, the picture replaces the map:
- **The picture:** the current option, today or after it, following the
  view switch.
- **Under it, one row of one-click choices:**
  - Woman │ Man;
  - Under 50 │ 50+;
  - (men) No beard │ Short beard;
  - the tone swatches 1…N.

  When sex or age has no default, the row shows "Choose a face" and no
  picture yet.
- **The label** `smileLabel` and the face note.
- **Hints, for the doctor only:**
  - "Not in the picture: 16, 26";
  - "Decide later: 21, 22";
  - "Shade 3M2 is drawn in a neutral colour".
- **Selecting teeth works only on the map.** The picture is not a tooth
  picker; Smile has no taps.

The switch's position is remembered on the device. The plan's footer line
stays.

### 12.2 The options (step 2: the doctor's view and the patient's)

- **A Map │ Smile switch in the view's header** turns every card's map into
  its picture. It applies to all cards at once, so the patient compares like
  with like.
- **Each card** shows its option's image (an `<img>` from the cache), with
  the short label under it. The full `smileLabel` and the face note appear
  once under the cards.
- **The face choices (sex, age, beard, tone) appear once above the cards,**
  in the plan's language. **Decided: default:** they are available in the
  patient's full-screen view too: they change only the drawing, never the
  plan, and the doctor is usually beside the patient (Q5).
- **The image's alt text** is built from the card's lines: "Illustration
  of a smile, option B: crowns 21, 22, zirconia, shade A2".
- **Nothing else changes:** the cards keep the doctor's order, and the
  patient's view still has no navigation, no partner and no lab note.

### 12.3 The PDF

See §13. **Decided: default:**
- **The picture is in the PDF when the Smile switch was on** when the PDF
  was made.
- **The PDF button's menu offers "With smile illustration"** as a tick,
  remembered on the device.

### 12.4 The app's words (i18n, en/et/ru)

| Key | en |
|---|---|
| `plan.smile.switch` | Smile |
| `plan.smile.map` | Map |
| `plan.smile.chooseFace` | Choose a face |
| `plan.smile.woman` / `plan.smile.man` | Woman / Man |
| `plan.smile.under50` / `plan.smile.from50` | Under 50 / 50+ |
| `plan.smile.noBeard` / `plan.smile.shortBeard` | No beard / Short beard |
| `plan.smile.tone` | Skin tone of the drawing |
| `plan.smile.toneN` | Skin tone {n} of {count} |
| `plan.smile.outside` | Not in the picture: {teeth} |
| `plan.smile.decideLater` | Decide later: {teeth} |
| `plan.smile.unknownShade` | Shade {shade} is drawn in a neutral colour |
| `plan.smile.inPdf` | With smile illustration |
| `plan.smile.unavailable` | The illustration could not be drawn on this computer. |

The label and the face note are **not** here: they come from the patient
dictionary in every view (§1.3).

### 12.5 The patient dictionary (en/et/ru/lv)

New keys in `PATIENT_TEXT_KEYS`, all four languages:
- `smileLabel`, `smileStamp`, `smileFaceNote`;
- `smileSwitch` (Smile), `smileMap` (Map);
- `smileWoman`, `smileMan`, `smileUnder50`, `smileFrom50`;
- `smileNoBeard`, `smileShortBeard`;
- `smileTone` ("Skin tone of the drawing"), `smileToneN`;
- `smileAlt` ("Illustration of a smile, option {label}: {lines}");
- `smileChooseFace`.

The existing "every key in every language, no empty value" test covers them.

---

## 13. The PDF

**The PDF window runs with JavaScript off and is loaded as a `data:` URL,**
so the picture must already be finished:

1. **Before the HTML is made,** the renderer calls `smileImage()` once per
   option: 800 × 600 px, JPEG quality 0.82, on white, with the stamp. Each
   image is about 50–80 KB, or about 70–110 KB as base64.
2. **`PlanPdfInput` gains `smiles: readonly (string | null)[]`,** in the
   options' order.
3. **A new guard, `safeImg`,** admits only
   `^data:image/jpeg;base64,[A-Za-z0-9+/=]+$`. Anything else is left out,
   as `safeSvg` does for maps. `safeSvg` itself is unchanged, and it still
   refuses `<image>`.
4. **Each card's `<div class="map">` gets the image under the map,** with
   `smileStamp` already in the picture and `smileLabel` under it. The face
   note appears once under the grid, beside `mapLegend`.
5. **Size budget:** the HTML with four options' images must stay **under
   1.5 MB.** A test fails above it.
   - Chromium limits URL length, and today the whole HTML travels in one
     `data:` URL.
   - If a larger PDF is ever needed, main writes the HTML to a temporary
     file and loads that instead. That is a small change in
     `src/main/index.ts`, and v1 does not need it.
6. **The order stays:** record the export, present (the snapshot now holds
   `illustration`, §11.3), then make the file (`makePlanPdf`).
7. **The export audit entry is unchanged:** the option count and the
   language only, never the face or the tone.

---

## 14. Later: the patient's own smile photo

**The same pipeline, with one change: layer 5 is the patient's own photo,
and its mouth mask is drawn by the doctor.** It is not in v1, and it needs
the lawyer first (Q9).

### 14.1 The photo

- **It is a patient file of kind `photo`** (sql/183): uploaded through
  `register_patient_file` into the private `job-files` bucket, under
  `patients/<clinic>/<patient>/<id>`.
- **It is read only through `file-link`** (a 60-second link, audited as a
  `download`).
- **It is decoded on the device.** The re-tint and the composite are made on
  the device. **Neither is uploaded or stored.** The only copy that leaves
  the device is inside the PDF the patient is given.
- **It never leaves the clinic's project.** No partner ever reads patient
  files (sql/183 rule 3), and the admin console never sees them.
- **It is in the patient's access copy already,** as a patient file.

### 14.2 Marking the mouth

**The automatic black-mouth method does not apply to a real photo.** The
doctor marks it on the device:
- **The lip line:** drag 12–16 points along the inner lip, with a soft
  edge.
- **The fit:** the midline, and the tips of 13 and 23, three points that
  replace the automatic fit of §9.2.

**The marks** (`FaceView`'s box and mask, plus the three points) are data
about the patient's photo, so they are health data:
- a new table, for example `patient_photo_marks`: `photo_id`, `angle`, the
  box, the path, the points, `made_by`, `made_at`, soft delete;
- `org_id`, RLS, `ensure_mfa_policies()` and leak tests;
- read by the access copy, or on its exempt list with the reason (the
  PLAN-TREATMENT-PLAN §10 guard);
- in its own migration, numbered at the time (192+).

**An automatic outline later** (an on-device segmentation model) is
possible, but:
- it may only propose the **lip outline for the doctor to confirm**;
- it must never label, count, score or colour anything about the teeth: no
  "discoloured", no "missing", no "worn", no shade read from the photo;
- the model's own licence and size need checking;
- it is a separate decision, after the lawyer.

**Drawn teeth on the real photo replace the patient's teeth inside the lip
line.** Wivo never "recolours the patient's teeth". Recolouring needs
per-tooth segmentation, and it would come close to measuring.

### 14.3 Consent

- sql/180's kinds (`data_processing`, `sms_reminders`, `recording`) have
  nothing for this.
- **Recommended:** a new kind, `smile_photo`, recorded before the own-photo
  mode opens (a migration widening the check, 192+), unless the lawyer
  finds the treatment basis enough for a photo taken as part of care (Q9).
- **The label then says:** "Illustration on your photo, not a shade match
  and not a prediction of the result" (the words to be confirmed by the
  lawyer).

### 14.4 Effort

About **11 days:**
- the migration and its tests: 2;
- the marking tool on the device: 4;
- the pipeline with a patient photo, the face choice skipped: 2;
- the access copy, the leak tests and the consent check: 2;
- the checks and the shots: 1.

Plus the lawyer.

---

## 15. Later: more angles

**v1 ships only `front`.** For each new angle (three-quarter left or right):
- **one render run** of the teeth at ±30° (§6.3, a camera change) and a new
  `TeethRender`, about 1 day with checking;
- **36 more images** (Kevin), painted black in the mouth, and a script run;
- **the angle picker** in the face row, shown only when the set has that
  angle for every face. Faces without it fall back to `front`.

That is about **3 days per angle,** plus the images. **Full 3D rotation is
not planned** (decided, Kevin).

---

## 16. Build order: small commits, each testable

**Every step:**
- is on `testing`, with no migration;
- has its tests, the app's i18n in en/et/ru, and the patient dictionary in
  en/et/ru/lv;
- is checked with the preview shots.

| # | Step | Days | Test |
|---|---|---|---|
| 1 | **`shared/smile/`:** the types (§4), `smileTeeth()` (§7), the shade table and the tint curve (§8), `smileDrawList()` (§10.1), the face defaults (§11.1); `vita.ts` reads the one table | 2.5 | unit tests: every row of §7's table; the tint curve at 0, 0.5 and 1; the defaults for female, male, other, empty, under 18 and no birth date; the draw list always ends with the stamp |
| 2 | **The teeth:** `scripts/smile-teeth-render.mjs` from `teeth.glb`; natural and crown sprites, the gums, the translucency, the frame; a light retouch | 4 | the contact sheet by eye; the manifest's `TeethRender` validates |
| 3 | **The faces:** `scripts/smile-faces.mjs` (§5.2), the manifest test, `SOURCE.md`; with the first 18 images | 1.5 | `manifest.test.ts`; a broken image (two black regions, no mouth) is refused with its message |
| 4 | **The compositor:** `SmileIllustration` and `smileImage()`, the byte loader (IPC on the desktop, fetch on the web, §10.3), the lip tint and shadow, the tint cache; a dev page and `npm run smile:shots` (every face, A2 and a mix of shades) | 3 | shots; **checked in a packaged build**; the timing targets (§10.4) on the office laptop |
| 5 | **The builder:** Map │ Smile, the face row, the hints, the local settings before presenting | 2 | `treatmentPlanScreens.test.tsx`: the label is shown whenever the picture is; no shade control exists in the Smile view |
| 6 | **The options views:** the header switch, the cards' images, the face row in the patient's view, alt texts | 1.5 | `planOptions.test.tsx`: the label under every card in four languages; the order is unchanged |
| 7 | **The PDF and the snapshot:** `smiles` in `PlanPdfInput`, `safeImg`, the size budget; `illustration` in `shownForSnapshot`; re-presenting starts from the latest snapshot | 1.5 | `planOptions.test.tsx`: the PDF holds the label and the face note when it has a picture; `safeImg` refuses an SVG, a PNG and a URL; four images stay under 1.5 MB |
| 8 | **The words:** the patient dictionary in four languages, the app's i18n, the smile wording test (§17), the access copy line (§11.4), Settings → About's sentence | 1.5 | `patientText.test.ts`, the wording test, `patientExport.test.ts` |
| 9 | **The rest:** the 18 remaining images when Kevin has them (a script run), Testing.md steps, What's new | 1 | the manifest test with 36 faces |
| | **Total, v1** | **≈ 18.5 days** | |

**Not counted above:**
- **Kevin's time:** generating and editing 36 images (18 at first), about
  2–3 days; the generator's terms; the reverse image searches.
- **The native speakers:** the ru and lv label.
- **New art instead of renders** (§6.2): +1–2 weeks of an illustrator's
  time, with step 2 shrinking to about 1 day of packing.

**Later:**
- the own-photo phase: about 11 days plus the lawyer (§14.4);
- each extra angle: about 3 days plus 36 images (§15).

**Releases (decided: default):**
- steps 1–4 have no screen and can ship in any release;
- steps 5–8 are one customer-visible release;
- step 9 ships when the images are ready.

---

## 17. Tests that guard the rules

- **The label is present wherever the picture is:**
  - `smileDrawList()` always ends with the stamp in the given language, and
    `smileImage()` has no option to leave it out;
  - a component test renders the builder's Smile view, the doctor's options
    and the patient's options in four languages and finds `smileLabel` next
    to every picture and the face note once;
  - `planPdfHtml` with pictures holds `smileLabel` per card and
    `smileFaceNote` once;
  - **a guard test** (like `lib/exportAudit.test.ts`): no file but
    `smile/smileImage.ts` draws the smile assets onto a canvas.
- **The wording:**
  - the existing `FORBIDDEN_PLAN_WORDS` test already covers every `plan.*`
    key and the patient dictionary, so `plan.smile.*` and `smile*` are
    covered;
  - a second list in `shared/plan/wording.ts`, applied to the smile keys
    only, adds the words an illustration must not use:
    - en: `simulat`, `predict`, `your new smile`, `result`;
    - et: `simul`, `ennust`, `tulemus`;
    - ru: `симуляц`, `прогноз`, `результат`;
    - lv: `simulāc`, `prognoz`, `rezultāt`.
- **No shade of its own:**
  - a test reads `shared/smile/` for any function that returns a shade code;
  - the Smile view has no element that changes an item.
- **Neutral is not a shade:** the neutral colour has no code, and
  `smileTeeth()` never writes to an item.
- **The skin tone stays out of patient data:**
  - no `patients` field, query or column carries a tone (a test greps the
    patient types and the selects);
  - the audit entries of `plan_present` and `export` hold no `face` or
    `tone`;
  - the access copy shows the tone only inside the plan's presentation line.
- **The assets:**
  - `manifest.test.ts` (keys, hashes, boxes, nudges ≤ 10 %, the size
    budget);
  - every face's file exists;
  - only angles from `SMILE_ANGLES` appear.
- **The PDF:** `safeImg` admits only a JPEG data URL; the size budget.
- **Unchanged:** `noSqlInstructions`, `noHardcodedText`, the patient
  dictionary's completeness test, `requireMfa` and `anonFunctions` (no
  table or function in v1).

---

## 18. Open questions for Kevin

| # | Question | The default meanwhile |
|---|---|---|
| Q1 | **Where on the ladder?** After the treatment plan's release 4, by 2.5.0 or after it? | After release 4, as one customer-visible release (§16). |
| Q2 | **The name in the UI:** "Smile illustration" (recommended) or "Smile preview"? | "Smile illustration" (§1.4). |
| Q3 | **Renders from `teeth.glb` or new art?** Decide after step 2's contact sheet. | Renders (§6). |
| Q4 | **The TurboSquid Standard licence:** please confirm that renders shipped inside the app and the web app are covered (§6.4). | Assumed yes; step 2 waits for the confirmation before its output is committed. |
| Q5 | **The face choices in the patient's full-screen view:** shown (the doctor is beside the patient), or the doctor's view only? | Shown (§12.2). |
| Q6 | **Patients under 18:** no picture, the doctor picks an adult face, or a young set later? | The doctor picks (§11.1). |
| Q7 | **The shade list:** today's chips show A2.5 (not a VITA classical shade) and leave out D4 (`ShadeField` takes the first 16 of 17). Keep A2.5, add D4? Add 3D-Master? | **Answered (Kevin, 2026-12-04):** VITA classical's 16 and the bleached 0M1–0M3, first and apart from B; A2.5 and BL1–BL4 not offered (§8.2). |
| Q8 | **The access copy:** the drawing's tone shown inside the plan's presentation line (recommended), or left out? The lawyer to confirm. | Shown, as part of the presentation only (§11.4). |
| Q9 | **The own-photo phase:** the lawyer on the MDR wording ("not a prediction") and on consent (a `smile_photo` consent kind, or the treatment basis). | Not built until both are answered (§14). |
| Q10 | **Drafts on several computers:** is option B enough (the face is remembered on the device until the first presentation), or do drafts need option A's column (a migration, 192+)? | B (§11.3). |
| Q11 | **The generator:** which one and which plan, so its terms can be checked (§5.4)? | – |
| Q12 | **In the PDF by default?** With the Smile switch on, or always when an option has a tooth from 15–25 or 45–35? | When the switch was on (§12.3). |

## Framing: the lower face, no eyes (Kevin, 2026-12-09)

Every smile picture (the builder, Present mode, the second screen, the PDF) is cut to the lower face, from about the middle of the nose to just below the chin, landscape about 4:3. The one place that makes the picture, `smileRender.ts`, does the cut; nothing else draws a smile (`smileCrop.test.ts`).

The frame is relative to each face's mouth box (`shared/smile/crop.ts`, in % of the mouth's width): width 190, top 75 above the mouth's centre, bottom 70 below it. It is one shared setting kept in `faces.json` (`crop`), set on the dev calibration page ("Apply framing to all faces"), where the frame is drawn on the big picture and on every face in the grid. A mouth near the picture's edge gets the frame moved inside the picture, never cut. A picture is `size` wide and its height follows the frame.
