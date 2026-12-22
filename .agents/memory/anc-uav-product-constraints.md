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

The initial focus is RFS, but the product should become agency agnostic so other operators can import their own manuals, rules, and policies. AVCRM is a stretch goal and the lowest priority.

**Why:** The user explicitly stated this roadmap and priority.

**How to apply:** Keep agency/jurisdiction content separate. Preserve issuer, source, version, and rights provenance rather than treating RFS defaults as universal.

The user no longer wants a dedicated QRG tab: “Ditch the qrg tab and go with this design instead.” The current requested navigation order is Aviate, Navigate, Comms, Map, Tools, Settings.

**Why:** The user explicitly superseded the earlier dedicated-QRG-tab requirement.

**How to apply:** Preserve reference provenance and unverified-content warnings without keeping a QRG tab.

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

Aircraft distances must be user-configurable from their own operations manuals. The user specified Mini, M30T and combined Matrice 4/5T defaults, with 800 m for Matrice 4/5T, and aircraft-row caps of four on phones and six on tablets. General reference figures and aircraft distances must be saved together in custom operating profiles, including VLOS/EVLOS/BVLOS labels, with multiple versions depending on the covering ReOC.

**Why:** The user supplied these product requirements; the 800 m figure is their requested default, not independently verified manufacturer or regulatory guidance.

**How to apply:** Do not treat a default, operation-type label, ReOC label or a user-entered manual reference as operational approval. Preserve independent ReOC/manual settings, operator editing and device-size row limits when changing this feature.

Account ownership is not permission for a third-party app to automate or redistribute provider data. Credential storage is device-only; provider download adapters remain gated on reviewed authorization and terms. Imported policies and mockup QRG material do not become approved operational content merely by import.

**Why:** No provider/agency data agreement or operational content approval has been established for the product.

**How to apply:** Keep imported content unverified and prevent it from granting itself trusted status. Do not claim operational or App Store approval without the corresponding review.

Manual-to-profile draft review and ReOC records have strict safety and privacy separation: missing figures in a manual-derived profile draft must start blank (never pre-filled with starter defaults), require individual review with no bulk accept, and never activate automatically; ReOC records (names, phone numbers, email addresses, CASA ARNs) stay in a separate store outside operating-profile backups and use a separate warned JSON export. Offline Word support covers `.docx` only via local XML unzip with archive caps and no macros/external links; legacy `.doc` is rejected clearly.

**Why:** Unreviewed defaults can fabricate operational limits, and personal contact/ARN records must not leak into ordinary profile backups.

**How to apply:** Keep `anc-uav.operating-profiles.v1` and `anc-uav.reoc-records.v1` separate, preserve blank-on-missing draft rules, and never introduce remote document conversion or macro/external-link execution for Word files.
