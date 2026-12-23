# Aviate.Navigate.Communicate (ANC UAV)

Offline-first iOS RPAS/UAV field-reference mobile app built with Expo, React Native, TypeScript, and Expo Router in a pnpm monorepo.

## Run & Operate

- `pnpm --filter @workspace/anc-uav run dev` — run the Expo dev server (managed by workflow `artifacts/anc-uav: expo`)
- `pnpm run typecheck` — full TypeScript check across all workspace packages
- `pnpm --filter @workspace/anc-uav run test:phase7` — run Phase 7 verification tests (21 `test:*` scripts live in `artifacts/anc-uav/package.json`)
- `pnpm --filter @workspace/api-server run dev` — separate workspace API artifact (not used by ANC UAV at runtime)

## Stack

- pnpm workspaces, Node.js 24, TypeScript
- Mobile app (`artifacts/anc-uav`): Expo SDK 58, React Native 0.88, Expo Router, AsyncStorage, expo-secure-store, expo-location, MapLibre (`@maplibre/maplibre-react-native`), fflate (local `.docx`/PDF extraction)

## Where things live

- `artifacts/anc-uav/app/(tabs)/` — Five main tabs: Aviate (`index.tsx`), Navigate (`navigate.tsx`), Comms (`comms.tsx`), Tools (`tools.tsx`), Settings (`settings.tsx`), with bottom bar on phone and left side rail on iPad (`_layout.tsx`)
- `artifacts/anc-uav/app/` — Pushed stack routes (guided manual import, step-by-step ReOC setup, Traffic, ReOC details, Privacy, tools, settings) using shared fixed top-left `FixedBackBar`
- `artifacts/anc-uav/components/` — Shared UI kit (`FieldKit.tsx` including `Screen`, `FixedBackBar`, `CheckRow`), `FirstUseIntro.tsx` (5-card welcome overlay), `SourceSheet.tsx`, `UavWeather.tsx`, map/manual review components
- `artifacts/anc-uav/lib/` — Offline stores (`ui-store.ts`, `profile-store.ts`, `reoc-store.ts`, `flight-procedures.ts`, `agency-frequencies.ts`, `guided-import-store.ts`), manual extraction (`manual-suggestions.ts`, `manual-profile-candidates.ts`, `manual-reoc-extractor.ts`), local date helper (`local-date.ts`), weather/NOTAM/MET decoders
- `Privacy/Privacy-Policy.md` & `Support/ANC-UAV-Support-Guide.md` — Public privacy policy and support guide
- `docs/` — Phase specification records

## Architecture decisions

- **Offline-first, zero runtime Replit calls:** All core screens, profiles, ReOC records, agency frequencies, and manual analysis work offline on device. Direct third-party requests (Open-Meteo weather, map tiles, OurAirports GitHub CSVs, OpenAIP exports/API) occur only after explicit user actions.
- **No silent activation or bulk accept:** Saving a profile, draft, or manual import never activates it automatically. Confirmed procedures confirm manual wording match only, never regulatory approval.
- **Read-blocked write protection:** Unreadable or corrupted storage blocks writes and preserves raw device data until recovery.
- **Provider Access disabled:** General Airservices/NAIPS credential UI stays off while preserving any existing device Keychain entries untouched. `000` is blocked from operational contacts.
- **Separate ReOC personal records:** Key people, contacts, and CASA ARNs stay separate from ordinary profile backups and use a separate warned JSON export.
