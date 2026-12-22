# PHASE 5B: make the guided manual import safe (fixes only)

Aviate.Navigate.Communicate (ANC UAV), Expo app in `artifacts/anc-uav`. Save this specification as `docs/PHASE_5B_SPEC.md`. Do ONLY this phase, commit, push to `main` on GitHub and STOP. Do not start the first-use intro (Phase 6).

Independent testing of commit 9717f92 found faults that could put wrong safety information into a flying profile. Tests passed because the fixtures were too tidy. Fix the causes, and add tests that fail on the old code.

## A. Serious: fix first

**A1. Decisions from one manual leak into the next.** `chooseFile()` in `app/import-manual.tsx` resets only pages and method. Reproduced: import manual 1 (120 m), choose figures, confirm two procedures, go Back and choose manual 2 (90 m) before saving. Manual 2 kept manual 1's operator, title, version, ownership and 120 m figure, and manual 2's procedures were already confirmed because ids such as `sug-proc-1` are positional.
- Choosing any new file starts from `createInitialGuidedImportProgress()`. Keep only the permission tick. Clear all local component state too: `editFieldDraft`, `procOpChoices`, page range, page-limit state, notices, `activated`.
- If unsaved review decisions exist, first ask "Start again with a new manual? Your unsaved choices for [file name] will be cleared."; cancelling the question or the file picker changes nothing.
- Guard against stale closures: `runExtraction` must not read operator/title/version from the previous import's `state`.
- Make suggestion ids content-based (document id + page + heading + hash of wording) for procedures and frequencies, and check the people, contacts, approvals, requirements and aircraft ids for the same problem. A decision must never attach to different wording. If re-reading changes the wording, that item returns to unreviewed.
- Bind the saved progress to its document id. Old saved progress using positional ids must drop its procedure and frequency decisions, not reuse them.
- Changing the operation type in step 4 must clear figure and aircraft decisions made for the previous type, and say so.

**A2. Procedures are cut short without warning.** `isHeadingLine()` in `lib/manual-suggestions.ts` treats numbered steps and running page headers as headings.
- A step such as `3. Move the aircraft back to VLOS and Land Immediately` ended the procedure, dropping that step and every later one. Numbered steps continuing an open list (1, 2, 3...) are never headings, even in title case with no full stop. Recognise real section headings by their numbering relationship to the current heading (after 3.10.5 expect 3.10.6, 3.11 or 4), not by capitals alone.
- A repeated all-caps running header at the top of the next page ended the procedure at the page break. Detect lines repeating at the top or bottom of several pages (ignoring digits), and strip them before finding blocks. Also strip footers such as `Date: 1 Jan 26 Revision 2.0 Page 14 of 90`, document name lines and split footers. For short files with few repeats, also treat `X - SECTION NAME` chapter lines and the document title as running headers.
- Capitalised warnings and notes inside a procedure stay in it.
- Never lose text silently. Do not cut at 3,800 characters without a flag. Flag "Check: may be incomplete" when text ends on a connector such as "continue to", ends before a numbered list finishes, ends at a page break, reaches a length limit, or the next line after the cut looks like a step. If the saved wording limit would shorten the text, stop and tell the user.
- The source page text beside each suggestion must show the full source of all its pages (scrolling or expandable), not 8 lines or 1,800 characters.
- If a suggestion is flagged incomplete, confirming needs a second deliberate step: "I have checked the full wording against my manual". Add an **Edit wording** option before confirming; editing leaves it unconfirmed.

**A3. Wrong operation type.** `activeParentSection` is set by any heading-like line mentioning VLOS/EVLOS/BVLOS and is never cleared. A line on p. 27 (`8. Whether the operation is VLOS, EVLOS, or BVLOS.`) marked a procedure on p. 34 as BVLOS, so it would be hidden on VLOS flights.
- An operation type is inherited only from a true parent section (by heading number, or by a repeated chapter header such as `G - EVLOS OPERATIONS` on the same page), and expires when that section ends.
- Do not infer the type from the body text merely mentioning a term. "Return the aircraft to VLOS" is not a statement that the procedure is VLOS-only.
- Fix the `\bVLOS\b` family so lines naming several types give no answer.
- When it is not clearly stated, set nothing and ask: "Which operations does this apply to?" Allow **more than one** (VLOS, EVLOS, BVLOS). Save one linked entry per type, or an optional array field that still reads existing entries. General procedures must be able to show on every type the user picks. Show the reason for any detected type, e.g. "from section G - EVLOS operations, p. 13".

**A4. PDFs over 200 pages cannot be finished.** After the first range is read, `pageLimitHit` is cleared and there is no control to add the next part. Also `buildManualAnalysisIndex` receives only `extractedPages.slice(0, MAX_MANUAL_PAGES)`, so later pages are silently ignored for figures, people, contacts, approvals and requirements.
- After each part show pages read, pages not read, and **Read next part (201-400)**, plus **Continue with the pages read so far**.
- Every extractor must cover all parts. Analyse in parts of up to 200 pages and merge results, keeping real page numbers, removing duplicates and keeping conflicts visible. A procedure crossing the join (p. 200-201) must stay whole.
- Prevent overlapping or repeated ranges duplicating pages. Keep pages sorted. Parts survive a restart, including the file location, so the next part can still be read. If the file cannot be found, ask for it again and check it is the same file.
- The final summary states any page ranges not read.
- Respect memory: keep existing character limits per part, process pages one at a time, and keep large extracted text out of the AsyncStorage progress record if it could exceed platform limits (store it as a file on native). A failed progress save must be shown, not ignored.

## B. Smaller faults

1. Find control-link procedures headed `LOSS OF LINK`, `LINK LOSS`, `LOSS OF DATA LINK`, `LOSS OF CONTROL LINK` and `LOSS OF C2`, classified as fly-away/lost link. Also find crewed-aircraft headings such as `Helicopter entering operational area`, `Aircraft entering the operating area` and `Deconfliction with crewed aircraft`. Loss of voice comms with a helicopter stays separate from loss of control link.
2. The procedure heading must not end up looking like a step; keep heading and wording visually separate on Traffic.
3. In `app/setup-profile.tsx`, validate frequencies when added, using the same validator as the main frequency form, and show the error or warning immediately. Invalid text such as "banana" was accepted into the list and then dropped silently on save.
4. Setup must offer every agency frequency type: FCTAF, CTAF, air to air, air to ground, company, UHF CB, agency radio channel or talkgroup, other. No sideways overflow at 360 px. FCTAF must not be preselected; the user chooses.
5. Contacts, frequencies and procedures added in setup need Edit and Remove before saving.
6. Setup progress survives leaving the screen or restarting, and clears after saving or when the user discards it.
7. In both setup and import, every item that fails to save is named with its reason. Never report only the successes. "No procedures confirmed" must not be shown when a confirmed procedure failed to save, or when the profile was not created; say which happened. Confirmed procedures must not vanish when limits are blank: tell the user before saving and offer to go back.
8. Requirements show only the first 30. Add "Showing 30 of N" and **Show more**.
9. Never suggest the placeholder "Operator" as the operator name. Leave it blank with "Not found, enter your operator name", and require it before saving. The temporary metadata value must not leak into results.
10. Strip Markdown marks such as `#` from titles. Strip a leading "Version", "Rev" or "v" so the app never shows "vVersion 1.0".
11. For Word and text files, which have no pages, show "section: [heading]", not "p. Text".
12. Replace wording such as "Printed directly in target units in embedded manual text" with plain English, e.g. "Found on p. 12" and the quoted sentence.
13. Shorten step buttons so labels do not wrap to four lines on a 390 px phone ("Next").

## C. Must not change
Exact app name, Waypoint Rotor logo, colours and typefaces. iOS first. Five tabs. Offline, no runtime calls to Replit. Provider Access stays off and existing vault entries stay. 000 blocked, no emergency calling. All existing storage keys and saved user data; new fields optional; a failed read blocks writes. The user's agency frequencies stay. Missing data never means clear. FCTAF never inferred from GPS. Saving never activates a profile. Nothing is saved unreviewed and there is no bulk accept. "Confirmed" means it matches the manual, not that it is approved. ReOC personal details stay out of ordinary backups. Demo values never enter a real profile. Agency-neutral wording. Templates, guidance and other operators' manuals fill nothing. Existing extraction results for figures, people, contacts and approvals must not get worse. All 13 Phase 5 part A fixes stay.

**The repository is public.** Add no private manuals, real people's names, phone numbers, ARNs or passages copied from an operator's manual. Write invented fixtures with the same layout problems.

## D. Tests: add `scripts/test-phase5b.cjs`, with invented, untidy fixtures
1. Two manuals back to back without saving: nothing from the first remains, no procedure is confirmed, figures are unset.
2. Same position, different wording: no decision carries over.
3. A four-step procedure with title-case steps, "If not responsive continue to;" lines and capitalised warnings is copied whole.
4. A procedure across a page break with a running header and dated footer is whole and in order, without header or footer text.
5. A stray "VLOS, EVLOS, or BVLOS" line many pages earlier does not set a type. A chapter header does, and it expires.
6. A procedure assigned to VLOS and EVLOS appears on both and not on BVLOS.
7. A 443-page document in three parts: items from pages 5, 250 and 440 are found with correct page numbers, a procedure across 200-201 is whole, and an unread range is reported.
8. Invalid frequency rejected at entry; every type available; failed saves named.
9. "Loss of link" found; helicopter comms loss not classed as link loss.
10. Old saved data and old import progress still load safely.

Then **click through the running web build yourself**, which was not done last time: import one .docx then a second before saving; import, save, then Use this profile and open Traffic; and complete all eight setup steps including remove and edit. Report exactly what you clicked and saw. Say plainly what was not tested, including PDF reading on a real iPhone. Run typecheck and all test suites, commit, push to `main`, give the commit hash and stop.
