# PHASE 6: iPhone/iPad feedback, last import fixes, five-card first-use intro, beta readiness

Aviate.Navigate.Communicate (ANC UAV), Expo app in `artifacts/anc-uav`. Save this specification as `docs/PHASE_6_SPEC.md`. Do ONLY this phase, commit, push to `main` on GitHub and STOP. The owner has tested the current build on a real iPhone and iPad and it works well. Do not redesign what is not listed here.

## A. Owner feedback from real devices: do first

**A1. One consistent Back button, always reachable.** Today `Screen` in `components/FieldKit.tsx` puts a Back arrow at the top right inside the scrolling content, so it scrolls away. The import and setup steps have a second Back at the very bottom, at the other end of the page.
- Every pushed screen gets the same **fixed top bar**, outside the scroll area: Back at the **top left**, arrow plus the word "Back", at least 48 x 48 pt, below the safe area. It never scrolls away and never moves between screens. The screen title may show in small text beside it once the large title has scrolled off.
- Put this in the shared `Screen` component so every screen gets it: all settings screens, tools, library, imported document, manual analysis, manual search, references, checklists, quick reference, agency and airport frequencies, add assignment, weather, map, privacy, ReOC details, import, setup and Traffic. Check `map.tsx` and any screen not using `Screen`. The five tab screens have no Back.
- In multi-step screens (import manual, set up my own ReOC) the same top-left Back goes to the **previous step**; on step 1 it leaves the screen. Remove the separate Back buttons at the bottom of the steps. Pin the main action (Next / Save) in a **fixed bottom bar** so it is also reachable without scrolling. It must clear the home indicator and stay usable with the keyboard open.
- Back never discards reviewed choices or typed entries. Where an unsaved edit form would be lost, ask first.
- Forms opened within a page (edit approval, person, contact, procedure and similar) keep Save and Cancel together, in the same order everywhere: Cancel left, Save right.
- The iOS edge-swipe back gesture keeps working. In a multi-step screen it must not drop the user out from step 5 with work lost: progress is already saved, so returning must resume at the same step.
- On iPad the Back button is in the same top-left place of the content area in portrait, landscape and split view, and does not collide with the side rail.
- Traffic keeps its large fixed Close at the bottom and also has the same top-left Back.
- When a step changes, scroll to the top of the new step.

**A2. Big, obvious checkboxes.** Confirmations and choices are currently small text badges (KEEP / SKIP / REQUIRED / CONFIRMED / CHECKED / DRAFT / COPY), too small and easy to miss.
- Build ONE shared `CheckRow` component: a square checkbox of at least 32 x 32 pt with a bold tick, strong border and filled signal colour when ticked; label at 17 pt or larger beside it; the **whole row** is the tap target, at least 56 pt high with clear space between rows. Selected rows also get a thicker border and background, so state does not rely on colour alone.
- Replace every badge used as a control with it, in: `app/import-manual.tsx` (permission to keep the copy; aircraft, people, contacts, frequencies, approvals, requirements; "I have checked the full wording against my manual"; operation types), `app/setup-profile.tsx` (confirm procedure), `app/manual-analysis.tsx`, `components/ManualReocReview.tsx`, `ManualProfileDraftReview.tsx`, `ProceduresManager.tsx`, `ProfileManager.tsx` (carry over), `UavWeather.tsx` (consent), `SourceSheet.tsx`, and anywhere else a small badge or small text is what the user taps. Search the whole app; list what you changed.
- Choices where only one answer is allowed (document type, how you fly) use the same large row with a round radio mark.
- Plain labels: "Keep this contact", "I am permitted to keep this copy on this device". An unticked item is simply not kept; do not show the word SKIP.
- Required confirmations that are not ticked: when the user taps Next, scroll to the row, outline it, and say what is needed. Do not just disable the button silently.
- Each import group shows a count, e.g. "Contacts: 2 of 6 kept". Before saving, list what is ticked in each group.
- No bulk accept. "Confirm this procedure" stays its own deliberate step, one procedure at a time, as a large check row with the full wording above it.
- Badges that only show status remain badges and must not look tappable.
- VoiceOver: role checkbox or radio, checked state, full label. Text at the largest sizes wraps without clipping.

## B. Import fixes found in testing `8579dfc`

1. **A real step can disappear without warning.** `detectRunningHeadersAndFooters` treats a line found in the first or last three lines of only two pages as a running header and strips it. In a test, "5. Land the aircraft immediately." ended two different pages and vanished from both procedures, with no incomplete flag. Strip a repeated line only if it repeats on a clear majority of neighbouring pages in that section at the same edge position, and never strip: a numbered or bulleted step, a sentence ending in a full stop, or a line starting with an action or warning word. If unsure, keep the line. Record stripped lines and offer "Lines removed as page headers" beside the source text.
2. `isStaticFooterOrHeader` removes any two-word line starting "Issue", such as "Issue broadcast". Require a real revision or issue identifier (a digit or a single letter code). Check version, rev, doc and date in the same way.
3. A following section such as "3 NIGHT OPERATIONS" straight after a numbered list is absorbed into the procedure. Use the numbered heading relationship and capitals to end the block, without breaking steps written in title case.
4. A first step that mentions "link loss" was taken as the procedure title, replacing the real heading ("LOSS OF LINK WHEN EVLOS" directly above it), and the next emergency ("Observer loss of flight data...") was joined on. A line directly after a heading with no body between is a step, not a heading. Where a second emergency starts inside a block, split it or flag "Check: may contain more than one procedure".
5. Training syllabuses, assessment checklists, abbreviation lists and contents pages must not be suggested as procedures (for example "CPA Conventionally Piloted Aircraft", or "Lost link" inside a list of training items). When unsure, place them under "Possible matches" below the likely ones.
6. **Dates use UTC.** `new Date().toISOString().slice(0, 10)` gives yesterday's date before 11 am in Sydney. Use one local-date helper for every user-facing date: date confirmed, date checked, effective dates, exports, and expiry comparisons. Keep timestamps as they are.

## C. First-use intro: at most five floating cards

Over the dimmed real app: short title, about 35 words at most, progress dots, Back / Next / Skip.
1. **Welcome.** "How do you fly?" as large radio rows: For fun / For work, no ReOC / Under a ReOC. The first two choose Recreational. The third does not activate anything; it leads to card 4.
2. **Your limits up front.** Aviate shows your height and distance limits. TRAFFIC is always one tap away.
3. **Find it fast.** Navigate for position and map, Comms for frequencies and scripts, Tools for NOTAM, MET and wind.
4. **Import your operations manual.** Choose a PDF or Word file, it is read on this device, you check each item, then use the profile. Main button **Import a manual**. For recreational users it is secondary: "Flying under a ReOC later? Import your manual here."
5. **No manual handy?** **Set up my own ReOC profile** (including your agency's frequencies), **Look at the demo**, **Start using the app**.

Rules: Skip is on every card and lands on Aviate. Ask for no permissions during the intro. Show once on a new install, and once to existing users after this update without changing their current source, profile or data. Replay from Settings, Privacy and about. Works offline, in portrait and landscape, on iPhone SE size and iPad. VoiceOver focus stays inside the card. Respects Reduce Motion. At very large text the card scrolls while its buttons stay visible. No highlights at fixed coordinates. Uses the existing logo, colours and typefaces. If saved data cannot be read, do not show the intro over the error. Store "seen" as a new optional field in the existing UI store. Say plainly on card 1 or 2: "Reference only. Not a clearance to fly."

## D. Beta readiness

1. Add `"ITSAppUsesNonExemptEncryption": false` to `ios.infoPlist` in `app.json`, after checking that the app and its native modules use only operating-system encryption and HTTPS. Report what you checked. If anything else is used, do not add it; tell me.
2. `expo-image-picker` is installed but nothing imports it. Remove it and any other unused native package (check `expo-glass-effect`, `expo-symbols`, `expo-blur`, `expo-web-browser`, `expo-linear-gradient`) so the build does not declare photo or camera access it never uses. Do not remove anything that is imported or required by another package.
3. Make the location and Face ID permission text match what the app does.
4. Set a short home-screen name (`CFBundleDisplayName`) of **ANC UAV**. Keep the full name in the app. Do not change the bundle identifier or storage keys.
5. Update `Privacy/Privacy-Policy.md`, `Support/ANC-UAV-Support-Guide.md`, `app/privacy.tsx` and `TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md` so they agree with the current app: guided import, manual parts over 200 pages, ReOC records and contacts kept on the device, agency frequencies, demo ReOC, five tabs, no accounts, no analytics. State which services the app contacts directly and only after a user action, checking the code for the full list. State what may be in device backups. Keep them agency-neutral and do not overstate security.

## E. Must not change
Exact app name in the app, Waypoint Rotor logo, colours and typefaces. iOS first. Five tabs, and the tablet side rail. Offline, no runtime calls to Replit. Provider Access stays off and existing vault entries stay. 000 blocked, no emergency calling. All existing storage keys and saved user data; new fields optional; a failed read blocks writes. The user's agency frequencies stay. Missing data never means clear. FCTAF never inferred from GPS. Saving never activates a profile. Nothing is saved unreviewed. "Confirmed" means it matches the manual, not that it is approved. ReOC personal details stay out of ordinary backups. Demo values never enter a real profile. Templates, guidance and other operators' manuals fill nothing. Existing extraction results for figures, people, contacts and approvals must not get worse. All Phase 5 and 5B fixes stay. Licence and attribution text stays reachable.

**The repository is public.** Add no private manuals, real people's names, phone numbers, ARNs or passages from an operator's manual. Use invented fixtures.

## F. Tests: add `scripts/test-phase6.cjs`
- Every pushed route renders the shared fixed Back; no bottom Back remains in the import and setup steps; previous-step behaviour; progress kept.
- `CheckRow` minimum sizes, role and state; no badge is used as a control anywhere.
- Import cases B1 to B5 with invented, untidy fixtures that fail on the old code, including a last step repeated at the foot of two pages, "Issue broadcast", and a new section after a numbered list.
- Local dates at 07:00 in Sydney.
- Intro: at most five cards, shown once to new and existing users, source unchanged for existing users, skip and replay, blocked storage.
Run typecheck and all test suites. Check screens at 375 x 667, 390 x 844, 820 x 1180 and 1180 x 820. Say plainly what was not tested. Commit, push to `main`, give the commit hash and stop.

Quoting the user:
"Only realy compaint is consistency of back button locations, and that I should have to scrool all the way to one end of the screen to the other to access it. Other piece of feedback is the confirmation ("Acknowledge", "Keep" on import a manual etc) are way too small on easy to miss - lets make them checkboxes or similar."
