# Phase 4 of the v6.1 plan: flying screens (with Phase 3 fixes first)

Start from commit da7fe95. Do part A, then part B. Build nothing from Phase 5 or later. Push to GitHub main, then stop. Save this specification as docs/PHASE_4_SPEC.md.

## A. Fix these first

I exported da7fe95 for web and clicked through it.

1. **Documents and manuals is unreachable.** `library` is a tab route with `href: null`. Opening `/library`, tapping Tools → Documents and manuals, or tapping Settings → Data and storage → Manage packs and documents all land on Aviate. Manual import starts from that screen. Move `library` out of `(tabs)` to an ordinary stack route with a Back button. Keep the `/library` address working.
2. **Old Map links land on Aviate.** `/map` has the same `href: null` fault, so `/map?x=1` goes to `/` and loses its parameters. Move the redirect out of `(tabs)` so it reaches `/navigate` with parameters kept. Change the two in-app links (`CommunityFrequencies.tsx` and `FrequencyLookup.tsx`) to go straight to `/navigate`, and rename them to match the new screen.
3. **Weather has its own GPS code.** `UavWeather.tsx` still calls `getCurrentPosition` itself. Use the shared position and the shared `requestOneTimeGpsPosition`. If the shared position is missing or old, say so and let the user tap to update it. Weather keeps its own consent and still sends only rounded coordinates.
4. Delete `PriorityRail.tsx` if nothing uses it.

The Phase 3 tests passed while links 1 and 2 were broken, so they did not test real navigation. Add tests that render the real router and follow the links: every Tools row, every Settings row, Manage packs and documents, `/map?x=1`, `/library` and `/airport-frequencies`. Each must reach the right screen.

## B. Phase 4: flying screens

Aim: a pilot in a paddock, one hand on a controller, in glare, finds what they need in one or two taps.

### Traffic button
One persistent **TRAFFIC** button, at least 56 px high, on Aviate, Navigate and Comms. It must not cover content or the tabs.

One tap opens a full screen that needs no scrolling at Normal text on 390 × 844:

- the crewed aircraft action first and largest
- the source line
- the traffic avoidance script in large text with clear blanks, only when a ReOC profile or the demo is in use
- Close

For Recreational, link to Comms instead of showing a script, and do not suggest that the pilot must or may transmit. Filling in fields is optional and sits below.

### Where the wording comes from
- **Recreational:** the CASA wording in `data/casa-basics.ts`.
- **Demo:** the demo procedures, with the DEMO banner.
- **My ReOC profile:** procedures confirmed for that profile version. If none is recorded, say "Not recorded from your manual", then show the CASA wording labelled "CASA general rule". Never fall back silently.
- Never mix sources in one instruction. Do not write new procedure wording.

### Procedure store
Add a separate store, such as `anc-uav.flight-procedures.v1`, linked to profile ID and version. Do not add fields to the strict profile document.

- Fields: situation, operation type, exact wording, document, version, page, date confirmed.
- Situations: crewed aircraft nearby, loss of communications, fly-away or lost link, traffic avoidance script, other radio script.
- For now, the user types or pastes entries under Settings → Profiles and ReOC. Manual import will fill the same store in Phase 5.
- Show the document's own words. Do not summarise or rewrite them.
- Nothing reaches a flying screen until the user confirms it. "Confirmed" means it matches the manual, not that anyone has approved it.
- Keep VLOS, EVLOS and BVLOS versions apart. Never show an EVLOS procedure on a VLOS profile.
- Keep the situation in the heading. Losing contact with an emergency helicopter is not a control tower procedure. Crew intercom, control link and air traffic radio failures are different situations.
- A new profile version asks before carrying each procedure over.
- If the store cannot be read, block writes and keep the original data, as agency frequencies now do.

### Aviate
In this order:

1. **Source bar:** Recreational, Demo, or operator, profile and version. Tapping it opens a sheet with all three choices, saved profiles by operator with **Use**, and links to ReOC details, Documents and manuals, and Set up my own. Show what will change before switching. This replaces the three-button chooser on Aviate. Keep the full chooser in How I fly.
2. **Limits** from that source, then aircraft distances if there are any. Four per row at most on phones, six on tablets. One "Unverified" tag for the group. Show whether vertical and horizontal separation are joined by "or" or "and" where that is known.
3. **Status rows:** Position, Weather, Frequency, each with its value and age or "Not set", and each opening the right screen. Never show ready, safe, clear, go or a green tick.
4. **Weather summary.** Full forecast, consent, terms and storage move to a weather screen. Keep the non-commercial condition beside consent and Refresh.

Keep the crew priority line, and the internal comms reminder in multi-crew. Aim for 2 screens or less in Full view with three aircraft. It is now 2.7 on Recreational.

### Navigate
The map takes most of the screen. My position, Measure and Layers are within thumb reach. Measure shows km, NM and true bearing together. Nearby places are listed under the map. Pan and zoom buttons appear only on the schematic fallback map.

### Comms
Comms is now about 19 screens long, because every area record is listed even with no position. The traffic script starts about 1,870 px down.

- Switch between **Scripts** and **Frequencies** at the top. Remember the last one used in this session.
- **Scripts:** a compact picker with one script shown at a time. A `sc` link opens with that script visible without scrolling. Confirmed scripts from the active profile replace the samples. Samples stay labelled "Sample wording, not from your manual".
- **Frequencies**, kept separate and in this order: assigned for this job, agency frequencies, nearby airports, area lookup.
- **Add frequency** stays visible at the top, even when nothing is saved.
- Never merge them into one "best" frequency, and never infer one from GPS.
- Show no area records until a position or search is entered. Then show the nearest or matching few, with "Show more" and a total count. Group records that start at a flight level under one line with a count. Never drop records silently.
- Put record IDs, hashes, licence and source addresses behind Details.

Target: 3 screens or less with no position set.

### Simple and Full views
A switch in Settings → How I fly. New installs on Recreational start in Simple. ReOC and Demo start in Full. Existing installs start in Full. Once the user picks a view, keep it.

- Simple changes order, wording and density only. Everything stays reachable.
- In Simple, spell out terms at first use, such as "above ground level (AGL)". Put nearby airports and scripts first in Comms, with agency frequencies after them.
- The Traffic button, cautions, unverified tags, DEMO banner and any recorded frequency show in both views.
- The choice never implies the pilot is qualified, licensed or approved.

### Reading in the field
Touch targets at least 48 px, main actions at least 56 px. All text follows Normal, Large and XL, with nothing operational below 14 px at Normal. Several labels are now 12 or 13 px. Do not rely on colour alone.

## Leave for later phases
Phase 5: guided import, setting up a ReOC profile step by step, suggesting procedures and frequencies from a manual, and adding, editing and deleting ReOC records by hand. Phase 6: intro. Phase 7: final contrast, tablet and tidy-up.

## Do not break
- Everything the user has saved. Keep existing storage keys. New preferences are optional with safe defaults.
- Offline use with no Replit calls while running. iOS first. Licence and attribution text stays reachable.
- Provider Access stays off. Keep the 000 block.
- Exact app name, logo, colours and typefaces. Tablet side rail stays.
- The manual importer's extraction and review behaviour.
- The repository is public. No private manuals, real people's names, phone numbers or ARNs.

## Tests and report
Run the typecheck and every test suite. List each test you change, and do not delete one to get a pass. Add tests for:

- the Traffic screen under Recreational, Demo, and a ReOC profile with and without recorded procedures
- unconfirmed wording never reaching a flying screen
- an EVLOS procedure not showing on a VLOS profile
- no area records without a position or search
- a `sc` link opening the right script
- an old install starting in Full, a new one in Simple
- an unreadable procedure store not being overwritten

Click through the exported web build yourself before reporting, not only the unit tests. Report the commit ID, test results, phone and tablet screenshots of Aviate, Navigate, Comms, Traffic, the source sheet and the weather screen in both views, scroll length of each tab, all safety wording you changed, and anything not finished. Say plainly what was not tested on a real device.
