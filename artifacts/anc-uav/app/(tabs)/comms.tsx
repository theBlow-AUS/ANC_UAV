import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { RadioScripts } from '@/components/RadioScripts';
import { FrequencyLookup } from '@/components/FrequencyLookup';
import { CommunityFrequencies } from '@/components/CommunityFrequencies';
import { AgencyFrequenciesManager } from '@/components/AgencyFrequenciesManager';
import { DemoBanner, useEffectiveOperatingSource } from '@/components/SourceChooser';
import { CASA_BASICS } from '@/data/casa-basics';
import { DEMO_BANNER_TEXT, DEMO_FREQUENCY_EXAMPLES } from '@/data/demo-reoc';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import {
  ALL_PROFILES_SCOPE,
  agencyFrequencyDraftFromAssignment,
  agencyFrequencyStore,
} from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

export default function CommunicationsScreen() {
  const colors = useColors();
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
      <CautionBar
        testID="comms-caution"
        summary="Verify before transmitting — missing data does not mean clear."
        detail={
          source === 'recreational'
            ? CASA_BASICS.recreationalRadioNote
            : 'Community airport frequency records (OurAirports, public domain) are unverified, with unknown effective dates. Operator-entered frequencies are never called verified and are never inferred from GPS.'
        }
      />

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
        detail="Job or incident assignments always appear above standing agency frequencies."
      />
      <Panel>
        {saveNotice ? <Callout title="Saved as standing frequency" tone="good">{saveNotice}</Callout> : null}
        <ActionButton
          label="Record job-assigned frequency"
          icon="plus"
          onPress={() => router.push('/add-assignment')}
          testID="record-assigned-frequency"
        />
        {incidentFrequencies.length === 0 ? (
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.mutedForeground }}>
            No frequency assigned for this job. Never infer an incident frequency from GPS.
          </Text>
        ) : (
          incidentFrequencies.map((item) => (
            <View
              key={item.id}
              testID={`assigned-freq-${item.id}`}
              style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12, gap: 5 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: 17, fontWeight: '800', color: colors.foreground, flex: 1 }}>
                  {item.frequencyMHz} MHz · {item.incident}
                </Text>
                <Badge tone="warning">ASSIGNED</Badge>
              </View>
              <Text style={{ fontSize: 13, color: colors.mutedForeground }}>
                Sector: {item.sector || 'Not stated'} · Assigned by: {item.assignedBy || 'Not stated'}
              </Text>
              <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
                Entered by you · Validity: {item.validity || 'Not stated'} · {item.enteredAt.slice(0, 10)}
              </Text>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
                <ActionButton
                  label="Save as agency frequency"
                  icon="bookmark"
                  secondary
                  onPress={async () => {
                    const res = await agencyFrequencyStore.add(
                      agencyFrequencyDraftFromAssignment(item, activeOperator || ALL_PROFILES_SCOPE),
                    );
                    if (res.ok) {
                      setSaveNotice(`Copied ${item.frequencyMHz} MHz (${item.incident}) to standing agency frequencies.`);
                    } else {
                      Alert.alert('Could not save', res.error);
                    }
                  }}
                />
                <ActionButton
                  label="Remove"
                  icon="trash-2"
                  secondary
                  onPress={() => {
                    Alert.alert('Remove assigned frequency?', `Remove ${item.frequencyMHz} MHz for ${item.incident}?`, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Remove', style: 'destructive', onPress: () => removeIncidentFrequency(item.id) },
                    ]);
                  }}
                />
              </View>
            </View>
          ))
        )}
      </Panel>

      <SectionHeading
        title="Agency frequencies (standing)"
        detail="Standing agency frequencies you entered or copied from your manual."
      />
      <AgencyFrequenciesManager activeOperator={activeOperator} />

      <SectionHeading title="Sample radio scripts" detail="Sample wording, not from your manual." />
      <RadioScripts />

      <SectionHeading title="Community airport frequencies" detail="OurAirports offline reference · unverified" />
      <CommunityFrequencies />

      <SectionHeading title="Area frequency lookup" detail="Installed navigation & OpenAIP reference records" />
      <FrequencyLookup />
    </Screen>
  );
}
