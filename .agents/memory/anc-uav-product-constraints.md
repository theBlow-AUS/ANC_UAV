---
name: ANC UAV product constraints
description: User-stated product scope and durable content/permission boundaries for ANC UAV.
---

The exact project/app name is **Aviate.Navigate.Communicate (ANC UAV)**. Use it in supporting documents and app identity.

**Why:** The user explicitly corrected and confirmed the name.

**How to apply:** Do not rename or rebrand it casually.

The app logo should feel **field-ready and dependable**. Reinterpret the current compass idea rather than reusing the existing icon. Depict a recognisable DJI enterprise-style drone with an Australian continent outline in the background, compass-style arrows outside the outline at the cardinal points, and “A.N.C” beneath the Great Australian Bight.

**Why:** The user explicitly selected this logo character and treatment.

**How to apply:** Preserve these choices when developing logo concepts or refining the selected mark.

The user wants iOS first, on phones and tablets in portrait and landscape; Android comes later. The product must work offline with zero product-runtime cost or callbacks to Replit services.

**Why:** These are explicit user requirements.

**How to apply:** Keep core data and tools on-device. Development preview tooling is separate from the product runtime; do not introduce a Replit backend dependency.

The app starts neutrally with three user-chosen operating sources: **Recreational** (CASA basic rules summary, default for new installs), **Demo ReOC** (read-only invented example outside saved profiles, never exported or copied into a real profile), and **My ReOC profile** (user-entered manual limits and aircraft). Do not bundle agency-specific defaults, preset aircraft, or sample radio frequencies. AVCRM is a stretch goal and the lowest priority.

**Why:** The user explicitly directed removing agency-specific defaults and preset aircraft in favour of a neutral start with Recreational, Demo ReOC, and user-entered operator profiles and agency frequencies.

**How to apply:** Start new installs on Recreational with zero profiles and zero preset aircraft; start "New profile" blank; keep Demo ReOC strictly outside saved profile/ReOC stores; preserve existing user profiles and saved frequencies without pack filtering.

The user no longer wants a dedicated QRG tab or a separate Map tab. The five-tab navigation order is **Aviate, Navigate, Comms, Tools, Settings** (Map lives inside Navigate; `/map` redirects to `/navigate` and `/airport-frequencies` redirects to `/comms`). Tools and Settings use plain list rows that open dedicated full screens with Back and no fold-outs; tool entries persist in temporary session memory across screen navigation (NOTAM and MET text stays in memory only, with Clear).

**Why:** The user asked to reduce duplication and fold-out menus so a pilot in a paddock reaches any fact, tool, or control in one or two taps.

**How to apply:** Keep five tabs, keep `PriorityRail` removed (single-line crew priority order on Aviate, Crew setting only in Settings → Display), keep each tool and Settings category on its own full screen without nested accordions, and preserve in-session tool inputs via `toolSessionStore`.

Unverified data badges, caveats, and similar notices should be compact and visually secondary while remaining readable; keep critical safety wording visible.

**Why:** The user explicitly requested smaller, less obtrusive unverified-data messaging.

**How to apply:** Prefer compact, subdued status chips and short inline summaries. Keep the essential limitation in view and place secondary detail behind an accessible disclosure.

The user requires incident FCTAF plus statewide references, normal aerodrome CTAFs and airspace frequencies, km/NM conversion, and distance/direction measurements using map taps and/or current location.

**Why:** The user called these out separately and repeatedly.

**How to apply:** Missing aviation/map data must be shown as missing, not as a clear or safe result. Never infer an incident-assigned FCTAF from location.

NOTAM and MET interpretation must run entirely on the device. Put the readers and standalone calculators/converters in Tools, immediately before Settings, rather than the operational tabs. The user approved moving all four offered calculators, including aerodrome comparison and manual coordinate distance/bearing.

**Why:** The user explicitly superseded the earlier Comms/Navigate converter placement and approved all additional tool moves.

**How to apply:** Keep pasted text and interpretation local; no remote model or server dependency. Use independent accordion sections for secondary tools/reference content; preserve entries while collapsed. Keep map-tap/GPS measurement on Map and critical operational information visible.

The user does not want ANC UAV to present or imply an emergency-services calling feature. Keep a built-in 000 call button removed, block 000 in saved/dialled custom contacts, and state that emergency calls require the device's native calling feature.

**Why:** The user explicitly said they do not want people thinking they can call emergency services from the app.

**How to apply:** Keep any other saved operational-contact functionality distinct from emergency calls. Do not add emergency call actions or descriptions of this as an emergency-service feature.

The user selected Open-Meteo's free non-commercial API for local UAV weather and explicitly accepted its terms. MET briefing interpretation must also remain entirely on device.

**Why:** The user requires free weather access and local processing, and selected this source after the non-commercial restriction and coordinate sharing were explained.

**How to apply:** Weather may send a rounded requested position directly to Open-Meteo with consent, without a Replit relay. Do not extend use of the free endpoint to commercial operators under the app's broader agency-neutral roadmap.

Aircraft distances must be user-configurable from their own operations manuals, with aircraft-row caps of four on phones and six on tablets. General reference figures and aircraft distances are saved together in custom operating profiles, including VLOS/EVLOS/BVLOS labels, with multiple versions depending on the covering ReOC. Standing agency frequencies are stored separately in `anc-uav.agency-frequencies.v1` and shown alongside job-assigned frequencies regardless of active content pack.

**Why:** New installs must not ship preset aircraft or sample limits into real profiles, while existing installs must keep every saved profile, aircraft distance, and frequency.

**How to apply:** Do not prefill real profiles with preset aircraft or restore-default figures. Keep standing agency frequencies in their own store, show job-assigned frequencies above standing ones, and never filter saved frequencies by content pack.

Account ownership is not permission for a third-party app to automate or redistribute provider data. Credential storage is device-only; provider download adapters remain gated on reviewed authorization and terms. Imported policies and general reference shorthand do not become approved operational content merely by import.

**Why:** No provider/agency data agreement or operational content approval has been established for the product.

**How to apply:** Keep imported content unverified and prevent it from granting itself trusted status. Do not claim operational or App Store approval without the corresponding review.

Manual-to-profile draft review and ReOC records have strict safety and privacy separation: missing figures in a manual-derived profile draft must start blank (never pre-filled with starter defaults), require individual review with no bulk accept, and never activate automatically; ReOC records (names, phone numbers, email addresses, CASA ARNs) stay in a separate store outside operating-profile backups and use a separate warned JSON export. Offline Word support covers `.docx` only via local XML unzip with archive caps and no macros/external links; legacy `.doc` is rejected clearly.

**Why:** Unreviewed defaults can fabricate operational limits, and personal contact/ARN records must not leak into ordinary profile backups.

**How to apply:** Keep `anc-uav.operating-profiles.v1` and `anc-uav.reoc-records.v1` separate, preserve blank-on-missing draft rules, and never introduce remote document conversion or macro/external-link execution for Word files.
