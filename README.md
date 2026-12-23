# Aviate.Navigate.Communicate (ANC UAV)

**UAV field reference · offline first**

ANC UAV is an iOS-first field-reference app for RPAS/UAV operators and recreational flyers. New installs start with a 5-card welcome intro and default neutrally to Recreational mode (CASA basic rules summary), with an optional read-only Demo ReOC example ("Example Drone Services (demo)"), guided offline manual import (including manuals over 200 pages read in user-chosen parts), standing agency frequencies, and operator-managed ReOC profiles and records stored locally on device.

> **Project status:** This is a prototype, not an approved aviation application,
> certified charting or flight-planning system, source of flight clearance, or
> substitute for current official information and an operator's approved
> procedures. A missing result never means airspace is clear.

## What the app contains

The main app is under [`artifacts/anc-uav`](artifacts/anc-uav). It is built with
Expo, React Native, TypeScript, and Expo Router. It is designed for phones and
tablets in portrait and landscape; iOS is the first target and Android is a
later target.

The primary sections are:

| Section | Purpose |
| --- | --- |
| **Aviate** | Source chooser (Recreational CASA basics, Demo ReOC, or My ReOC profile), active limits, aircraft distances, recorded frequencies, and local UAV weather. |
| **Navigate** | Offline reference map, shared position (GPS/map/typed with 10-minute age indicator), point-to-point distance/bearing, nearby aerodromes, and map layers. |
| **Comms** | Job-assigned frequencies, standing agency frequencies, sample radio scripts, community airport frequency lookup, and installed area frequency records. |
| **Tools** | Plain list opening full-screen tools (entries kept during the session): NOTAM & MET plain-English readers, Distance & bearing (with km/NM converter), Aerodrome distance, Wind check, Quick reference, Checklists, and Documents. |
| **Settings** | Plain list opening dedicated screens: How I fly, Profiles and ReOC, Agency frequencies, Contacts, Display, Data and storage, Privacy and about, and Replay welcome intro. |

Profiles hold operator-entered values and references to an operator or ReOC,
manual version, and operation type such as VLOS, EVLOS, or BVLOS. New installs
start on Recreational with no starter profile or preset aircraft. Profiles are
user-managed records: the app does not validate an operator's authority or
approve the figures.

## Offline behavior and network requests

Core calculations, profile data, imported files, and saved map/reference data
are stored on the device. The app has no ANC UAV account service or product
backend, and its product runtime does not call Replit services. The Replit
preview workflow is development tooling, not part of the app's runtime data
path.

Some optional features need an internet connection and contact their providers
directly from the device:

- **Map tiles:** the selected map host receives requests for viewed or
  downloaded areas. Offline viewing is available only for tiles already saved
  on the device.
- **OpenAIP:** public Australian reference exports can be checked and
  downloaded by an explicit user action. An optional personal OpenAIP key is
  used only for an explicitly requested detail refresh on a supported native
  build. No shared project/developer key is bundled.
- **Weather:** after separate consent and an explicit GPS-weather request, a
  rounded location is sent directly to Open-Meteo. The free endpoint is
  non-commercial; do not use it for commercial operations.

No location is sent to ANC UAV. The app does not make launch or background
weather or OpenAIP requests. Provider terms, data use, and map attribution still
apply. See the [privacy policy](Privacy/Privacy-Policy.md) for the detailed data
flows.

## Aviation data and safety limits

- Community aerodrome/frequency data and OpenAIP are secondary references with
  incomplete or unknown coverage and currency. Airport proximity alone does
  not determine an applicable CTAF or service.
- OpenAIP is not a certified primary navigation or flight-planning source.
  Frequencies and rules must be confirmed against current official documents.
- NOTAM and MET tools are limited, deterministic, on-device reading aids. They
  do not retrieve or verify current notices or briefings, and unsupported
  material may remain uninterpreted.
- Open-Meteo output is model weather, not an on-site observation or approved
  aviation briefing.
- The app does not allocate an incident FCTAF, infer one from GPS, determine
  flight clearance, or provide an in-app emergency call. It cannot call 000;
  use the device's native emergency-calling feature.
- General Airservices/NAIPS provider access and credential capture are
  disabled. CASA/myID and AVCRM are not connected. Do not add provider
  automation or redistribute source data without reviewing the relevant
  permissions and terms.

These limits are intentional. Preserve source, issuer, version, rights, and
currency information when changing data flows or content packs. Review the
[release and privacy notes](artifacts/anc-uav/APP_STORE_PRIVACY_AND_COMPLIANCE.md)
before making claims about approval, accuracy, privacy, or store compliance.

## Repository layout

```text
artifacts/anc-uav/        Expo mobile app, app-specific docs, and tests
artifacts/api-server/     Separate workspace API artifact; not an ANC UAV runtime dependency
artifacts/mockup-sandbox/ Component preview and design sandbox
Privacy/                  Public privacy policy
Support/                  User and support guide
lib/                      Shared workspace libraries
scripts/                  Workspace scripts
```

Useful app documentation:

- [Support and user guide](Support/ANC-UAV-Support-Guide.md)
- [Privacy policy](Privacy/Privacy-Policy.md)
- [First TestFlight beta notes and field requirements](artifacts/anc-uav/TESTFLIGHT_BETA_FIELD_REQUIREMENTS.md)
- [Operating profiles](artifacts/anc-uav/OPERATING_PROFILES.md)
- [Offline maps](artifacts/anc-uav/OFFLINE_MAPS.md)
- [Weather and MET limits](artifacts/anc-uav/WEATHER_AND_MET.md)
- [Provider permission review](artifacts/anc-uav/PROVIDER_PERMISSION_REVIEW.md)
- [Navigation data notes](artifacts/anc-uav/content-packs/NAVIGATION_PACKS.md)
- [Community aviation data](artifacts/anc-uav/content-packs/COMMUNITY_AVIATION.md)
- [OpenAIP downloads, licensing, and personal keys](artifacts/anc-uav/content-packs/OPENAIP_DOWNLOADS.md)
- [Authorized local reference snapshots](artifacts/anc-uav/content-packs/REFERENCE_SNAPSHOTS.md)

The privacy policy and release notes are drafts, not legal advice or proof of
App Store/Google Play approval. Confirm the publisher details and review the
final build and current store requirements before release. Code, artwork,
third-party libraries, map tiles, and aviation data may have different
licences; check the source-specific terms before reuse or redistribution.

## Development

Use **pnpm** for this workspace. From the repository root:

```sh
pnpm install
```

In Replit, start the configured `artifacts/anc-uav: expo` workflow. For a
standalone Expo development server, run:

```sh
pnpm --filter @workspace/anc-uav exec expo start
```

Some features require native modules and device-protected storage. Use a
supported native development build to validate MapLibre offline maps and
biometric-protected OpenAIP key flows; the browser preview and Expo Go do not
provide those native behaviors.

### Checks

```sh
pnpm --filter @workspace/anc-uav typecheck
pnpm --filter @workspace/anc-uav test:navigation
pnpm --filter @workspace/anc-uav test:openaip
pnpm --filter @workspace/anc-uav test:references
pnpm --filter @workspace/anc-uav test:provider-access
pnpm --filter @workspace/anc-uav test:profiles
pnpm --filter @workspace/anc-uav test:map-tiles
pnpm --filter @workspace/anc-uav test:tools
```

Additional focused test scripts are listed in
[`artifacts/anc-uav/package.json`](artifacts/anc-uav/package.json). Tests and
synthetic fixtures do not establish aviation accuracy, provider permission,
native-device security, or operational approval.

## Contribution principles

- Keep offline calculations and user content on device; do not add a Replit
  backend, telemetry, or a shared provider credential to the product runtime.
- Use explicit user actions for provider requests. Preserve existing consent,
  permission, deletion, and offline failure behavior.
- Keep missing, stale, partial, community-sourced, and operator-entered data
  distinguishable. Never infer a safe or clear result from absent data.
- Do not treat an imported manual, an API response, a dataset licence, or a
  profile label as aviation approval.
- Use synthetic credentials in tests. Never commit API keys, tokens, or
  personal provider credentials.
