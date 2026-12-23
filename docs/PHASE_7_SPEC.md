# PHASE 7: last small fixes, then finish (final phase)

Aviate.Navigate.Communicate (ANC UAV), Expo app in `artifacts/anc-uav`. Save this specification as `docs/PHASE_7_SPEC.md`. Do ONLY this phase, commit, push to `main` on GitHub and STOP. This is polish before a TestFlight beta: no new features, no redesign, and keep changes small. Phase 6 (`22681f5`) passed independent testing.

## A. Fix first

**A1. Public privacy page still reads as a draft.** `Privacy/Privacy-Policy.md` is the URL given to Apple.
- Remove the "Publication status: This draft is based on..." block at the top, the closing "Publisher check before public release" block, and every other note addressed to the publisher or developer, including section 10 (App-store disclosure) and phrases such as "the app source reviewed for this draft", "in this iteration" and "still need to be checked". Move anything still useful to `TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md`.
- Keep all real disclosures: services contacted, weather location rounded to three decimal places, what is stored, backups, unencrypted exports, deletion, contact details and the OAIC. Do not add claims that are not true of the code.
- "Designed for professional RPAS/UAV reference" in the children section should now also cover recreational flyers.
- Make `app/privacy.tsx` agree with it.

**A2. Intro order.** Choosing "Under a ReOC" on card 1 jumps to card 4, so those users miss "Your limits up front" (with TRAFFIC) and "Find it fast". Next goes 1, 2, 3, 4, 5 for everyone, and Back goes one card at a time. For "Under a ReOC", **Import a manual** is the main button on card 4. Still activate nothing.

**A3. Intro on a phone held sideways (844 x 390 and 667 x 375).** On card 5, "Look at the demo" and "Start using the app" are hidden below the fold with only Back showing. Use the width: compact header, buttons side by side in the fixed area, so all three choices and Back are visible without scrolling at Normal text size. At larger text the body scrolls, with a clear sign that there is more.

**A4. Support guide.** `Support/ANC-UAV-Support-Guide.md` still describes a separate Map tab ("Open Map", "Map -> Offline maps & layers", "Map -> OpenAIP reference"), "Settings -> Profiles -> Manage", "Use GPS for weather", and sections that expand or collapse. Go through the current app screen by screen and correct every path and button name. Add short steps for: importing a manual, setting up your own ReOC profile, adding agency frequencies, the demo ReOC, and replaying the intro. Include only steps you have confirmed in the current code.

**A5. False procedure suggestions.** All three of these patterns are still marked `likely`:
- guidance for applicants ("The applicant should detail the procedures that will be followed if...");
- a wrapped line of a form or checklist read as a heading, followed by "Yes/No" answers or unrelated items;
- a fragment of a diagram or sentence read as a heading ("... equipped aircraft in the vicinity via the normal"), followed by short labels.
A `likely` match needs a true heading (numbered, all capitals, or a standalone title that does not continue the previous line or run into the next) and a body that instructs the crew. Otherwise put it under "Possible matches", or drop it if it is clearly not a procedure. Real procedures must not be lost: keep every Phase 5B and 6 test passing, including unnumbered headings and multi-page procedures. Use invented fixtures.

## B. Finish

**B1. Text sizes.** The Normal / Large / XL setting must work everywhere. About 190 places use a fixed `fontSize` number instead of `ui.fs(...)`, mainly in `ManualReocReview`, `ManualProfileDraftReview`, `ManualCandidateReviewCard`, `ReferenceMap`, `OfflineTileManager.native`, `OfflineMap.native`, `NavigationPacks`, `UavWeather`, `NotamExplainer`, `MetBriefingExplainer`, `NearbyPlaces`, `library`, `references`, `manual-search` and `manual-analysis`. Convert them, with matching line heights. Nothing a pilot relies on is smaller than 14 at Normal; map attribution may be 12. Respect the iOS text-size setting without clipping. At XL on a 375 px phone: no clipped or overlapping text, no sideways scrolling, and every button label readable. Long labels wrap or shorten.

**B2. Contrast in Day and Night.** Check all text and control edges: at least 4.5:1 for normal text, 3:1 for large text and control borders. Never use signal yellow (#FFB400) as text or a thin line on a light background. Check the Night border colour (#3A3C44) where it is the only edge of a control. Change individual uses, not the brand colours. Red and green always come with a word or icon.

**B3. iPad.** Check 820 x 1180, 1180 x 820 and split view about 507 px wide. Keep the side rail. Use two columns where it clearly helps (Aviate limits with aircraft, Settings, ReOC details). No lines of text stretched across the full width. Import and setup stay one readable column. The top-left Back and bottom Next/Save stay where they are.

**B4. Touch and VoiceOver.** Targets at least 48 px, main actions 56 px. Every control has a useful label, role and state. On web, `CheckRow` does not output `aria-checked`; add `aria-checked` as well as `accessibilityState`. Error messages are announced. VoiceOver order follows the screen.

**B5. Keyboard.** `Screen` wraps a keyboard-aware scroll view in `KeyboardAvoidingView`. Check this does not move content twice on iOS, and that the field being typed in and the fixed Next/Save button both stay visible. The keyboard can always be dismissed, including on number pads.

**B6. Unused code.** Remove components, helpers, routes, styles and assets nothing uses. First list them. Do NOT remove: redirects for old links (`map`, `airport-frequencies`), anything that reads or upgrades older saved data, the secure vault and its existing entries, licence or attribution text, or tests. Files that look unused but may protect old data (`lib/aircraft-store.ts`, `lib/secure-vault.ts`) stay unless you can prove no released version wrote data they read; explain your decision.

**B7. Documents.** Update `README.md`, `replit.md` and `TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md` to match the app: five tabs, intro, guided import, demo ReOC, agency frequencies, and what still needs a real device. Remove statements that no iOS build or device test exists; the owner has tested on a real iPhone and iPad. Do not claim checks nobody has done.

## C. Must not change
Exact app name in the app, home-screen name ANC UAV, bundle identifier, Waypoint Rotor logo, brand colours and typefaces. iOS first. Five tabs. Offline, no runtime calls to Replit. Provider Access stays off and existing vault entries stay. 000 blocked, no emergency calling. All existing storage keys and saved user data; new fields optional; a failed read blocks writes. The user's agency frequencies stay. Missing data never means clear. FCTAF never inferred from GPS. Saving never activates a profile. Nothing is saved unreviewed and there is no bulk accept. "Confirmed" means it matches the manual, not that it is approved. ReOC personal details stay out of ordinary backups. Demo values never enter a real profile. Templates, guidance and other operators' manuals fill nothing. Extraction of figures, people, contacts and approvals must not change. The fixed top-left Back, large check rows and all earlier fixes stay. Safety wording does not change unless listed above; list any change.

**The repository is public.** Add no private manuals, real people's names, phone numbers, ARNs or passages from an operator's manual. The publisher name and support email already in the policy may stay.

## D. Tests
Add `scripts/test-phase7.cjs` covering: no draft or publisher notes in the privacy policy; intro order for all three choices; the three false-suggestion patterns and real procedures that must still be found; no fixed operational font size below 14; colour contrast of the theme pairs in use; `aria-checked`; old saved data still loading after the clean-up. Do not delete or weaken a test to get a pass. Run typecheck, every `test:*` script and the web export. Take screenshots at 375 x 667 (Normal and XL), 390 x 844, 844 x 390, 820 x 1180 and 1180 x 820, in Day and Night.

Report: files removed and why, any safety wording changed, test results, and plainly what was not tested on a real device. Commit, push to `main`, give the commit hash and stop.
