# Phase 2 of the v6.1 plan: neutral start

This is the full Phase 2 specification. Start from commit e38740a. Build Phase 2 only, push to GitHub main, then stop. Do not start Phase 3.

Do the work in this order: A, B, C, D, E. Save this specification in the repository as docs/PHASE_2_SPEC.md so it is not lost again.

## A. Fix first: saved review decisions

Include/Skip decisions in `anc-uav.reoc-review-drafts.v1` are keyed by position (`person-3`, `req-12`, `contact-2`). If the extractor changes or the document is re-read, a saved Include can land on a different person or rule.

- Key each item by its content: document, type, page and normalised wording or name. Handle true duplicates safely.
- Existing position-based drafts cannot be trusted. Reset them to "Not reviewed" and tell the user once. Do not touch records already saved.
- Add a test: change the extracted list order and count, and show each decision stays with its own item, and that changed wording returns to "Not reviewed".

## B. Agency frequencies: keep and extend (before removing any RFS content)

The user must always be able to enter, save and see their own agency's frequencies, whichever source is in use.

**Trap to avoid.** Each recorded frequency carries the ID of the pack active when it was entered, and Comms shows only those matching the active pack. Deleting the RFS pack without handling this would hide every frequency already saved. Stop filtering by pack. Show all saved entries, and keep `packId` only as history.

Support two types:

| Type | Use | Fields |
|---|---|---|
| Agency frequency (standing) | One the agency uses regularly, such as a statewide FCTAF | Name, type, frequency or channel, area or scope, when to use it, source, date checked |
| Assigned for this job | One received for an incident or event | The existing fields: incident, sector, frequency, assigned by, validity |

- Types: FCTAF, CTAF, air to air, air to ground, company, UHF CB, agency radio channel or talkgroup, other.
- Aviation voice entries must be 118.000 to 136.975 MHz. UHF CB takes a channel number. Agency radio takes free text, because it is often a channel name.
- Store what was typed. Do not round it to a different value. Warn if it is not a usual channel, but let the user save it.
- Link a standing frequency to an operator or to "All profiles". Show the active operator's first, then "All profiles", then other operators under their own names, so none is missing without explanation.
- Allow add, edit, duplicate, reorder and delete.
- Label each "Entered by you" or "From [manual], p. X", with the date checked. Never call it verified.
- An assigned frequency always shows above a standing one. Never replace one with the other, and never infer either from GPS.
- Keep "Add frequency" visible in Comms even when nothing is saved. Also add an entry point from Profiles in Settings, and show the recorded frequency on Aviate.
- Include frequencies in a user-started export and import, so a crew can share a list. Preview imported entries before saving. The profile backup format is strict, so use a new format version and keep accepting version 1 files.
- Keep standing frequencies in their own store, such as `anc-uav.agency-frequencies.v1`. Do not add fields to the strict profile document.
- Existing saved entries become "Assigned for this job" with every field kept. Offer "Save as agency frequency" on each.
- Suggesting frequencies from imported manuals belongs to Phase 5. Do not build it now.

## C. Remove the RFS default

- Delete `RFS_PACK`, `QUICK_REFERENCE` as an RFS card, and `NSW_FCTAF_REFERENCE`. Remove RFS and "mockup" wording and figures from the app and its documents, including Quick Reference, Library "Bundled NSW RFS source notes", Comms, Aviate, Tools, `lib/airspace.ts`, `CalculationTools.tsx`, `RadioScripts.tsx`, the `132.550` placeholder in `add-assignment.tsx`, README, support guide, App Store notes and `artifact.toml`.
- Replace them with a small neutral built-in pack, "General reference", holding only the navigation and weather shorthand.
- Remove only the built-in 132.55 MHz value. Anything the user entered stays.
- Saved data that names the old pack must load and move to the neutral one. Do not delete imported packs, documents, recorded frequencies or profiles.
- Leave place names in the airport and airspace data alone, even if they contain "RFS".
- Remove the Matrice 30T figures. Replace that tool with "Wind check", where the user types their aircraft's limit and the current wind.
- Keep one definition of the sample radio scripts, labelled "Sample wording, not from your manual".
- Keep app identity, logo and colours.

## D. Three sources, chosen by the user

| Source | Limits and procedures shown | Label |
|---|---|---|
| Recreational | CASA basics card | "CASA basic rules, checked [date]" |
| Demo ReOC | Invented sample operator | "DEMO: not for flight" |
| My ReOC profile | The version the user activated | "[Operator], manual, version" |

- Add a simple source chooser on Aviate and in Settings, in the current layout. The full layout change is Phase 3 and 4.
- Store the choice as a new optional UI preference. Do not add fields to the strict profile document.
- Never mix sources in one instruction. Never choose one from GPS.
- If a chosen profile is deleted or cannot load, show "No profile in use. Choose one." Do not fall back silently.
- Show no limits until saved data has loaded.
- The procedure store is Phase 4. Until then, with a ReOC profile in use, say "Not recorded from your manual" and show the CASA wording below it, labelled "CASA general rule".
- With Recreational in use, do not suggest that the pilot must or may transmit.

New installs start on Recreational, with no starter profile and no preset aircraft. "New profile" starts blank. Remove "Restore defaults", because it puts sample limits into a real profile.

Existing installs keep every saved profile, including aircraft distances. If the untouched starter is in use (still "Unassigned operator / ReOC"), switch to Recreational and say so once: "Your starter figures are saved in Profiles. Give them an operator name to use them." If the user has renamed it, treat it as theirs and leave it in use.

### CASA basics card

One offline data file, headed "CASA basic rules: summary", with a checked date, source address and "Rules change and local limits may apply. Check a CASA-verified drone safety app before flying."

- No higher than 120 m above ground level
- At least 30 m from other people, and never over them
- Keep it in sight with your own eyes, by day, clear of cloud, fog and smoke
- One drone at a time
- Not near emergency operations
- Over 250 g: not within 5.5 km of a controlled airport, or in its runway approach and departure paths

When a crewed aircraft is near: "Do not launch. If you are flying, move clear of its path and land as soon as you safely can."

Sources: https://www.casa.gov.au/node/566 and https://www.casa.gov.au/drones/drone-rules/flying-near-airports. This wording came from stored copies and extracts, not the full live pages, and the airport page appears to have been updated on 30 October 2026. Open both, correct the wording if needed, and show me the final text. If you cannot open them, say so, and do not put a checked date that implies you did. Do not decide for the user whether a location is allowed.

## E. Demo ReOC profile

A read-only example of a finished ReOC profile. The operator is invented. Write the wording fresh. Do not copy from, name or credit any real manual or operator.

Operator: "Example Drone Services (demo)". Profile: "Baseline VLOS". Manual: "Demo Operations Manual, version 1.0". No ARN, address, person or phone number. Show contact roles with "Add your number".

| Item | Demo value |
|---|---|
| Maximum height | 120 m AGL |
| From people | 30 m |
| From crewed aircraft | 500 ft vertically or 1,500 m horizontally |
| Aerodromes | Check and approval steps within 3 NM (5.5 km) |
| Conditions | Day, in sight, visibility 5,000 m or more |
| Wind and temperature | Within the aircraft maker's limits |
| Battery | Land with at least 30% |
| Aircraft | "Small drone (sample)" 500 m; "Medium drone (sample)" 1,000 m |

Demo procedures, in short original wording:

1. Crewed aircraft nearby: reduce height, increase the distance, land if separation is not assured, tell the crew.
2. Lost sight or fly-away: return to home; if that fails, cancel automation and fly back manually; land; end the flight as the maker directs if it cannot be controlled.
3. Lost radio contact during a coordinated job: land, try the agreed alternative, do not resume until contact is restored.
4. Any emergency: keep control, move to a safe place, land.
5. After an incident: make the area safe, tell the Chief Remote Pilot, record it, check whether it must be reported to the ATSB.

Demo ReOC record: show each part (identity, key people by role, contacts, approvals, requirements, documents) with sample entries. Show VLOS as "Procedures only" and EVLOS, BVLOS and night as "Not mentioned". Never show a demo approval as on file.

- Keep it as built-in data outside the saved profiles, so it is never exported, backed up or edited. It can be hidden and brought back.
- While it is in use, keep a "DEMO: not for flight" banner on Aviate, Navigate, Comms and Map.
- "Set up my own" opens a blank form. Never copy demo figures or procedures into a real profile. Show demo values only as a separate "See example".
- Describe demo frequencies in words, such as "Example: your agency's FCTAF". Do not show any number that someone could transmit on.

## Do not break

- Saved profiles, ReOC records, contacts, frequencies, documents, packs, weather and preferences. Keep existing storage keys. New preferences are optional with safe defaults.
- Offline use with no Replit calls while running. iOS first. Licence and attribution text stays reachable.
- Provider Access stays off, and existing vault entries are kept. Keep the 000 block.
- ReOC records stay out of ordinary profile backups.
- Existing routes. Missing data never means clear.
- The repository is public. Do not add private manuals, real people's names, phone numbers or ARNs.

Update `.agents/memory`, the support guide, privacy policy, README, App Store notes and `OPERATING_PROFILES.md` to match. In memory, replace the RFS-first and preset aircraft instructions with these rules.

## Tests and report

Run the typecheck and every test suite. Update tests that check RFS defaults to test the new behaviour, and list each one you change. Do not delete a test to get a pass. Add tests for:

- frequencies saved while the RFS pack was active are all still visible and unchanged after the update
- a standing agency frequency works under Recreational, Demo and My ReOC, and survives a restart
- version 1 profile backups still import
- an old install with the RFS pack active opens with all user data kept
- untouched starter, renamed starter and new install each behave as described
- a deleted active profile shows "No profile in use" and no limits
- the demo is never exported and never fills a real profile
- no RFS, Rural Fire Service, 132.55 or "mockup" is built into app text or documents (airport place names and docs/PHASE_2_SPEC.md excepted)

Report the commit ID, test results, phone and tablet screenshots, the final CASA wording, tests changed, and anything not finished. Say plainly what was not tested on a real device.

Quoting the user:
"I want to retain the ability to input agency frequencies though, make sure I don't lose that." "Also remove all the NSWRFS default pack wording and have recreational flying and a demo ReOC profile instead"
