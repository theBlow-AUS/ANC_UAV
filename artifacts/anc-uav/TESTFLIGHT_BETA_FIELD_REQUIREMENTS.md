# ANC UAV — First Internal TestFlight Beta

**Product:** Aviate.Navigate.Communicate (ANC UAV)  
**Document status:** TestFlight beta preparation and field-check guide (owner has tested recent builds on a physical iPhone and iPad; final release archive checks still apply)  
**Prepared:** 18 December 2026 · **Updated:** 23 December 2026  
**Distribution scope:** First internal TestFlight group only  
**Support contact:** [support@ignisse.app](mailto:support@ignisse.app)

> **Safety and approval status:** ANC UAV is an unapproved RPAS/UAV reference prototype. It is not a certified chart, flight-planning system, source of clearance, or substitute for an operator's current approved manual, official aeronautical information, or procedures. Missing or stale data never means an area is clear. Do not use the beta to authorize or conduct an operation.

This document combines the app notes, beta release fields, and device/field acceptance requirements. It is not legal advice, an aviation approval, or evidence that Apple has accepted a build.

## 1. Beta objective

Validate the first native iPhone and iPad build with a small internal tester group. The beta should establish that the app installs, works offline where intended, handles permissions and local files safely, and explains its limitations. TestFlight feedback must not be treated as operational validation.

**Not included:** public App Store release, Android distribution, external tester rollout, aviation certification, or enabling general Airservices/NAIPS/CASA Provider Access.

## 2. App and store record

| Field | Current value / action |
| --- | --- |
| App name | **Aviate.Navigate.Communicate (ANC UAV)** |
| iOS home-screen display name | **ANC UAV** (`CFBundleDisplayName` in `ios.infoPlist`; full name kept inside the app) |
| Export compliance | `ITSAppUsesNonExemptEncryption: false` in `ios.infoPlist` (audited: uses only standard OS HTTPS/TLS and iOS Keychain/Android Keystore via `expo-secure-store`) |
| iOS bundle identifier | `au.replit.ancuav` (provided and set in the current Replit app config; confirm it is available to the Apple developer team before creating the App Store Connect app). Apple does not allow changing it after the app record is created. The approved GitHub update is documentation-only and does not sync app source. |
| Store version | `1.0.0` in `artifacts/anc-uav/app.json`; confirm it is the intended first store version. |
| iOS build number | Expo Launch manages the build number. |
| Platforms | iPhone and iPad; tablet support enabled; orientation is `default`. Android is a later target. |
| Minimum iOS version | Confirm from the final Expo Launch build and required native modules; do not infer it from the browser preview. |
| App icon | `artifacts/anc-uav/assets/images/icon.png`; confirm it uses the approved Waypoint Rotor identity and looks correct at native icon sizes. |
| Publisher / seller | `Angus Bullough` (provided; confirm that it matches the Apple seller account). |
| Privacy policy URL | Proposed repository page: `https://github.com/theBlow-AUS/ANC_UAV/blob/main/Privacy/Privacy-Policy.md`. Confirm public access, stability, and final wording before using it in the store record. |
| Support URL | Proposed repository page: `https://github.com/theBlow-AUS/ANC_UAV/blob/main/Support/ANC-UAV-Support-Guide.md`. Confirm public access and stability before using it in the store record. Support email is `support@ignisse.app`. |
| App category, subtitle, copyright, age rating | Choose and verify against the final listing; do not imply certification or emergency-service capability. |
| Internal testers | Start with an internal TestFlight group. External testing and its review are out of scope for this beta. |

Do not commit Apple credentials, signing materials, personal OpenAIP keys, or tester personal data to the repository. The app has no ANC UAV login or demo account.

### First-build listing copy

**Beta description draft**

> ANC UAV is an offline-first field reference for RPAS/UAV operators. This internal beta tests local profiles, reference tools, offline map downloads, and user-reviewed manual analysis. It is an unapproved prototype and does not provide flight clearance, certified navigation, current NOTAM retrieval, or emergency calling.

**TestFlight “What to Test” draft**

> Please test installation, iPhone/iPad layout and rotation, profile selection, offline manual import and search, map downloads, permission prompts, and data removal. Manual analysis and map downloads require a native iOS build. Do not use the app to authorize or plan a flight. Use only documents you are permitted to store and use for testing. Send a concise issue report to support@ignisse.app; do not send API keys, precise location, incident details, or complete licensed manuals.

**App Review notes draft**

> No account or sign-in is required. The app is an offline-first RPAS/UAV reference prototype. Location is requested only after the user chooses a GPS feature. The optional weather feature requires separate consent and sends a three-decimal-place position directly to Open-Meteo. Map tiles and optional OpenAIP reference data are requested directly from their providers after user action. Manual PDF text/OCR, review, and search run on the device in the native iOS build. No operational clearance or emergency-call feature is provided.

Review these drafts against the actual build, current App Store Connect fields, privacy disclosures, and provider terms before submission.

## 3. Current app notes for testers

### Five main tabs

| Tab | Beta behavior |
| --- | --- |
| **Aviate** | Displays the selected operating source (Recreational, read-only Demo ReOC, or My ReOC profile), user-entered limits and aircraft distances, optional local UAV weather, and a one-tap TRAFFIC shortcut. |
| **Navigate** | Interactive tap-to-measure reference map, optional GPS measurement, downloadable map layers (OpenFreeMap, Geoscience Australia, dated NASA VIIRS), optional OpenAIP overlay, and navigation references. |
| **Comms** | Separates radio scripts, standing agency frequencies, incident/statewide FCTAF references, airport-associated frequencies, and spatial references. Incident assignments are entered by the operator, not inferred from GPS. |
| **Tools** | Includes local NOTAM and MET reading aids, distance conversion, coordinate distance/bearing, aerodrome comparison, and wind/temperature comparison. |
| **Settings** | Holds how you fly, profiles and ReOC records, guided manual import (including manuals over 200 pages read in parts), agency frequencies, contacts (`000` blocked), display, data/storage, privacy & about, and replaying the 5-card welcome intro. |

### Important feature limits

- **Operating profiles:** Operators create separate profiles for their ReOC/manual and versions. Only a version explicitly selected by the user is shown as active. Names, notes, operation labels, figures, and starter aircraft distances are not verified or approved. The beta does not validate ReOCs or determine whether VLOS/EVLOS/BVLOS is authorized.
- **Manual import and analysis:** Supports PDF, Word (`.docx`), Markdown, and plain text; legacy binary `.doc` files are rejected with a clear message. Guided import supports manuals over 200 pages read in user-chosen page parts (up to 200 pages per part). Import is limited to 30 MB; text imports have a 180,000-character limit; `.docx` archives enforce entry-count and 25 MB unzipped safety caps and ignore macros and external links. iOS PDF extraction and scanned-page OCR use PDFKit and Apple Vision on device (`ANCUAVManualExtractorModule.swift`). Word (`.docx`), Markdown, and plain-text analysis work offline on both native devices and browser preview; Expo Go and browser preview cannot validate the native PDF/OCR path.
- **First-use intro:** A 5-card welcome overlay runs once on new installs and once for existing users without changing existing source, profile, or saved data, and can be replayed from Settings or Privacy and about.
- **Manual review, draft pre-fill, and ReOC records:** Candidate suggestions require human review and retain source page/section or Word-heading references. Accepting suggestions creates an unverified local pack without activating it. Manual-to-profile draft review leaves missing limits blank (never pre-filling starter defaults), has no bulk accept, routes through the profile form, and never auto-activates. Optional ReOC records (identity, key people, CASA approval instruments, contacts with `000` blocked) are stored separately (`anc-uav.reoc-records.v1`), excluded from ordinary profile backups, and exported via a separate warned JSON export.
- **Local manual storage:** Source files, extracted text, OCR, indexes, review decisions, and profile data use ordinary app storage and may be included in operating-system backups. Do not describe this data as encrypted or backup-excluded. Profile backup JSON is not encrypted.
- **NOTAM tool:** A limited deterministic reader for pasted text. It does not fetch, compare, or verify current notices. Unsupported groups remain visible or are flagged.
- **MET tool:** A limited on-device reader for supplied briefing/TAF text. It does not check the latest issue. TAF surface winds are not a 120 m wind profile at the user's location.
- **Weather:** Open-Meteo forecast output is model data, not a site observation or approved aviation forecast. The user separately consents and presses the GPS-weather action. The rounded location is sent directly to Open-Meteo. The free endpoint is for non-commercial use only. Fields may include 10 m, 80 m, and 120 m winds; gust data is only supplied at 10 m. No go/no-go decision is made.
- **Offline maps:** MapLibre tile downloads require the native app build. OpenStreetMap-style tiles use OpenFreeMap/OpenMapTiles; topographic tiles use Geoscience Australia at 1:250,000; satellite browse imagery is dated NASA VIIRS, not high-resolution aerial imagery. Areas are rectangular bounds and can include adjacent areas. Tile-host requests disclose the requested map area and normal connection information such as IP address.
- **OpenAIP:** Public Australian exports and optional personal-key detail requests are separate, explicit features. Data is partial, uncertified, and not primary navigation or flight-planning information. An API key does not guarantee extra data or quota. Keep the optional key out of screenshots, reports, logs, and shared packs.
- **General Provider Access:** Airservices/NAIPS provider access and credential management are disabled. CASA/myID and AVCRM are not connected. Do not interpret these as available beta features.
- **Contacts and emergencies:** Saved contacts are user-entered operational contacts only. The app has no 000 call button or emergency-call service. Emergency calls, if needed, use the device's native emergency-calling feature.
- **Network and telemetry:** There is no ANC UAV product backend, account sync, analytics SDK, advertising SDK, or automatic telemetry in the reviewed source. Some explicit features connect directly from the device to Open-Meteo, map tile hosts, GitHub community-data downloads, or OpenAIP. Recheck the final binary's SDK and network inventory.

## 4. Privacy and data handling notes

Before inviting testers, compare the final binary against `Privacy/Privacy-Policy.md`, `artifacts/anc-uav/app/privacy.tsx`, and the actual Apple privacy questionnaire.

- Location permission is foreground-only and requested after the user chooses a GPS action. No background tracking is intended.
- For weather, the device rounds the chosen GPS position to 0.001 degrees and sends it directly to Open-Meteo after separate non-commercial-use/location-sharing consent and an explicit request. Open-Meteo also receives standard network information such as IP address. The latest successful forecast, rounded point, and consent are stored locally.
- Map views and downloads request tiles directly from the selected host. Map requests can reveal the approximate area to that host.
- Manual text, OCR results, user review, local search, profile details, and tool text are not sent to an ANC UAV server or cloud AI service. Manual/tool text should not be included in external issue reports.
- Ordinary local files and preferences may be included in operating-system backups. Deleting an in-app source file removes its local index, but separately saved reviewed packs must be deleted separately.
- The optional OpenAIP key uses device-protected storage in a supported native build. It is not the same as the disabled general Provider Access vault.
- The configured Face ID permission text now describes protection for the optional OpenAIP key, not generic “account entries.” Verify the native prompt in the archive.
- Support email is `support@ignisse.app`. Do not include precise location, API keys, passwords, complete licensed manuals, raw operational contact lists, or sensitive incident details in feedback.
- **Publisher & App Store Privacy check before public release (moved from public privacy policy):** Confirm that `Angus Bullough` matches the Apple seller account, confirm the final SDK/network inventory of the release archive, confirm Apple's App Privacy questionnaire declares the three-decimal weather coordinate sent directly to Open-Meteo after consent (do not describe it as merely coarse or claim no location leaves the device), and confirm the public Privacy Policy and Support Guide URLs return the current `main` copy.
- **Remaining physical-device checks:** While the owner has tested recent builds on a real iPhone and iPad, confirm on the final TestFlight archive: native PDFKit/Apple Vision OCR on a scanned PDF, iOS edge-swipe back gesture on multi-step screens, hardware/software keyboard avoidance (including dismissing number pads), VoiceOver focus order, Reduce Motion, and the `ANC UAV` home-screen display name (`CFBundleDisplayName`).

## 5. Field-test requirements

### Tester and device preparation

- Use a physical, supported iPhone or iPad with a recorded iOS version. Record model, free storage, app version/build, date, network state, and test case ID for every result.
- Install the TestFlight build, not only the browser preview or Expo Go, for MapLibre downloads, SecureStore/Face ID, and PDF/OCR validation.
- Test the required orientations and both phone and tablet layouts when those devices are available. Do not infer iPad behavior from a phone.
- Use test materials that the tester is permitted to store on the device. Prefer sanitized or synthetic manuals for routine reports. Confirm a document's storage and test-use rights before importing it.
- Use a non-commercial test context for the current free Open-Meteo endpoint. Do not use its output for commercial operations or real go/no-go decisions.
- First test GPS, offline mode, and storage behavior in a controlled, non-operational setting. Do not create a flight solely to test the app.

### Operational safety boundary

ANC UAV is not an approved operational decision system. Perform beta checks on the ground where possible. If an operator separately authorizes any field evaluation involving an aircraft, the operator remains responsible for current requirements, the approved operations manual, site assessment, airspace checks, communications, aircraft limits, and independent safety controls. Do not use the beta as the source of clearance, applicable frequencies, current NOTAMs, weather suitability, or emergency response.

Do not transmit on a frequency, enter controlled/restricted airspace, or launch an aircraft based solely on an app result. A blank map, missing record, no nearby airport, or no decoded NOTAM/MET text never means safe, clear, or current.

### Acceptance checklist

Record each test as **Pass**, **Fail**, **Blocked**, or **Not tested**. Attach only redacted evidence.

#### Install, identity, and layout

- [ ] Install the invited build from TestFlight and confirm the display name and icon.
- [ ] Confirm first launch works without creating an account or signing in.
- [ ] Record the build number and iOS version; verify the privacy/support links open the intended public pages.
- [ ] Check iPhone and iPad layouts in portrait and landscape. Verify headings, values, dialogs, and controls are readable and tappable within safe areas.
- [ ] Check larger text settings and VoiceOver-accessible labels for main navigation, buttons, permission prompts, and candidate review controls.
- [ ] Force-close and relaunch. Confirm no unexpected launch-time location, weather, OpenAIP, or map-download request occurs.

#### Offline start and local data

- [ ] With network disabled before launch, confirm the app opens and displays local profiles, previously stored manuals, local tools, and already downloaded maps.
- [ ] Distinguish saved/stale information from current information. Confirm unavailable data is not presented as clear or verified.
- [ ] Change network state during a download/import and verify interruption is reported without replacing the last valid data with a partial result.
- [ ] Simulate low storage if practical. Confirm the app reports the failure and does not claim data was saved when the write failed.
- [ ] Confirm local content and profile values remain after force-close and relaunch; separately record what changes after reinstall/backup restore.

#### Profiles and user-configured values

- [ ] Create profiles for two distinct operator/ReOC labels and save multiple manual/version records.
- [ ] Confirm a new or duplicated profile does not become active automatically.
- [ ] Select a specific version and confirm Aviate shows exactly that version's limits and aircraft distances.
- [ ] Edit one version and confirm another ReOC/version remains unchanged.
- [ ] Delete the active version and confirm the app clears selection instead of silently activating another.
- [ ] Export/import a profile backup and confirm the plain-text JSON warning and explicit replacement/selection behavior.
- [ ] Verify no default, manual note, operation label, or entered distance is presented as independently verified.

#### Manual import, analysis, search, ReOC records, and deletion

- [ ] Import a rights-cleared text-based PDF, Word (`.docx`), Markdown file, and plain-text file. Confirm legacy `.doc` is rejected clearly with a message asking to save as `.docx` or PDF.
- [ ] Test a PDF with selectable text, a picture-heavy/scanned PDF (with text header), and a `.docx` with headings, lists, and tables on a physical iPhone and iPad. Confirm extracted/OCR text, PDF page references, and Word-heading references remain local.
- [ ] Test page/character/file-size limits, `.docx` archive safety caps, empty pages, unreadable scans, malformed files, and a user-cancelled import.
- [ ] Enter operator/ReOC, manual title/version, issuer, jurisdiction, effective-date note, and storage-rights confirmation. Confirm missing required metadata blocks analysis.
- [ ] Inspect rule, procedure, checklist, communications, and figure suggestions. Compare each suggestion to the exact source passage and page/section or Word heading.
- [ ] Confirm OCR uncertainty and possible conflicting figures are visible; verify no candidate is silently trusted.
- [ ] Save review decisions, open **Create profile draft from this manual**, and confirm missing limits stay blank (no starter defaults), no bulk-accept exists, and saving creates an inactive profile version.
- [ ] Extract a ReOC record and a separate CASA approval instrument for the same operator; review contacts one by one (confirm `000` is excluded), confirm multi-document merge, verify 60-day/expired warnings on **ReOC details**, and confirm ordinary profile export excludes names/phones/ARNs while the separate ReOC export displays its privacy warning.
- [ ] Search for distinctive terms and confirm results identify the source manual and page/section or Word heading. Read the original source before relying on a match.
- [ ] Remove the source file and confirm its extracted search index is removed while separately saved reviewed packs remain. Remove a reviewed pack separately.
- [ ] Confirm the active pack cannot be silently removed or replaced.

#### iPhone & iPad aeroplane-mode physical-device checklist (from fresh launch)

- [ ] **Fresh launch in aeroplane mode (iPhone + iPad, portrait & landscape):** Enable aeroplane mode before launching the installed TestFlight build. Confirm the app launches cleanly with no network hang, displays the active operating profile on Aviate, opens **ReOC details** offline, and lists active operator contacts first in Settings.
- [ ] **Offline `.docx` + PDF manual flow in aeroplane mode:** While still in aeroplane mode, import a local `.docx` manual and a local PDF manual from the iOS Files app, run on-device extraction/OCR, review candidates, save a profile draft, and save a ReOC record. Confirm zero network requests or errors.
- [ ] **Force-close and relaunch in aeroplane mode:** Force-close the app and relaunch in aeroplane mode. Confirm the saved profile version, ReOC record, CASA instrument confirmation, and local manual search index all persist intact.
- [ ] **iPad split/wide layout & Dynamic Type:** Verify ReOC details, manual review, profile draft review, and Aviate aircraft caps (4 on iPhone, 6 on iPad) remain readable and tappable at large Dynamic Type sizes in both portrait and landscape.

#### GPS and weather

- [ ] Start with location permission denied. Confirm manual/map-based alternatives remain available where provided and the app does not continuously prompt.
- [ ] Grant while-in-use location and request one-time GPS measurement. Confirm the app does not request background access.
- [ ] Decline the weather non-commercial/location-sharing notice. Confirm no weather location request occurs.
- [ ] Accept the notice and explicitly request weather. Confirm the displayed request area is rounded and that the provider is Open-Meteo, not an ANC UAV relay.
- [ ] Confirm the saved snapshot shows retrieval/forecast times and age, and that unavailable fields are not replaced with zero.
- [ ] Confirm altitude wind fields and gust limitations are stated accurately. No output should act as a go/no-go decision.
- [ ] Disable network and confirm a cached forecast is visibly dated; clear saved weather and confirm the snapshot and consent are cleared.
- [ ] Do not use the free endpoint for commercial operations.

#### Maps, offline tiles, and OpenAIP

- [ ] On the native iOS build, download a small permitted test area for each offered layer. Confirm attribution and source labels are visible.
- [ ] Test current viewport, a state/territory preset, and manual bounds. Confirm presets are rectangular and may include adjacent geography.
- [ ] Confirm the tile estimate, safety caps, progress, pause/resume, interruption handling, and partial-download state.
- [ ] Force-close and relaunch in airplane mode. Confirm a fully downloaded map renders; an incomplete download is not presented as complete.
- [ ] Delete one saved map and confirm only that map is removed.
- [ ] Confirm satellite imagery is labelled as dated browse imagery and topographic scale is not overstated.
- [ ] Confirm OpenAIP public downloads require an explicit action and no key; the optional personal key is used only for an explicitly requested detail fetch.
- [ ] Confirm OpenAIP information is labelled partial/uncertified, 2D, and not applicable by altitude/time/NOTAM.
- [ ] If testing a personal key, use the tester's own key on-device. Verify authentication/cancellation, masking, no logs/screenshots, and separate key/data removal. Never send a key to support.
- [ ] Confirm no map or OpenAIP request includes a raw GPS fix, route, profile, incident note, or search term.

#### Tools, Comms, and contacts

- [ ] Paste representative authorized NOTAM examples. Confirm the original text stays visible, supported fields are conservatively explained, unsupported groups remain visible or flagged, and no live retrieval is implied.
- [ ] Paste a supplied MET briefing and a TAF with supported and unsupported groups. Confirm UTC/local issue statements and probabilities are not incorrectly merged, original text is retained, and the latest issue is not implied.
- [ ] Confirm NOTAM/MET text remains on-device and temporary; clear it and verify the visible input/result is removed.
- [ ] Test unit conversion, coordinate distance/bearing, aerodrome comparison, and wind/temperature comparison using known synthetic inputs and invalid values.
- [ ] Confirm Comms separates incident assignments, statewide references, airport-associated sources, and spatial data.
- [ ] Confirm the app has no 000 action and operational contacts cannot be used to call 000 through the app.
- [ ] In Multi-Crew mode, verify the COM-priority prompt clearly says to communicate internally and does not imply a radio or emergency service.

#### Privacy, permissions, and user controls

- [ ] Verify permission prompts match actual behavior: foreground location only and Face ID only for the optional OpenAIP key.
- [ ] Check final App Privacy disclosures against the final archive, third-party SDKs, direct provider requests, and this policy.
- [ ] Confirm no ANC UAV account, cloud sync, analytics, or telemetry has been added to the beta build.
- [ ] Confirm provider requests happen only after the corresponding user action and the named provider receives the expected data.
- [ ] Confirm privacy policy and support pages are public, stable, and consistent with the actual build.
- [ ] Confirm deletion controls explain which local source/index/key/cache/map data is and is not removed.
- [ ] Review the complete SDK and native-module inventory before submitting the build.

## 6. Issue reporting template

Use this template in TestFlight feedback or email:

```text
App version / build:
Device model:
iOS version:
Orientation / text-size setting:
Test case ID:
Network state (online / offline / changed during test):
Steps to reproduce:
Expected:
Actual:
Frequency (always / sometimes / once):
Impact (crash / blocked / incorrect display / other):
Redacted screenshot or short recording (if useful):
```

Do **not** attach API keys, passwords, precise location, full profiles/backups, contact lists, incident notes, raw operational briefings, or complete licensed manuals. Replace real identifiers and locations with synthetic examples. Send only the minimum evidence needed to reproduce a UI or storage issue.

## 7. Go / no-go gates

Do not invite TestFlight testers until every required gate is complete or explicitly approved as a documented beta limitation. An internal-only candidate upload solely to complete native acceptance requires separate publisher approval and must not be treated as a validated release.

- [x] Publisher supplied the stable iOS bundle identifier and first version; `au.replit.ancuav` is set in the current Replit app config.
- [ ] Apple developer team confirms the bundle identifier is available, and the publisher name matches the seller account.
- [ ] Public privacy and support URLs open without authentication, are stable, and match the final app disclosures.
- [ ] Face ID and location purpose strings accurately describe current behavior.
- [ ] App icon, display name, orientations, and tablet support are checked in the native archive.
- [x] Publisher confirmed rights for the exact internal-beta content and assets on 18 December 2026; retain supporting evidence with release records and do not bundle unapproved manuals.
- [ ] App Privacy answers and age rating match the final binary and SDK inventory.
- [ ] Native iPhone/iPad checks cover manual PDF/OCR, MapLibre/offline tiles, SecureStore, permission denial, rotation, deletion, storage pressure, offline launch, and backup/reinstall behavior.
- [ ] No unresolved critical crash, silent data loss, misleading “clear/current/verified” state, or unsafe operational implication remains.
- [ ] Internal tester list and feedback handling are ready; external testing remains out of scope.
- [ ] The publisher reviews the current App Store Connect, TestFlight, and Replit Expo Launch screens before authorizing an upload.

**Remaining blockers:** Confirm that `au.replit.ancuav` is available to the Apple developer team and that Angus Bullough matches the seller account; publish and verify stable, publicly accessible privacy and support pages; complete physical-device acceptance for OCR, MapLibre, SecureStore, permissions, and offline behavior; finish the final binary's privacy and age-rating review; and prepare the internal tester list. The publisher confirmation records the rights decision but is not an independent legal audit. No Expo Launch session or TestFlight build is recorded.

## 8. Replit build and internal TestFlight sequence

The current Replit documentation describes this iOS flow:

1. The publisher confirms the iOS app identity and Apple Developer Program membership.
2. In Replit's **Publishing** tab, select **Start publishing to the App Store**. Sign in to Apple through that flow; do not put Apple credentials in project files or chat.
3. Confirm or create the App Store Connect app and stable bundle identifier. Review signing choices before authorizing.
4. Start **Launch to App Store** only after the release gates above are satisfied. Replit documents that build/upload can take up to 45 minutes.
5. Follow the App Store Connect processing/review status for the uploaded build. Add it to an internal TestFlight group when allowed and verify a tester can install and launch it. External group review is separate.
6. Record the build/version, internal group, test window, and issues. External testing requires separate scope and Apple's review.

Replit's current mobile-publishing documentation lists a published web app/backend as a prerequisite. ANC UAV's app runtime does not use the workspace API server, so confirm the Publishing screen's current prerequisite and project setup before starting Expo Launch. This beta plan does not start or authorize an upload.

## 9. Source notes

Use these documents as detailed references; reconcile them against the final native archive before release:

- [Privacy policy draft](../../Privacy/Privacy-Policy.md)
- [Support and user guide](../../Support/ANC-UAV-Support-Guide.md)
- [App Store privacy and compliance notes](APP_STORE_PRIVACY_AND_COMPLIANCE.md)
- [Weather and MET boundaries](WEATHER_AND_MET.md)
- [Offline map terms and limits](OFFLINE_MAPS.md)
- [OpenAIP download, licence, and key notes](content-packs/OPENAIP_DOWNLOADS.md)
- [Provider permission review](PROVIDER_PERMISSION_REVIEW.md)
- [Operating profiles](OPERATING_PROFILES.md)
- [Replit iOS upload guide](https://docs.replit.com/build/mobile-upload-ios)
- [Replit TestFlight guide](https://docs.replit.com/build/mobile-testflight)
- [Replit Apple account guide](https://docs.replit.com/build/mobile-apple-account)
- [Apple App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [Apple App Privacy Details](https://developer.apple.com/app-store/app-privacy-details/)
