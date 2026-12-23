# Aviate.Navigate.Communicate (ANC UAV)

## Support and user guide

**For:** The iOS-first RPAS/UAV reference app

**Last updated:** 23 December 2026

**Support:** [support@ignisse.app](mailto:support@ignisse.app)

**Privacy Policy:** [Privacy/Privacy-Policy.md](../Privacy/Privacy-Policy.md)

**Public support page:** https://github.com/theBlow-AUS/ANC_UAV/blob/main/Support/ANC-UAV-Support-Guide.md

**Public privacy policy:** https://github.com/theBlow-AUS/ANC_UAV/blob/main/Privacy/Privacy-Policy.md

> ANC UAV is an offline-first reference tool, not an aviation authority, approved flight-planning system, or substitute for your current operations manual, official aeronautical information, or agency procedures. Verify operational limits and frequencies before use.

## 1. First steps

1. On first launch, a 5-card **Welcome** intro lets you choose how you fly (**For fun**, **For work, no ReOC**, or **Under a ReOC**), shows where **Aviate**, **TRAFFIC**, **Navigate**, **Comms**, and **Tools** live, and offers **Import a manual**, **Set up my own ReOC profile**, **Look at the demo**, or **Start using the app**. You can tap **Skip** on any card to go straight to **Aviate**.
2. Open **Settings → Display** to choose your display mode (**Auto**, **Day**, or **Night**), text size (**Normal**, **Large**, or **XL**), default distance unit (**km** or **NM**), and **Solo** or **Multi-Crew** priority order.
3. Open **Settings → Profiles and ReOC** to import an operations manual, set up a ReOC profile step by step, or create a blank profile. New installs start neutrally on **Recreational** (CASA basic rules summary) with no starter profile or preset aircraft.
4. Use the five tabs at the bottom of the screen (or the left side rail on iPad):

| Tab | What it is for |
| --- | --- |
| **Aviate** | Operating source bar (Recreational, Demo ReOC, or My ReOC profile), active height/distance limits, aircraft distances, optional local UAV weather, and a one-tap **TRAFFIC** button. |
| **Navigate** | Interactive tap-to-measure reference map, shared position (GPS, map tap, or manual coordinates), downloadable map layers, optional OpenAIP overlay, and navigation references. |
| **Comms** | Radio scripts, standing agency frequencies, separate incident/statewide FCTAF assignments, community airport frequencies, and spatial lookup. |
| **Tools** | Plain list opening dedicated full-screen tools: NOTAM and MET plain-English readers, Distance & bearing (with km/NM converter), Aerodrome distance, Wind check, Quick reference, Checklists, and Documents. |
| **Settings** | Plain list opening dedicated screens: How I fly, Profiles and ReOC, Agency frequencies, Contacts, Display, Data and storage, Privacy and about, and Replay welcome intro. |

Every pushed screen uses the same fixed **Back** button at the top left (and **TRAFFIC** also keeps its fixed **Close** button at the bottom).

## 2. Quick tasks

### Import an operations manual

1. Open **Settings → Profiles and ReOC → Import operations manual** (or tap **Import a manual** on card 4 of the welcome intro).
2. Tick **I am permitted to keep this copy on this device**, then tap **Choose manual file** and pick a PDF, Word (`.docx`), Markdown, or plain-text file (legacy `.doc` is rejected; save it as `.docx` or PDF first).
3. Manuals over 200 pages can be read on the device in user-chosen page parts (up to 200 pages per part).
4. Choose what the document is (**My operator's manual**, another operator's manual, template, or guidance/report). Only **My operator's manual** can fill a profile, ReOC record, agency frequencies, or procedures.
5. Tap **Next** in the fixed bottom bar to review the four limits and aircraft distances one by one, then review key people, contacts (`000` blocked), standing agency frequencies, CASA approvals, requirements, and procedures using the checkboxes. There is no bulk accept.
6. Tap **Save** in the fixed bottom bar. Saving never activates a profile automatically; tap **Use this profile** on the summary step or in **Settings → Profiles and ReOC** when ready.

### Set up your own ReOC profile

1. Open **Settings → Profiles and ReOC → Set up step by step** (or **New profile** for a single form).
2. Enter your operator/ReOC label, profile name, version label, and operation type (**VLOS**, **EVLOS**, **BVLOS**, or **Custom**).
3. Enter the four required limits from your manual (max height AGL in metres, minimum distance from people in metres, crewed vertical separation in feet, and crewed horizontal separation in metres).
4. Optionally add aircraft distances, manual title/date, operational contacts (`000` blocked), standing agency frequencies, and manual procedures.
5. Tap **Save** in the fixed bottom bar, then tap **Use this profile** when you want Aviate, Comms, and Traffic to use it.

### Add standing agency frequencies

1. Open **Settings → Agency frequencies** (or **Comms → Agency frequencies**).
2. Enter the frequency or channel name, pick one of the 8 frequency types, enter the frequency (MHz) or channel, and add an optional note on when to use it.
3. Choose whether it applies to all profiles or the active operator, then tap **Save**.

### Look at the Demo ReOC

1. Tap the **SOURCE** bar at the top of **Aviate**, choose **Demo ReOC (not for flight)**, and tap **Confirm switch** (or tap **Look at the demo** on card 5 of the welcome intro).
2. Demo screens display an invented example operator clearly marked **DEMO — NOT FOR FLIGHT**. Demo figures are read-only and never enter a real profile or backup.

### Replay the welcome intro

- Open **Settings → Replay welcome intro**, or **Settings → Privacy and about → Replay welcome intro**.
- Replaying the 5-card guide does not change your operating source, profiles, or saved data.

## 3. Location and local weather

### One-time GPS measurement

When you choose a **Use GPS** action in **Navigate** or **Tools**, ANC UAV asks for foreground location permission if needed and requests a one-time fix. It does not track you continuously or request background location. Map taps and manual coordinate entry are alternatives where supported.

Coordinates used for nearby lookups are evaluated locally against datasets installed on the device. A nearby airport is a distance result, not proof that its frequency applies at your position. The GPS fix is not sent to ANC UAV.

### Local UAV weather

On **Aviate → Local UAV weather** (or **Weather**):

1. Tick **Allow Open-Meteo non-commercial forecast requests**.
2. Tap **Refresh forecast (non-commercial)** when you are ready to request a forecast.
3. Check the retrieval time, requested area, forecast age, and limitations. The forecast shows supported 10 m, 80 m, and 120 m wind fields when supplied.
4. Tap **Clear saved weather** to remove the saved forecast and consent.

The request rounds the location to three decimal places (`0.001°`, ~110 m) and sends that point directly to `api.open-meteo.com`. No weather is fetched on launch or in the background. The last successful forecast is cached locally for offline reference; an old forecast is not a live reading. Open-Meteo's free endpoint is **non-commercial only**. Do not use that endpoint for commercial operations.

The result is model output, not an on-site observation or approved aviation forecast. It does not certify weather suitability for flight or replace official warnings, aviation weather, your aircraft limits, or local observation.

## 4. Navigate, measurements and offline maps

### Measure two points

1. Open **Navigate**.
2. Use the map controls to set point A and point B (by tapping the map, using a one-time GPS fix, or entering coordinates).
3. Read the displayed distance (km and NM) and initial true bearing.

The line between the points is a visual connector, not a flight route. It does not include terrain, obstacles, airspace clearance, or operational suitability.

### Download offline map areas

Offline tile downloads require a supported native iOS build with the MapLibre native renderer. Browser preview and Expo Go do not provide native tile downloads.

1. Open **Navigate → Offline maps & layers**.
2. Select one layer:
   - **OpenStreetMap** — OpenFreeMap vector tiles with OpenMapTiles/OpenStreetMap attribution.
   - **Topographic** — Geoscience Australia 1:250,000 map layer.
   - **Satellite** — dated NASA VIIRS browse imagery (maximum zoom 9).
3. Choose **Current map view**, **Preset region**, or **Enter coordinates**.
4. Choose the maximum detail zoom, check the estimated tile count and size, then tap **Download offline map**.
5. Pause, resume, refresh, or delete a saved map from **Saved offline maps**.

Map layers are reference material, not official aviation charts.

### OpenAIP reference

In **Navigate → OpenAIP reference (AU)**:

- **Check versions** checks the public Australian export listing on `storage.openaip.net`.
- **Download AU data** downloads and validates public airport/airspace exports. No API key is required for public files.
- Toggle the overlay to show or hide downloaded records; search or tap records for source details.
- To fetch an API detail for a selected record, enter your own OpenAIP key in the personal-key section (native build with device authentication enrolled) and explicitly choose fetch/refresh.
- **Remove key** removes only the key; **Remove downloaded data** removes only the downloaded snapshot and cached API details.

OpenAIP is a partial, uncertified secondary reference. Point lookup is two-dimensional and does not filter by altitude, time, or NOTAMs.

## 5. Profiles, ReOC records and backups

- Create a separate profile for each operator/ReOC in **Settings → Profiles and ReOC**.
- Only **one profile version is active across the app at a time**. Saving or duplicating a version never activates it automatically; tap **Use version** beside the version you intend to use.
- Deleting the active version clears the selection so Aviate shows "No profile in use. Choose one." without silently activating another.
- **ReOC details** stores organisation identity, key people, CASA approval instruments, and operator contacts separately from operating profiles.
- **Export profiles backup** and **Import profiles from Files** in **Settings → Profiles and ReOC** use **unencrypted JSON** (profiles, aircraft, and standing agency frequencies; ReOC personal names, phone numbers, and ARNs are excluded). ReOC records have their own separate warned JSON export.

## 6. Communications, Library and Tools

- **Comms** separates job-assigned incident frequencies, standing agency frequencies, sample/confirmed radio scripts, community airport frequencies, and installed area frequency records. The app never infers an FCTAF from GPS and cannot place `000` calls.
- **Settings → Data and storage → Packs and library** manages imported manuals, local packs, and authorised reference snapshots. **Remove local file** deletes a manual and its search index while keeping separately saved reviewed packs until removed individually.
- **Tools** opens dedicated full-screen local tools: **NOTAM · plain English**, **MET briefing · plain English**, **Distance & bearing** (including km/NM conversion), **Aerodrome distance**, **Wind check**, **Quick reference**, **Checklists**, and **Documents**. NOTAM and MET text stays in temporary app memory until you tap **Clear text**.
- **Settings → Contacts** manages user-entered operational contacts (`000` is blocked). Tapping a contact uses your device's dialer.

## 7. Troubleshooting

### GPS is unavailable or permission was denied

- Check iOS **Settings → Privacy & Security → Location Services** and allow ANC UAV while using the app.
- Return to the feature and tap its GPS action again. If permission was permanently denied, tap **Open device Settings** where shown.
- Manual coordinate entry and map taps remain available where supported.

### Weather is not loading

- Tick **Allow Open-Meteo non-commercial forecast requests**, then tap **Refresh forecast (non-commercial)**.
- Check internet access and location permission. Saved forecasts are not refreshed automatically.
- Do not use the free Open-Meteo endpoint for commercial operations. Use **Clear saved weather** to remove the cached forecast and consent.

### Offline map download or OpenAIP problem

- Use the installed native iOS app build (not browser preview or Expo Go) for MapLibre tile downloads and Keychain-protected OpenAIP keys.
- Check internet access, free device storage, and area bounds / zoom limits.
- Never email an OpenAIP key to support.

### Profile does not appear on Aviate

- Open **Settings → Profiles and ReOC**, confirm the version was saved, and tap **Use version**.
- Confirm the **SOURCE** bar on Aviate is set to **My ReOC profile** (not Recreational or Demo).
- If saved profiles report a read error, tap **Reload saved profiles** rather than deleting data.

## 8. Contact support safely

Email **[support@ignisse.app](mailto:support@ignisse.app)** with your app version, device model, iOS version, the tab/screen used, and what happened. Remove or cover precise coordinates, contact numbers, ReOC personal details, API keys, and licensed manuals before sharing screenshots. Support email is not an emergency channel.
