import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Panel, Screen } from '@/components/FieldKit';
import { ActiveProfile } from '@/components/ActiveProfile';
import { PriorityRail } from '@/components/PriorityRail';
import { DemoBanner, SourceChooser, useEffectiveOperatingSource } from '@/components/SourceChooser';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  AGENCY_FREQUENCY_TYPE_LABELS,
  formatFrequencySource,
  formatFrequencyValue,
  groupAgencyFrequencies,
  useAgencyFrequencies,
} from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { UavWeather } from '@/components/UavWeather';

export default function AviateScreen() {
  const ui = useUi();
  const c = useColors();
  const { internalComms } = useLocalSearchParams<{ internalComms?: string }>();
  const crewComms = ui.crew === 'multi' && internalComms === '1';
  const { storageError, incidentFrequencies } = useAppData();
  const { doc } = useProfiles();
  const { entries: standingFrequencies } = useAgencyFrequencies();
  const { source } = useEffectiveOperatingSource();

  useEffect(() => {
    if (ui.crew !== 'multi' && internalComms) router.setParams({ internalComms: undefined });
  }, [ui.crew, internalComms]);

  const activeOperator = source === 'reoc' ? findVersion(doc, doc?.activeVersionId ?? null)?.profile.reoc ?? null : null;
  const groupedStanding = useMemo(
    () => groupAgencyFrequencies(standingFrequencies, activeOperator),
    [standingFrequencies, activeOperator],
  );
  const topStanding = groupedStanding.activeOperatorEntries[0] ?? groupedStanding.allProfilesEntries[0] ?? standingFrequencies[0] ?? null;
  const topAssigned = incidentFrequencies[0] ?? null;

  return (
    <Screen eyebrow="Aviate the aircraft first · UAV / RPAS" title="Aviate">
      <DemoBanner />
      <PriorityRail current={crewComms ? 'comms' : 'aviate'} selectedIndex={crewComms ? 0 : undefined} />
      {crewComms ? <View accessibilityRole="text" style={{ width: '100%', minHeight: 72, justifyContent: 'center', padding: 16, marginBottom: 12, backgroundColor: c.signal, borderLeftWidth: 8, borderLeftColor: c.ink }}>
        <Text style={{ color: c.onSignal, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(20), lineHeight: ui.fs(25) }}>
          Communicate internally, with your crew, constantly.
        </Text>
      </View> : null}
      {storageError ? <Callout title="Local storage issue" tone="danger">{storageError}</Callout> : null}
      {ui.storageError ? <Callout title="Preferences not saved" tone="danger">{ui.storageError}</Callout> : null}
      <SourceChooser />
      <ActiveProfile />

      {topAssigned || topStanding ? (
        <Panel>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12), fontWeight: '800', textTransform: 'uppercase' }}>
            Recorded frequencies
          </Text>
          {topAssigned ? (
            <View style={{ gap: 4 }}>
              <Badge tone="warning">ASSIGNED FOR THIS JOB</Badge>
              <Text style={{ color: c.foreground, fontSize: ui.fs(17), fontWeight: '800' }}>
                {`${topAssigned.frequencyMHz} MHz · ${topAssigned.incident}${topAssigned.sector ? ` (${topAssigned.sector})` : ''}`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }}>
                {`Entered by you · assigned by: ${topAssigned.assignedBy || 'not recorded'}`}
              </Text>
            </View>
          ) : null}
          {topStanding ? (
            <View style={{ gap: 4, borderTopWidth: topAssigned ? 1 : 0, borderTopColor: c.border, paddingTop: topAssigned ? 8 : 0 }}>
              <Badge tone="muted">STANDING AGENCY FREQUENCY</Badge>
              <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
                {`${topStanding.name} · ${formatFrequencyValue(topStanding)} (${AGENCY_FREQUENCY_TYPE_LABELS[topStanding.type]})`}
              </Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12) }}>
                {formatFrequencySource(topStanding)}
              </Text>
            </View>
          ) : null}
          <ActionButton secondary icon="radio" label="Open frequencies in Comms" onPress={() => router.navigate('/comms')} />
        </Panel>
      ) : null}

      <UavWeather />
      {source !== 'recreational' ? (
        <ActionButton secondary icon="radio" label="Sample traffic call wording" onPress={() => router.navigate({ pathname: '/comms', params: { sc: 'air' } })} />
      ) : null}
      <ActionButton secondary icon="book-open" label="General quick reference" onPress={() => router.push('/quick-reference')} />
      <Callout title="Reference only">
        {source === 'recreational'
          ? 'Recreational mode shows a summary of CASA basic rules. Rules change and local restrictions may apply. Check a CASA-verified drone safety app before flying.'
          : source === 'demo'
            ? 'Demo ReOC shows an invented example operator only. Never fly using demo values.'
            : 'Limits and aircraft distances come from the operating profile version selected in Settings. They are entered by an operator, not verified by this app, and do not authorise a flight. Confirm against your current operations manual and aircraft documentation.'}
      </Callout>
    </Screen>
  );
}
