# PHASE 7B: correct contrast and layout faults from Phase 7 (small, visual only)

App in `artifacts/anc-uav`. Save this as `docs/PHASE_7B_SPEC.md`. Do ONLY this, commit, push to `main` and STOP. Phase 7 (`472d84e`) otherwise passed independent testing: do not change imports, extraction, stored data, safety wording, the intro or documents. Add no private manuals or real people's details; the repository is public.

1. **BLOCKER. Limit labels are invisible on Aviate in Day mode.** In `components/ActiveProfile.tsx`, `MetricCell` changed its `hot` label from `c.signal` to `c.primary`. In Day, `c.primary` is #0A0A08 and the cell background `c.ink` is also #0A0A08, so "Max AGL" and "From people" are black on black and a pilot sees "120 m" with no label. This affects Recreational, Demo and ReOC profiles, on phone and iPad.
   - The label must be easy to read in both themes. The hot cell is dark in Day and cream (#F4F1E8) in Night. Signal yellow works on the dark cell; on the cream cell yellow is only about 1.6:1 and must not be used for text.
   - Add one clear theme colour for "accent text on an ink surface": signal yellow in Day, near-black (#0A0A08) in Night. Use it here and in item 2. Do not change the brand colours.

2. **Night: yellow text on cream.** Use the same new colour for:
   - `app/traffic.tsx`: the warning icon, the "Crewed aircraft nearby" heading and the procedure title in `traffic-action-card`. The divider `rgba(255,255,255,0.22)` is also invisible on cream.
   - `components/TrafficBar.tsx`: the warning icon.
   - Any other `c.signal` or `c.primary` text or icon on a `c.ink` surface. Search the whole app and list what you changed.

3. **Night: import and setup progress steps.** Completed steps are cream text on yellow (`app/import-manual.tsx` progress line, and the same in `app/setup-profile.tsx`). Text on a signal background must always be `c.onSignal`. This text is also 12 at Normal; make it at least 14.

4. **Settings on phones.** `<Grid cols={2}>` in `app/(tabs)/settings.tsx` now squeezes rows into two narrow columns on phones: "Agency frequenci-es" breaks mid-word, and values are cut off. Use ONE column when the content area is narrower than about 700 px, as before Phase 7, and two only on iPad or wide layouts. Check `CalculationTools` and `CoordinateCalculator` grids at XL on 375 px too. Rows that share a line should have equal height.

5. **XL text on a 375 px phone.** The Comms title breaks as "COMMUNICAT / E". Page titles must never break inside a word: shrink the title to fit its longest word. The "FREQUENCIES" segment label touches both edges; give it padding or shrink to fit.

6. **Map label at Night.** In Navigate, the small "N ↑ · WGS84" label is about 1.2:1 against its background. Give it a solid readable background in both themes.

7. **Tab bar at Night.** In the web build the bottom bar stays cream at Night with almost invisible inactive icons. Find out whether this is only a web first-load effect or also happens in the native app when the user picks Night in Settings, Display. Make the bar follow the chosen theme, and report what you found.

**Tests.** The Phase 7 contrast test compares only colours in the palette, so it could not see any of this. Add `scripts/test-phase7b.cjs` that checks the actual foreground and background each component uses in both themes: MetricCell hot and normal, Traffic card heading, title and icon, TrafficBar icon and label, progress steps in all three states, CheckRow, Badge in every tone, Seg selected and not selected, ActionButton in every style, SourceSheet and CautionBar. Text at least 4.5:1, large text and meaningful icons at least 3:1. It must fail on `472d84e`. Also test one column of settings on phones.

Run typecheck, all `test:*` scripts and the web export. To see Night and XL, load a page with those values already saved in the existing UI store key, and take screenshots of Aviate, Traffic, Comms, Settings and Import at 375 x 667 and 1180 x 820, in Day and Night, at Normal and XL. Look at each one before finishing, and confirm that every number on Aviate has a readable label. Commit, push to `main`, give the commit hash and stop.
