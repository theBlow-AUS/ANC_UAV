# Phase 3 of the v6.1 plan: structure (with Phase 2 fixes first)

Start from commit cd1f65f. Do part A, then part B. Build nothing from Phase 4 or later. Push to GitHub main, then stop. Save this specification as docs/PHASE_3_SPEC.md.

## A. Fix these Phase 2 faults first

I tested cd1f65f by creating data in the old version and updating over it. Saved frequencies survived. These faults remain:

1. **Wrong operator's frequency on Aviate.** `topStanding` in `app/(tabs)/index.tsx` falls back to `standingFrequencies[0]`, so Aviate can show another operator's frequency without naming the operator. Show only the active operator's or "All profiles" entries. If there are none, say "No agency frequency for this profile" and link to Comms. If more than one frequency is recorded, show how many more there are.
2. **Silent fall back to Recreational.** On an updated install where the source was never explicitly chosen, saved profiles with no active version show CASA basics. If profiles are saved but none is in use, show "No profile in use. Choose one." Only a new install, or the untouched starter, may default to Recreational. This includes deleting the active profile.
3. **"Use version" does not change the source.** Activating a profile while on Recreational or Demo leaves Aviate on the old source. After the user confirms Use version, switch to My ReOC profile and say so.
4. **Screens disagree about the source.** `quick-reference.tsx` and `CalculationTools.tsx` read `ui.operatingSource` directly. Use the resolved source from `useEffectiveOperatingSource` everywhere.
5. **Agency frequencies can be lost.** If the store cannot be read, it opens as an empty list, and the next Add overwrites the saved data. Block writes after a failed read, keep the original data and offer Reload, as profiles do. Do the same if any saved entry is dropped as invalid.
6. **The 101st frequency is dropped silently.** Adding or importing past the limit reports success. Refuse it with a clear message.
7. **CASA wording.** The last rule in `data/casa-basics.ts` ends "restricted airspace may also apply", which is not what you reported to me. Replace it with: "Non-controlled airports (within 5.5 km) and helicopter landing sites (within 1.4 km): you can fly there, but if you become aware of a crewed aircraft, do not launch, move clear of its path and land as soon as you safely can." Check this against both CASA pages and show me the exact text in the file.

Add a test for each of 1 to 6.

## B. Phase 3: structure

Aim: a pilot in a paddock finds what they need in one or two taps. Each fact, tool and control has one home, and other screens link to it. No fold-out inside another.

### Five tabs
Aviate, Navigate, Comms, Tools, Settings, in that order. The Map tab becomes the content of Navigate. Redirect `/map` and keep its parameters. Tab labels must not be cut off on a 390-wide phone at Normal text.

### One position
Build on `NavigationContext`. The map, weather, nearby airports, area lookup and tools all use one shared position, showing its source (GPS, map or typed), accuracy and time.

- Get GPS only when the user taps. Use one shared module in place of the separate GPS requests.
- Mark a position old after 10 minutes. Never relabel an old position as current.
- Weather keeps its own consent and still sends only rounded coordinates.
- Measuring points A and B stay separate, unless the user picks "From my position".

### Remove duplication
- Remove `PriorityRail`. Keep the crew priority order as one line of text on Aviate, using the existing order. In multi-crew, keep the internal comms reminder as an action on Aviate.
- Crew setting appears only in Settings, Display.
- `FrequencyLookup` and the community airport list each appear once, in Comms. Redirect `/airport-frequencies`.
- One definition of the sample radio scripts.
- Quick reference holds only the navigation and weather shorthand, with links to limits and scripts.

### Navigate
The map comes first, with a one-line "Reference map, not an aviation chart" and an info button. Move the existing measuring, nearby places and layers below it. The larger map and thumb-reach controls are Phase 4.

### Tools
A plain list of rows, each opening its own full screen with Back. No fold-outs.

- Read: NOTAM in plain English, MET in plain English
- Work out: Distance and bearing (with the km/NM converter on the same screen), Aerodrome distance, Wind check
- Reference: Quick reference, Checklists, Documents and manuals

Entries survive leaving a tool and coming back in the same session. NOTAM and MET text stays in memory only, with Clear.

### Settings
A plain list of rows, each opening its own screen and showing its current value:

- **How I fly:** the source chooser and demo visibility
- **Profiles and ReOC:** saved profiles, ReOC details, backup and import. One full screen, without the Manage/Hide layer
- **Agency frequencies**
- **Contacts:** active operator's contacts first, with the emergency-calls notice and the 000 block
- **Display:** theme, text size, units, crew order
- **Data and storage:** packs, OpenAIP, community frequency updates, offline maps and saved weather, each with source, date, size where known, and Update or Remove
- **Privacy and about**

### Cautions
One short caution per screen, with longer explanation behind an info button. Show a tag once per group. Critical safety wording, "missing data does not mean clear" and the DEMO banner stay visible.

## Leave for later phases
Phase 4: Traffic button, new Aviate layout and source sheet, Comms Scripts/Frequencies switch, procedure store, Simple and Full views. Phase 5: guided import, own setup, and adding, editing and deleting ReOC records by hand. Phase 6: intro.

## Do not break
- Everything the user has saved. Keep existing storage keys. New preferences are optional with safe defaults.
- Offline use with no Replit calls while running. iOS first. Licence and attribution text stays reachable.
- Provider Access stays off, and existing vault entries are kept.
- Existing routes. Redirect any you retire.
- Exact app name, logo, colours and typefaces. Tablet side rail stays.
- The manual importer's extraction and review behaviour.
- The repository is public. No private manuals, real people's names, phone numbers or ARNs.

Update `.agents/memory` (five tabs, full-screen tools with entries kept during the session), the support guide and README.

## Tests and report
Run the typecheck and every test suite. Update tests that check the old accordions or tabs to test the same behaviour in the new layout, and list each one. Do not delete a test to get a pass. Add tests for redirects, position age and source, and tool entries surviving navigation.

Report the commit ID, test results, phone and tablet screenshots of every tab and each Settings and Tools screen, the exact CASA text, tests changed, and anything not finished. Say plainly what was not tested on a real device.

Quoting the user:
"It seems a bit repetitive at the moment, and too many "fold-out" menus. See where we can reduce duplication and optimise the app"
