import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { Callout, Grid, Screen } from '@/components/FieldKit';
import { ListRow } from '@/components/ListRow';
import { DemoBanner, useEffectiveOperatingSource } from '@/components/SourceChooser';
import { useAppData } from '@/context/AppDataContext';
import { useUi } from '@/hooks/useUi';
import { setUi } from '@/lib/ui-store';
import { useAgencyFrequencies } from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { findLinkedReocRecord } from '@/lib/reoc-records';
import { useReocRecords } from '@/lib/reoc-store';
import { cleanDialString, isEmergencyDialString } from '@/lib/ui-store';

export default function SettingsScreen() {
  const ui = useUi();
  const { createProfile } = useLocalSearchParams<{ createProfile?: string }>();
  const { activePack, packs, localDocuments, storageError } = useAppData();
  const profilesState = useProfiles();
  const reocState = useReocRecords();
  const { entries: agencyFrequencies } = useAgencyFrequencies();
  const { source } = useEffectiveOperatingSource();

  useEffect(() => {
    if (createProfile === '1') {
      router.setParams({ createProfile: undefined });
      router.push({ pathname: '/settings-profiles', params: { createProfile: '1' } });
    }
  }, [createProfile]);

  const activeProfile = findVersion(profilesState.doc, profilesState.doc?.activeVersionId ?? null);
  const activeReoc = findLinkedReocRecord(reocState.doc, activeProfile?.profile.reoc);
  const activeOperatorContacts = (activeReoc?.contacts ?? []).filter(
    (contact) =>
      contact.number !== 'Number not found' &&
      !isEmergencyDialString(contact.number) &&
      cleanDialString(contact.number) !== null,
  );
  const totalContacts = activeOperatorContacts.length + ui.contacts.length;
  const profileCount = profilesState.doc?.profiles.length ?? 0;

  const sourceLabel =
    source === 'recreational'
      ? 'Recreational (CASA basic rules)'
      : source === 'demo'
        ? 'Demo ReOC (not for flight)'
        : activeProfile
          ? `My ReOC · ${activeProfile.profile.reoc}`
          : 'My ReOC · none selected';

  const profilesValue = activeProfile
    ? `${activeProfile.profile.reoc} · ${activeProfile.profile.name} v${activeProfile.version.label} (${profileCount} saved)`
    : profileCount === 0
      ? 'No profiles saved'
      : `None in use · ${profileCount} saved`;

  const displayValue = `${ui.theme} · text ${ui.text === 1 ? 'Normal' : ui.text === 1.15 ? 'Large' : 'XL'} · ${ui.unit === 'nm' ? 'NM' : 'km'} · ${ui.crew === 'solo' ? 'Solo' : 'Multi-crew'}`;

  return (
    <Screen eyebrow="Device preferences and data" title="Settings">
      <DemoBanner />
      {ui.storageError ? <Callout title="Preferences storage" tone="danger">{ui.storageError}</Callout> : null}
      {storageError ? <Callout title="App data storage" tone="danger">{storageError}</Callout> : null}
      <Callout title="Emergency calls">
        ANC UAV does not place emergency calls. Use your device’s native emergency-calling feature; saved contacts are for operational calls only.
      </Callout>

      <Grid cols={2} minContentWidth={700}>
        <ListRow
          title="How I fly"
          value={`${sourceLabel}${ui.hideDemo ? ' · Demo hidden' : ''}`}
          icon="compass"
          testID="settings-row-how-i-fly"
          onPress={() => router.push('/settings-how-i-fly')}
        />
        <ListRow
          title="Profiles and ReOC"
          value={profilesValue}
          icon="user"
          testID="settings-row-profiles"
          onPress={() => router.push('/settings-profiles')}
        />
        <ListRow
          title="Agency frequencies"
          value={`${agencyFrequencies.length} standing ${agencyFrequencies.length === 1 ? 'frequency' : 'frequencies'} saved`}
          icon="radio"
          testID="settings-row-agency-frequencies"
          onPress={() => router.push('/agency-frequencies')}
        />
        <ListRow
          title="Contacts"
          value={`${totalContacts} operational ${totalContacts === 1 ? 'contact' : 'contacts'} · 000 blocked`}
          icon="phone"
          testID="settings-row-contacts"
          onPress={() => router.push('/settings-contacts')}
        />
        <ListRow
          title="Display"
          value={displayValue}
          icon="sun"
          testID="settings-row-display"
          onPress={() => router.push('/settings-display')}
        />
        <ListRow
          title="Data and storage"
          value={`${activePack.name} · ${packs.length} ${packs.length === 1 ? 'pack' : 'packs'} · ${localDocuments.length} ${localDocuments.length === 1 ? 'document' : 'documents'}`}
          icon="database"
          testID="settings-row-data"
          onPress={() => router.push('/settings-data')}
        />
        <ListRow
          title="Privacy and about"
          value="Offline first · no account, telemetry, or Replit calls"
          icon="shield"
          testID="settings-row-privacy"
          onPress={() => router.push('/privacy')}
        />
        <ListRow
          title="Replay welcome intro"
          value="Show the 5-card quick guide again"
          icon="help-circle"
          testID="settings-row-replay-intro"
          onPress={() => setUi({ introSeen: false })}
        />
      </Grid>
    </Screen>
  );
}
