# Phase 5 of the v6.1 plan: guided import and own setup (with Phase 4 fixes first)

Start from commit 4ca1835. Do part A, then part B. Build nothing from Phase 6 or later. Push to GitHub main, then stop. Save this specification as docs/PHASE_5_SPEC.md.

## A. Fix these Phase 4 faults first

I exported 4ca1835 for web and clicked through it. Phase 5 fills the procedure store, so these come first.

1. **Carried-over procedures claim a check nobody made.** `carryOver` in `lib/flight-procedures.ts` keeps `confirmed: true`, sets `dateConfirmed` to today and replaces the document version with the new profile version label. Copy each one as **unconfirmed**, keep its original document, version and page, and clear the confirmed date. Say "Carried from version X. Check it against your current manual, then confirm." It stays off flying screens until then.
2. **Edited wording stays confirmed.** If the wording, situation, operation type, document, version or page changes, reset it to unconfirmed, and say so. Confirming is a separate, deliberate step.
3. **Loss of communications and fly-away procedures never show.** No flying screen uses them. Add "Other procedures" to the Traffic screen, below Close, with one large button for each confirmed situation. Each opens the full wording with its source. For the demo, show its own procedures. For Recreational, leave this out.
4. **The wrong script can open.** `resolveCommsScripts` removes every sample as soon as one script is confirmed, and gives the traffic script the ID `traffic-alert`. `/comms?sc=air` then falls back to the first script, whatever it is. Keep stable IDs. A confirmed script replaces only the sample for the same situation. If a linked script does not exist, say so. Never open a different one.
5. **Extra procedures are hidden.** If more than one crewed aircraft procedure is confirmed, Traffic shows only the first. Show the first in full, and "1 more procedure for this situation" as a clear button. Let the user set the order.
6. **A storage failure looks like a missing procedure.** If the procedure store is unreadable, Traffic says "Not recorded from your manual". Say "Saved procedures could not be read", then show the CASA wording labelled "CASA general rule". Show a loading state until saved data has loaded.
7. **Script blanks do not fill.** On a ReOC profile, the callsign, location and height fields do not change the sample script, because its labels are `[Aircraft callsign]` and `[Altitude]`, not `[CALLSIGN]` and `[HEIGHT]`. Use the script's own field list. The first blank is the crewed aircraft's callsign, so label it that way. Never alter confirmed manual wording. If it has no known blanks, hide the fields.
8. **Close can scroll out of reach.** With a long procedure, Close sits about 1,100 px down. Keep Close fixed at the bottom of the screen.
9. **Default operation type.** "Add procedure" always starts on VLOS. Start on the active profile's type. Warn before saving one that will not show on this profile.
10. **Layout.** On a 390-wide phone, "Save as agency frequency" runs off the right edge. With `?sc=air`, the script is partly hidden behind the Traffic bar. Fix both.
11. **CASA tiles.** "Helicopter landing site 1.4 km" sits beside "Controlled airport 5.5 km" as if both were keep-out distances. The rule allows flight within 1.4 km, but if you become aware of a crewed aircraft you must not launch, or must move clear and land. Remove that tile, or label it "Within 1.4 km of a helicopter site: watch for aircraft". Label the other "Keep out: controlled airport (over 250 g)".
12. **Source sheet.** `confirmPending` ignores a failed profile change and switches the source anyway. Stop and show the error.
13. Ask before deleting a procedure.

Add a test for each of 1 to 9 and 12.

## B. Phase 5

### One way in
Add **Import operations manual** to the source sheet, Profiles and ReOC, and Documents and manuals. It must be 2 taps from Aviate. It opens a guided flow with a progress line:

1. **Choose.** PDF, Word (.docx), text or Markdown. Say plainly that PDF reading needs the installed iPhone or iPad app. Confirm the right to keep the copy.
2. **Read.** Extract on the device **before** asking for details. Allow cancel. The limit is 200 pages, and one of my manuals has 443. If a file is over the limit, let me choose page ranges and add them as parts of one set. If that is not possible, explain how to split the file. Never stop part-way through a manual without saying so.
3. **Check the basics.** Show suggested operator, title, version and date with their pages, to accept or correct. Ask whether it is my operator's manual, another operator's, a template or guidance. Only my operator's manual can fill a profile, ReOC record or procedure.
4. **Check the figures.** The existing one-by-one review: Use, Edit or Leave blank. No bulk accept.
5. **Check the rest**, one group at a time: people, contacts, frequencies, approvals, requirements, procedures. Any group can be skipped and finished later.
6. **Save.** Say what was saved and what is missing. Then offer **Use this profile**. Saving never activates it.

Leaving part-way, or restarting the app, keeps progress. Keep the detailed list for advanced users as "All extracted passages".

### Suggest procedures from the manual
Fill the existing procedure store.

- Look for crewed aircraft nearby, loss of communications, fly-away or lost link, and radio scripts.
- Copy the **whole** procedure: every step in order, with its trigger and conditions, across pages if needed. If any part may be missing, mark it "Check: may be incomplete".
- Show each beside its source page text. I confirm them one at a time.
- Work out the operation type from the section. If unsure, ask. Never assume VLOS.
- Keep crew intercom, control link and air traffic radio failures apart. Keep the situation in the heading. Losing contact with an emergency helicopter is not a control tower procedure.
- If nothing is found, say "Not found in this manual". Never write one, and never copy one from another operator.

### Suggest frequencies from the manual
Fill the existing agency frequency store, with document and page. Review one by one. Reject control-link and video frequencies, phone numbers, ARNs and section numbers. Do not offer an example in a phraseology table as an agency frequency.

### Set up my own ReOC profile, without a manual
A step-by-step form that starts blank: operator and operation type; four limits; aircraft and distances; manual title and version; contacts; agency frequencies; procedures. Limits are required, as now. Everything else can wait. Show demo values only as a separate "See example". Finish with Save, then a separate **Use this profile**.

### ReOC records by hand
Let me create a record, and add, edit and delete its people, contacts, approvals and requirements.

- Entries typed by hand are labelled "Entered by you".
- Editing an approval resets it to unconfirmed.
- When I rename an operator, ask whether to keep the link to its record, frequencies and contacts.
- Warn before deleting, and say what is and is not affected.
- Ordinary profile backups still leave out personal details.

## Leave for later phases
Phase 6: first-use intro. Phase 7: final contrast, tablet and tidy-up.

## Do not break
- Everything the user has saved. Keep existing storage keys. New fields are optional with safe defaults, and old saved data must still load. A failed read blocks writes and keeps the original.
- Current extraction results. People, contacts, Schedule 1 conditions, aircraft tables and requirements now read well on my manuals. Do not loosen those filters.
- Offline use with no Replit calls while running. iOS first. Provider Access stays off. Keep the 000 block.
- One-tap Traffic, the five tabs, and all current links.
- The repository is public. No private manuals, real people's names, phone numbers, ARNs or manual passages. Use invented examples in tests.

## Tests and report
Run the typecheck and every test suite. List each test you change, and do not delete one to get a pass. Add tests for: progress surviving a restart, nothing saved without review, a template or another operator's manual filling nothing, a multi-step procedure across two pages, an EVLOS procedure staying off a VLOS profile, rejected frequencies, a blank setup form, and renaming an operator.

Click through the exported web build before reporting: import a .docx from start to finish, set up a profile without a manual, and add and edit a ReOC record. Report the commit ID, test results, phone and tablet screenshots of each step, safety wording changed, and anything not finished. Say plainly what was not tested on a real device, including PDF reading.
