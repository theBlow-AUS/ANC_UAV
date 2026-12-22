# ANC UAV ReOC Manual Update
## Implementation Report — Phases 1–5

**Prepared:** 22 December 2026  
**Product:** Aviate.Navigate.Communicate (ANC UAV)  
**Purpose:** Handoff summary for Claude  
**Scope:** Manual extraction and review, profile draft creation, offline ReOC records and CASA instruments, DOCX support, privacy/documentation updates

---

## Executive summary

Phases 1–5 add an offline workflow for importing operator manuals, extracting searchable text and review candidates, reviewing profile figures before creating a draft, storing ReOC details separately from operating profiles, and reading `.docx` manuals using the existing `fflate` dependency.

The workflow is deliberately conservative:

- Extracted content is a suggestion, not verified operational guidance.
- Manual-derived profile figures are reviewed individually. Missing values stay blank rather than receiving starter defaults.
- Saving a profile draft does not activate it.
- ReOC identity and contact records use separate local storage and a separate warned export; ordinary profile backups exclude ReOC personal details.
- No cloud OCR, hosted model, Replit backend, or remote document conversion is used.

**Important outstanding issue:** the final completion review found that the Library’s “Read text” route and `imported-document.tsx` still treat `.docx` as UTF-8 text. Import and local analysis are implemented, but opening an imported `.docx` through that separate Library viewing route is not handled correctly yet. Browser-preview `.txt` viewing has a related `blob:` URI issue. See [Known limitations](#known-limitations).

## Phase-by-phase changes

### Phase 1 — Manual extraction and OCR reliability

- Improved manual text and OCR extraction for common operator-manual layouts, including numbered rule paragraphs, continued sections, tables, common limit wording, and aircraft-distance rows.
- Combined embedded PDF text with OCR text on picture-heavy pages where available, and surfaced warnings when image-heavy pages could not be read.
- Added conservative figure comparison and review signals. Equivalent 400 ft / 120–122 m height values are treated consistently; possible conflicts remain visible rather than being silently resolved.
- Preserved original extracted text and source-page references for review and local search.
- Kept extraction, analysis, search, and export offline. Native PDF text/OCR uses PDFKit and Apple Vision through the iOS module.

### Phase 2 — Manual-to-profile candidates

- Added the pure offline candidate extraction module `lib/manual-profile-candidates.ts`.
- Extracted possible operating-profile figures and supporting source details from `ManualAnalysisIndex.pages`.
- Preserved exact evidence, page references, uncertainty, and conflict indications so suggestions can be checked against the source.
- Added synthetic tests through `scripts/test-manual-profile.cjs`.

### Phase 3 — Manual-to-profile draft review

- Added `ManualProfileDraftReview.tsx` and wired it into `app/manual-analysis.tsx`.
- Profile-draft creation is gated on saved review decisions; there is no “accept all” path.
- Missing figures remain blank; starter profile defaults are not used to fill missing manual values.
- Conflicting figures are presented for review rather than selecting one automatically.
- Reviewed choices are stored compatibly as optional index data. Existing saved manual indexes without those choices remain valid.
- Draft creation routes through the existing profile form. Saving a draft does not change `activeVersionId` or activate the new version.

### Phase 4 — Offline ReOC records and CASA instrument reader

- Added a strict, versioned ReOC records schema in `lib/reoc-records.ts`, stored under a separate ReOC key. No fields were added to the strict operating-profile document.
- Added `lib/reoc-store.ts` with queued, validated local writes, read-failure protection, record updates/removal, linking, and an external-store hook.
- Added `lib/reoc-extractor.ts` to extract organisation identity, distinguish operating agency from ReOC holder, detect key people (including wrapped role labels), find contacts, and capture document disagreements and precedence wording.
- Added a dedicated CASA instrument reader for instrument number, revision, holder, ARN, dates, approved aircraft, and Schedule 1 conditions.
- Separated operation types (VLOS, EVLOS classes 1/2, BVLOS, night) from operating conditions such as OCTA, controlled airspace, aerodrome proximity, height, people separation, rain, and emergency services.
- Added expiry states for expired instruments and those within 60 days of expiry. An extracted instrument starts unconfirmed; “Approval on file” requires user confirmation and a non-expired date.
- Blocked emergency number `000` during extraction, schema validation, and contact display/dialing.
- Added `app/reoc-details.tsx`, linked from the active profile and profile management. Active-operator contacts appear first in Settings.
- Added a separate warned ReOC JSON export so names, phone numbers, email addresses, and ARNs do not enter ordinary profile backups.
- Added one-by-one contact selection in the manual-analysis ReOC review UI.
- Merged additional documents for the same normalized operator/ReOC label into a single record, preserving document history and flagging older role entries when newer documents name different people.
- Hardened CASA instrument classification so a `CASA.ReOC.*` certificate reference plus unrelated “BVLOS”/“EVLOS” wording cannot fabricate an operation approval.

### Phase 5 — Offline DOCX support and final documentation

- Added `lib/docx-extractor.ts` using the existing `fflate` package; no new package dependency was added.
- Added local `.docx` extraction that preserves Word headings, list items, and table rows; ignores macro payloads, media, embedded binaries, and external relationship files; and decodes XML entities.
- Added archive and text bounds: 30 MB compressed input, 500 ZIP entries, 25 MB declared unzipped document XML, and 900,000 extracted characters.
- Explicitly rejects legacy binary `.doc` files with instructions to save them as `.docx` or PDF.
- Added the `word-xml` page extraction method and `docx` index extraction method while retaining support for older PDF/text indexes.
- Added source references in the form `Word document · <heading>` instead of incorrectly labeling DOCX material as a text file.
- Added browser-preview local-file handling for `.docx` using local `blob:`/`data:` URIs and in-memory browser index storage. No remote URL is fetched by this path.
- Updated the support guide, operating-profiles guide, TestFlight checklist, in-app manual-analysis copy, in-app privacy screen, privacy policy, and project memory to describe DOCX and ReOC personal-data handling.
- Added a physical-device checklist for iPhone and iPad, including fresh launch in aeroplane mode.

## Data and safety boundaries

### Operating profiles and ReOC records are separate

- Operating profiles retain their existing strict schema and ordinary backup format.
- ReOC records are stored in a separate local document. Existing profiles work whether or not a linked ReOC record exists.
- Ordinary profile backups exclude ReOC key-person and contact details, including names, phone numbers, email addresses, and ARNs.
- The separate ReOC export is unencrypted JSON and displays a warning that it contains personal information.
- Local files and ordinary preferences may be included in operating-system backups; they are not the protected credential vault.

### Extraction does not confer approval

- Source metadata and storage-rights declarations are user supplied and unverified.
- OCR and text-pattern matching can be incomplete or incorrect.
- An operation listed in a manual is not automatically an approval.
- CASA approval extraction starts unconfirmed. The user must confirm the instrument is on file; expiry is checked separately.
- No extracted status represents flight clearance or confirms legal applicability.

### DOCX processing boundaries

- Only `.docx` is supported; legacy `.doc` is not parsed.
- DOCX files are opened as ZIP/XML locally. Macros are not executed, external relationships are ignored, and no remote conversion service is called.
- The parser reads the main Word document XML only; it is not a complete Microsoft Word renderer.

## Verification performed

### Phase-specific checks recorded during implementation

- **Phase 1:** `test:manual-analysis` reported 16 passing tests (one private-fixture test skipped); all 12 ANC UAV suites at that stage reported 160 passing tests; workspace typecheck passed.
- **Phase 2:** `test:manual-profile` reported 10 passing tests (one private-fixture test skipped); typecheck passed.
- **Phase 3:** `test:manual-profile` 14/14, `test:manual-analysis` 16/16 (one private fixture skipped in that suite’s report), `test:profiles` 17/17; typecheck passed.
- **Phase 4:** final focused run reported 61 passing tests across manual-profile, manual-analysis, profiles, and tools; two private-fixture tests were skipped; typecheck passed.
- **Phase 5:** all 14 ANC UAV suites passed: **202 tests passed, 0 failed; two private-fixture tests skipped**. Workspace `pnpm run typecheck` passed.
- DOCX synthetic tests cover headings, lists, tables, XML entity decoding, macro/external relationship exclusion, Word heading references, archive-entry limits, missing document XML, legacy `.doc` rejection, and the self-closing `<w:p/>` / `<w:t/>` tags common in Word-generated XML.
- A screenshot of the running Expo preview showed the app shell and tabs with no browser-console errors. This was a static landing-page check, not an interactive DOCX import test.

### Physical-device verification status

- **Not tested on a physical iPhone or iPad:** the Swift native PDFKit/Vision module, TestFlight packaging, the full DOCX import/review flow on device, OS share/picker behavior, or the fresh-launch aeroplane-mode checklist.
- The DOCX extraction and review logic was tested with synthetic archive fixtures and typechecked; it was not validated against a broad collection of real operator manuals on physical devices.
- Browser preview screenshot verification did not exercise file-picker interaction or import a real DOCX.
- The TestFlight checklist describes the required physical-device checks; it should be treated as a future test plan, not evidence those checks were completed.

## Known limitations

1. **Imported DOCX viewing route is still incorrect.** `app/(tabs)/library.tsx` labels any non-PDF document “Read text” and routes to `app/imported-document.tsx`. That screen reads non-PDF documents with `FileSystem.readAsStringAsync`, which is incorrect for binary DOCX ZIP content. DOCX local analysis is separate and is wired into the manual-analysis workflow, but the Library viewing route needs an explicit DOCX state or a DOCX-aware text preview.
2. **Browser preview for plain-text viewing has a related issue.** Imported web files use `blob:` URIs, but `imported-document.tsx` uses the native file-system reader for text files too. The DOCX importer/analysis path accepts local browser `blob:`/`data:` URIs; the separate text-view screen has not been updated to do so.
3. **Native PDF/OCR remains device-unverified.** The Swift module must be exercised on a real iPhone and iPad.
4. **DOCX extraction is structural, not visual.** It preserves text, headings, list markers, and table rows, but not page layout, images, drawings, comments, tracked changes, or every Word formatting feature.
5. **Browser preview verification was static.** No end-to-end browser file-picker interaction was performed.

## Recommended next action for Claude

Fix the imported-document viewing path:

- In `artifacts/anc-uav/app/(tabs)/library.tsx`, identify DOCX documents using `isDocxFile(fileName, mimeType)` and show a Word-appropriate action instead of “Read text.”
- In `artifacts/anc-uav/app/imported-document.tsx`, handle DOCX explicitly by either showing a Word-document panel that directs users to **Analyze this manual locally**, or extracting readable text with `extractDocxFromBytes`.
- Handle browser `blob:`/`data:` text-file URIs without calling the native `FileSystem.readAsStringAsync`.
- Add focused tests for the Library action and imported-document behavior, then rerun `pnpm --filter @workspace/anc-uav run test:manual-analysis` and `pnpm --filter @workspace/anc-uav run typecheck`.
- Keep the native iPhone/iPad aeroplane-mode checklist separate from automated verification, and report it as unrun until physically completed.

## Key implementation files

- `artifacts/anc-uav/lib/manual-analysis-storage.ts`
- `artifacts/anc-uav/lib/manual-analysis-model.ts`
- `artifacts/anc-uav/lib/manual-profile-candidates.ts`
- `artifacts/anc-uav/lib/docx-extractor.ts`
- `artifacts/anc-uav/lib/reoc-records.ts`
- `artifacts/anc-uav/lib/reoc-store.ts`
- `artifacts/anc-uav/lib/reoc-extractor.ts`
- `artifacts/anc-uav/components/ManualProfileDraftReview.tsx`
- `artifacts/anc-uav/components/ManualReocReview.tsx`
- `artifacts/anc-uav/app/manual-analysis.tsx`
- `artifacts/anc-uav/app/reoc-details.tsx`
- `artifacts/anc-uav/app/(tabs)/library.tsx`
- `artifacts/anc-uav/app/imported-document.tsx`
- `artifacts/anc-uav/app/privacy.tsx`
- `artifacts/anc-uav/scripts/test-manual-analysis.cjs`
- `artifacts/anc-uav/scripts/test-manual-profile.cjs`
- `Support/ANC-UAV-Support-Guide.md`
- `Privacy/Privacy-Policy.md`
- `artifacts/anc-uav/OPERATING_PROFILES.md`
- `artifacts/anc-uav/TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md`
