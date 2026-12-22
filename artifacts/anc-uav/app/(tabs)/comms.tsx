import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { PriorityRail } from '@/components/PriorityRail';
import { RadioScripts } from '@/components/RadioScripts';
import { FrequencyLookup } from '@/components/FrequencyLookup';
import { CommunityFrequencies } from '@/components/CommunityFrequencies';
import { Accordion } from '@/components/Accordion';
import { AgencyFrequenciesManager } from '@/components/AgencyFrequenciesManager';
import { DemoBanner, useEffectiveOperatingSource } from '@/components/SourceChooser';
import { CASA_BASICS } from '@/data/casa-basics';
import { DEMO_BANNER_TEXT, DEMO_FREQUENCY_EXAMPLES } from '@/data/demo-reoc';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useNavigation } from '@/context/NavigationContext';
import {
  ALL_PROFILES_SCOPE,
  agencyFrequencyDraftFromAssignment,
  agencyFrequencyStore,
} from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

export default function CommunicationsScreen() {
  const colors = useColors();
  const { packs } = useNavigation();
  const importedOtherRecords = packs.reduce((n, p) => n + p.frequencies.filter(f => f.service !== 'CTAF').length, 0);
  const { activePack, incidentFrequencies, removeIncidentFrequency } = useAppData();
  const { doc } = useProfiles();
  const { source } = useEffectiveOperatingSource();
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const activeOperator = source === 'reoc' ? findVersion(doc, doc?.activeVersionId ?? null)?.profile.reoc ?? null : null;

  return (
    <Screen
      eyebrow={`${activePack.jurisdiction.region} · ${activePack.name}`}
      title="Communicate"
      subtitle="Assigned job frequencies appear above standing agency frequencies."
    >
      <DemoBanner />
      <Callout title="Verify before transmitting">
        {source === 'recreational'
          ? CASA_BASICS.recreationalRadioNote
          : 'Community airport frequency records (OurAirports, public domain) are unverified, with unknown effective dates. Operator-entered frequencies are never called verified and are never inferred from GPS.'}
      </Callout>

      <PriorityRail current="comms" />
      <ActionButton label="Airport frequency lookup" icon="radio" secondary onPress={() => router.push('/airport-frequencies')} />

      {source === 'demo' ? (
        <Panel>
          <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.foreground }}>
            Demo frequency examples (words only)
          </Text>
          {DEMO_FREQUENCY_EXAMPLES.map((item) => (
            <View key={item.label} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 2 }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.foreground }}>{item.label}</Text>
              <Text style={{ fontSize: 12, color: colors.mutedForeground }}>{item.detail}</Text>
            </View>
          ))}
        </Panel>
      ) : null}

      <SectionHeading
        title="Assigned for this job"
        detail="All saved job assignments remain visible across packs and sources. Shown above standing agency frequencies."
      />
      <Panel>
        {saveNotice ? <Callout title="Saved as agency frequency" tone="good">{saveNotice}</Callout> : null}
        {incidentFrequencies.length ? (
          incidentFrequencies.map((assignment) => (
            <View key={assignment.id} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                <Text style={{ fontSize: 16, fontWeight: '800', color: colors.foreground }}>
                  {assignment.frequencyMHz} MHz
                </Text>
                <Badge tone="warning">ASSIGNED FOR THIS JOB · ENTERED BY YOU</Badge>
              </View>
              <Text style={{ fontSize: 13, color: colors.foreground, fontWeight: '700' }}>
                {assignment.incident}{assignment.sector ? ` · ${assignment.sector}` : ''}
              </Text>
              <Text style={{ fontSize: 12, lineHeight: 17, color: colors.mutedForeground }}>
                Assigned by: {assignment.assignedBy || 'not recorded'} · validity: {assignment.validity || 'not recorded'}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                <ActionButton
                  label="Save as agency frequency"
                  icon="bookmark"
                  secondary
                  onPress={async () => {
                    const res = await agencyFrequencyStore.add(
                      agencyFrequencyDraftFromAssignment(assignment, activeOperator || ALL_PROFILES_SCOPE),
                    );
                    if (res.ok) {
                      setSaveNotice(`Saved "${assignment.incident}" (${assignment.frequencyMHz} MHz) to standing agency frequencies.`);
                    } else {
                      Alert.alert('Could not save', res.error);
                    }
                  }}
                />
                <ActionButton
                  label="Remove local entry"
                  icon="trash-2"
                  secondary
                  onPress={() => {
                    Alert.alert('Remove assignment?', 'This removes only the local job assignment note.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Remove', style: 'destructive', onPress: () => void removeIncidentFrequency(assignment.id) },
                    ]);
                  }}
                />
              </View>
            </View>
          ))
        ) : (
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.mutedForeground }}>
            No frequency assigned for a current job.
          </Text>
        )}
        <ActionButton label="Record assigned frequency" icon="plus" onPress={() => router.push('/add-assignment')} testID="add-fctaf-assignment" />
        <Text style={{ fontSize: 12, lineHeight: 17, color: colors.mutedForeground }}>
          Records an incident or job frequency you received. ANC UAV never allocates or infers frequencies from GPS.
        </Text>
      </Panel>

      <SectionHeading
        title="Agency frequencies (standing)"
        detail="Active operator first, then All profiles, then other operators. Never called verified."
      />
      <AgencyFrequenciesManager activeOperator={activeOperator} />

      {source !== 'recreational' ? (
        <>
          <SectionHeading title="Sample radio scripts" detail="Sample wording, not from your manual. Confirm approved local scripts and licence before transmitting." />
          <RadioScripts />
        </>
      ) : (
        <Accordion title="Sample radio scripts (licensed operators only)" icon="radio" testID="acc-recreational-scripts" summary="Recreational mode does not require or authorise transmitting.">
          <Callout title="Recreational mode" tone="warning">{CASA_BASICS.recreationalRadioNote}</Callout>
          <RadioScripts />
        </Accordion>
      )}

      <SectionHeading title="Airport & airspace frequency references" detail="Tap a section to expand." />
      <Accordion title="Community airport frequencies" icon="radio" testID="acc-community" summary={<Badge tone="warning">OURAIRPORTS · UNVERIFIED</Badge>}>
        <CommunityFrequencies />
      </Accordion>
      <Accordion title="Spatial frequency lookup" icon="crosshair" testID="acc-lookup" summary="Applicability by position, altitude and time.">
        <FrequencyLookup />
      </Accordion>
      <Accordion title="Airspace / broadcast-area coverage" icon="layers" testID="acc-coverage" summary={<Badge tone="warning">{importedOtherRecords ? `${importedOtherRecords} IMPORTED · UNVERIFIED` : 'SPATIAL DATA NOT IMPORTED'}</Badge>}>
        <Panel>
          <Badge tone="warning">{importedOtherRecords ? `${importedOtherRecords} IMPORTED ATS RECORDS · UNVERIFIED` : 'AIRSPACE / ATS SPATIAL DATA NOT IMPORTED'}</Badge>
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.mutedForeground }}>
            {importedOtherRecords
              ? 'Imported ATS records are evaluated in the applicability lookup, including their geometry, altitude, time and source conditions. They do not establish complete national coverage. Community airport records do not fill gaps in those rules.'
              : 'The community CSV files do not provide airspace or broadcast-area applicability boundaries, altitude bands or operating schedules. No national coverage is claimed. Import a separately authorized spatial pack to evaluate those conditions.'}
          </Text>
        </Panel>
      </Accordion>
    </Screen>
  );
}
