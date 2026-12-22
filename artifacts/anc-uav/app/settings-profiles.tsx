import { router, useLocalSearchParams } from 'expo-router';
import { ActionButton, Panel, Screen } from '@/components/FieldKit';
import { ProceduresManager } from '@/components/ProceduresManager';
import { ProfileManager } from '@/components/ProfileManager';
import { DemoBanner } from '@/components/SourceChooser';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { findLinkedReocRecord } from '@/lib/reoc-records';
import { useReocRecords } from '@/lib/reoc-store';

export default function SettingsProfilesScreen() {
  const { createProfile } = useLocalSearchParams<{ createProfile?: string }>();
  const { doc } = useProfiles();
  const reocState = useReocRecords();
  const active = findVersion(doc, doc?.activeVersionId ?? null);
  const linkedReoc = findLinkedReocRecord(reocState.doc, active?.profile.reoc);

  return (
    <Screen title="Profiles and ReOC" eyebrow="Settings" back subtitle="Saved profiles, manual procedures, ReOC details, backup and import.">
      <DemoBanner />
      {linkedReoc ? (
        <Panel>
          <ActionButton
            secondary
            icon="file-text"
            label={`Open ReOC details (${linkedReoc.linkedReocLabel})`}
            onPress={() => router.push({ pathname: '/reoc-details', params: { reoc: linkedReoc.linkedReocLabel } })}
            testID="open-linked-reoc-details"
          />
        </Panel>
      ) : null}
      <ProfileManager alwaysOpen startNewTrigger={createProfile === '1'} />
      <ProceduresManager />
    </Screen>
  );
}
