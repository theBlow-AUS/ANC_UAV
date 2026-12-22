# Aviate.Navigate.Communicate (ANC UAV) operating profiles

## Operator reference, not approval

Profiles store operator-entered reference figures. A ReOC/operator label, operation type, manual note, effective-date note or version label is an unverified declaration. The app does not check a ReOC, approve a manual, determine airspace applicability, establish VLOS, or authorise VLOS/EVLOS/BVLOS operations.

## Neutral start, sources, and blank new profiles

New installs start on **Recreational** (CASA basic rules summary) with **no starter profile and no preset aircraft**. **New profile** always starts blank. **Restore defaults** has been removed so sample figures are never written into a real profile.

Three user-chosen operating sources are available on Aviate and in Settings:
- **Recreational**: shows the offline CASA basic rules summary and never suggests transmitting on aviation VHF radio.
- **Demo ReOC**: shows a read-only invented example ("Example Drone Services (demo)") with a persistent "DEMO: not for flight" banner. Kept outside saved profiles so it is never exported, backed up, edited, or copied into a real profile.
- **My ReOC profile**: shows the saved profile version the user activated. If the chosen profile is deleted or cannot load, Aviate shows "No profile in use. Choose one." and no limits.

Existing installs keep every saved profile and aircraft distance. If an existing install still has the untouched legacy starter active ("Unassigned operator / ReOC"), the app switches to Recreational and displays a one-time notice ("Your starter figures are saved in Profiles. Give them an operator name to use them."). If the user renamed the operator, it stays in use.

All numeric fields use their displayed fixed units and allow positive decimals up to 100,000; this is a storage/input bound, not a legal limit.

## Saved sets and versions

- Settings manages profiles grouped by operator/ReOC. A profile has a name and separately saved versions. A version contains its operation type, manual/effective notes, all four limits and the complete aircraft list.
- A new profile starts blank (or copies an existing user-saved version when duplicating). A new version copies its source version but has independent values; editing it does not update older versions.
- ReOC and profile name describe the whole profile, so editing those fields renames or moves all its versions. Version labels must be unique within a profile. The same profile name can exist under different ReOCs.
- Creating or duplicating a version does not activate it. Use an explicit selection to change the complete active set; Aviate identifies that saved selection.
- Aircraft edits within a profile form are drafts until the whole profile version is saved. Cancel leaves the saved set unchanged.
- Removing the active version or its profile clears the selection. The app does not silently choose another version, the latest version, Recreational, or Demo ReOC.

## Storage and migration

Profiles, selection and all limits/aircraft are held together in one versioned AsyncStorage document (`anc-uav.operating-profiles.v1`), independently of display/contact/source preferences (`anc-uav.ui.v1`), standing agency frequencies (`anc-uav.agency-frequencies.v1`), agency content packs, job-assigned frequencies and credentials. Writes are queued and the UI only receives a new saved set after the storage write succeeds. A stale edit is rejected rather than overwriting a newer saved revision.

The first load reads the previous legacy aircraft key only if no profile document exists. On a brand-new install (no profile document and no legacy aircraft key), the store starts with an empty profiles list and no active selection. If a valid legacy aircraft list exists, it is preserved in a migrated profile without deleting or overwriting the legacy key. If reads, validation, migration or the first save fail, editing is blocked and a reload control is shown.

These records are ordinary local preferences, **not encrypted credential-vault entries**. They are not transmitted to Replit or an app server; no account, subscription or runtime service is needed. Do not place passwords in profile fields. Operating-system backups may include this data; backup exclusion and physical-device restore behaviour have not been verified. There is no cloud recovery or synchronisation.

## Backup export and import

Settings can export all saved profiles and standing agency frequencies as a local JSON file (format version 2) through the system share sheet (Save to Files, AirDrop, etc.) and import format version 1 or version 2 files chosen with the Files picker. Demo ReOC is never exported. ReOC records (names, phone numbers, ARNs), vault credentials, display/contact preferences and job-assigned frequencies remain excluded, and backups are **unencrypted**. Unknown fields are rejected rather than ignored.

Import validates the whole file, then shows a preview before anything is saved: new profiles, new versions, identical versions and conflicts (same ReOC + profile name + version label with different content). Profiles are matched by normalised ReOC and name, versions by label; imported records get new IDs, so separate ReOCs and versions stay separate. Conflicts keep the saved version unless you choose replacement per version. Importing never changes the version in use unless you separately choose one in the preview. Cancelling, a stale preview (saved profiles changed meanwhile), an invalid file or a failed write leaves saved data and selection unchanged. Imported labels are unverified declarations, never approval.

## Manual-to-profile draft pre-fill and ReOC record separation

- **Draft pre-fill rules:** After saving a manual-analysis review, users can open a profile draft review from that manual. Every extracted limit and aircraft distance requires human review (no bulk accept), missing limits start blank rather than pre-filling starter defaults (`120 m`, `30 m`, `500 ft`, `1,500 m`), conflicting figures are shown together without pre-selecting either, OCR-derived figures are always marked for verification, and saving through the profile form never activates the new version automatically.
- **Separate ReOC records (`anc-uav.reoc-records.v1`):** Organisation identity, key personnel, CASA approval instruments, operation/condition requirements, and operator contacts live in a separate AsyncStorage document linked by operator/ReOC label. Existing operating profiles continue working with or without a ReOC record. Personal names, phone numbers, email addresses, and CASA ARNs are excluded from ordinary operating-profile backups (`exportProfiles`) and use a separate warned JSON export (`exportReocRecords`).

## Verification

`pnpm --filter @workspace/anc-uav run test:profiles` covers export/import round trips, import validation, conflicts, activation and failure retention, plus exact defaults, migration, corrupt/failed storage, independent ReOCs and versions, explicit activation, stale edits, complete-set persistence, deletion, scoped reset and validation. Existing aircraft tests cover responsive row caps. Browser checks do not replace physical iPhone/iPad tests of keyboards, rotation, Dynamic Type, operating-system termination, storage exhaustion or backup/restore.

The attempted automated browser lifecycle check could not reach ANC UAV because the private development preview required a Replit login. It made no profile changes. The interactive create/edit/switch/delete flow therefore still needs browser or device verification; passing storage-model tests and static previews are not a substitute for that check.

The iOS Files picker and share sheet (Save to Files, AirDrop, cancelling the sheet) use standard system APIs but have not been exercised on a physical iPhone/iPad; verify that on device.

The device and browser verification checklist and its (currently unrun) status are in `docs/PROFILE_DEVICE_VERIFICATION.md`.
