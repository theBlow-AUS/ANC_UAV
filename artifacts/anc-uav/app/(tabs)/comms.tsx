import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { AgencyFrequenciesManager } from '@/components/AgencyFrequenciesManager';
import { CautionBar } from '@/components/CautionBar';
import { CommunityFrequencies } from '@/components/CommunityFrequencies';
import { ActionButton, Badge, Callout, DISPLAY, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { FrequencyLookup } from '@/components/FrequencyLookup';
import { RadioScripts } from '@/components/RadioScripts';
import { DemoBanner, useEffectiveOperatingSource, useEffectiveViewMode } from '@/components/SourceChooser';
import { TrafficBar } from '@/components/TrafficBar';
import { useAppData } from '@/context/AppDataContext';
import { CASA_BASICS } from '@/data/casa-basics';
import { DEMO_BANNER_TEXT, DEMO_FREQUENCY_EXAMPLES } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  ALL_PROFILES_SCOPE,
  agencyFrequencyDraftFromAssignment,
  agencyFrequencyStore,
} from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { toolSessionStore, useToolSession, type CommsTabMode } from '@/lib/tool-session-store';

export default function CommunicationsScreen() {
  const colors = useColors();
  const ui = useUi();
  const { sc } = useLocalSearchParams<{ sc?: string }>();
  const { activePack, incidentFrequencies, removeIncidentFrequency } = useAppData();
  const { doc } = useProfiles();
  const { source } = useEffectiveOperatingSource();
  const viewMode = useEffectiveViewMode();
  const session = useToolSession();
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [showNearby, setShowNearby] = useState(false);

  // Opening a ?sc= link switches straight to Scripts with that script visible without scrolling
  useEffect(() => {
    if (sc) {
      toolSessionStore.patch({ commsTab: 'scripts', commsScriptId: sc });
    }
  }, [sc]);

  const activeTab: CommsTabMode = sc ? 'scripts' : session.commsTab;
  const activeOperator = source === 'reoc' ? findVersion(doc, doc?.activeVersionId ?? null)?.profile.reoc ?? null : null;

  const assignedSection = (
    <View key="assigned">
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
          <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(20), color: colors.mutedForeground }}>
            No frequency assigned for this job. Never infer an incident frequency from GPS.
          </Text>
        ) : (
          incidentFrequencies.map((item) => (
            <View
              key={item.id}
              testID={`assigned-freq-${item.id}`}
              style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10, gap: 4 }}
            >
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                <Text style={{ fontSize: ui.fs(17), fontWeight: '800', color: colors.foreground, flex: 1 }}>
                  {item.frequencyMHz} MHz · {item.incident}
                </Text>
                <Badge tone="warning">ASSIGNED</Badge>
              </View>
              <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>
                Sector: {item.sector || 'Not stated'} · Assigned by: {item.assignedBy || 'Not stated'} · {item.enteredAt.slice(0, 10)}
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
                      { text: 'Remove', style: 'destructive', onPress: () => void removeIncidentFrequency(item.id) },
                    ]);
                  }}
                />
              </View>
            </View>
          ))
        )}
      </Panel>
    </View>
  );

  const agencySection = (
    <View key="agency">
      <SectionHeading
        title="Agency frequencies (standing)"
        detail="Standing agency frequencies you entered or copied from your manual."
      />
      <AgencyFrequenciesManager activeOperator={activeOperator} />
    </View>
  );

  const nearbySection = (
    <View key="nearby">
      <SectionHeading
        title="Nearby airports (community)"
        detail="OurAirports public-domain discovery list — unverified."
      />
      <Panel>
        <ActionButton
          secondary
          icon="radio"
          label={showNearby ? 'Hide nearby airports lookup' : 'Open nearby airports lookup'}
          onPress={() => setShowNearby((v) => !v)}
          testID="comms-nearby-toggle"
        />
      </Panel>
      {showNearby ? <CommunityFrequencies /> : null}
    </View>
  );

  const areaSection = (
    <View key="area">
      <FrequencyLookup />
    </View>
  );

  return (
    <Screen
      eyebrow={`${activePack.jurisdiction.region} · ${activePack.name}`}
      title="Communicate"
      footer={<TrafficBar />}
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

      {/* Top switch: Scripts / Frequencies (remembered for this session) */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }} testID="comms-mode-switch">
        {(['scripts', 'frequencies'] as const).map((tab) => {
          const selected = activeTab === tab;
          return (
            <Pressable
              key={tab}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              testID={`comms-tab-${tab}`}
              onPress={() => {
                if (sc) router.setParams({ sc: undefined });
                toolSessionStore.patch({ commsTab: tab });
              }}
              style={{
                flex: 1,
                minHeight: 56,
                alignItems: 'center',
                justifyContent: 'center',
                borderWidth: 2,
                borderColor: colors.ink,
                backgroundColor: selected ? colors.ink : colors.card,
              }}
            >
              <Text style={{ color: selected ? colors.background : colors.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
                {tab === 'scripts' ? 'Scripts' : 'Frequencies'}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {activeTab === 'scripts' ? (
        <RadioScripts forcedScriptId={sc} />
      ) : (
        <>
          {/* Add frequency stays visible at the top even when nothing is saved */}
          <ActionButton
            icon="plus"
            label="Add frequency"
            onPress={() => router.push('/agency-frequencies')}
            testID="comms-top-add-frequency"
          />

          {source === 'demo' ? (
            <Panel>
              <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
              <Text style={{ fontSize: ui.fs(15), fontWeight: '800', color: colors.foreground }}>
                Demo frequency examples (words only)
              </Text>
              {DEMO_FREQUENCY_EXAMPLES.map((item) => (
                <View key={item.label} style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 6, gap: 2 }}>
                  <Text style={{ fontSize: ui.fs(14), fontWeight: '700', color: colors.foreground }}>{item.label}</Text>
                  <Text style={{ fontSize: ui.fs(14), color: colors.mutedForeground }}>{item.detail}</Text>
                </View>
              ))}
            </Panel>
          ) : null}

          {viewMode === 'simple' ? (
            <>
              {nearbySection}
              {assignedSection}
              {agencySection}
              {areaSection}
            </>
          ) : (
            <>
              {assignedSection}
              {agencySection}
              {nearbySection}
              {areaSection}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
