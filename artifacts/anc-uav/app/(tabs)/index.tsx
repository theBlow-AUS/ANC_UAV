import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Panel, Screen } from '@/components/FieldKit';
import { ActiveProfile } from '@/components/ActiveProfile';
import { CautionBar } from '@/components/CautionBar';
import { DemoBanner, SourceChooser, useEffectiveOperatingSource } from '@/components/SourceChooser';
import { useAppData } from '@/context/AppDataContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  AGENCY_FREQUENCY_TYPE_LABELS,
  formatFrequencySource,
  formatFrequencyValue,
  selectAviateFrequencies,
  useAgencyFrequencies,
} from '@/lib/agency-frequencies';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { UavWeather } from '@/components/UavWeather';

export default function AviateScreen() {
  const ui = useUi();
  const c = useColors();
  const { internalComms } = useLocalSearchParams<{ internalComms?: string }>();
  const [crewReminderOpen, setCrewReminderOpen] = useState(internalComms === '1');
  const crewComms = ui.crew === 'multi' && (crewReminderOpen || internalComms === '1');
  const { storageError, incidentFrequencies } = useAppData();
  const { doc } = useProfiles();
  const { entries: standingFrequencies } = useAgencyFrequencies();
  const { source } = useEffectiveOperatingSource();

  useEffect(() => {
    if (ui.crew !== 'multi') {
      setCrewReminderOpen(false);
      if (internalComms) router.setParams({ internalComms: undefined });
    }
  }, [ui.crew, internalComms]);

  const activeOperator = source === 'reoc' ? findVersion(doc, doc?.activeVersionId ?? null)?.profile.reoc ?? null : null;
  const { topAssigned, topStanding, moreCount } = useMemo(
    () => selectAviateFrequencies(incidentFrequencies, standingFrequencies, activeOperator),
    [incidentFrequencies, standingFrequencies, activeOperator],
  );

  const priorityOrderLine =
    ui.crew === 'multi'
      ? 'Priority (Multi-crew): Communicate internally · Aviate · Navigate · Communicate · Administrate'
      : 'Priority (Solo): Aviate · Navigate · Communicate · Administrate';

  return (
    <Screen eyebrow="Aviate the aircraft first · UAV / RPAS" title="Aviate">
      <DemoBanner />
      <Text
        testID="crew-priority-line"
        style={{ color: c.mutedForeground, fontSize: ui.fs(12), fontWeight: '800', marginBottom: 10 }}
      >
        {priorityOrderLine}
      </Text>

      {ui.crew === 'multi' ? (
        <ActionButton
          secondary={!crewComms}
          icon="users"
          testID="multi-crew-comms-reminder"
          label={crewComms ? 'Hide internal crew comms reminder' : 'Internal crew comms reminder'}
          onPress={() => {
            const next = !crewComms;
            setCrewReminderOpen(next);
            router.setParams({ internalComms: next ? '1' : undefined });
          }}
        />
      ) : null}

      {crewComms ? (
        <View
          accessibilityRole="text"
          style={{
            width: '100%',
            minHeight: 72,
            justifyContent: 'center',
            padding: 16,
            marginBottom: 12,
            backgroundColor: c.signal,
            borderLeftWidth: 8,
            borderLeftColor: c.ink,
          }}
        >
          <Text style={{ color: c.onSignal, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(20), lineHeight: ui.fs(25) }}>
            Communicate internally, with your crew, constantly.
          </Text>
        </View>
      ) : null}

      {storageError ? <Callout title="Local storage issue" tone="danger">{storageError}</Callout> : null}
      {ui.storageError ? <Callout title="Preferences not saved" tone="danger">{ui.storageError}</Callout> : null}
      <SourceChooser />
      <ActiveProfile />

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
        ) : (
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
            No agency frequency for this profile.
          </Text>
        )}
        {moreCount > 0 ? (
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }}>
            {`+${moreCount} more recorded ${moreCount === 1 ? 'frequency' : 'frequencies'} in Comms.`}
          </Text>
        ) : null}
        <ActionButton secondary icon="radio" label="Open frequencies in Comms" onPress={() => router.navigate('/comms')} />
      </Panel>

      <UavWeather />
      {source !== 'recreational' ? (
        <ActionButton secondary icon="radio" label="Sample traffic call wording" onPress={() => router.navigate({ pathname: '/comms', params: { sc: 'air' } })} />
      ) : null}
      <CautionBar
        testID="aviate-caution"
        summary="Reference only — missing data does not mean clear."
        detail={
          source === 'recreational'
            ? 'Recreational mode shows a summary of CASA basic rules. Rules change and local restrictions may apply. Check a CASA-verified drone safety app before flying.'
            : source === 'demo'
              ? 'Demo ReOC shows an invented example operator only. Never fly using demo values.'
              : 'Limits and aircraft distances come from the operating profile version selected in Settings. They are entered by an operator, not verified by this app, and do not authorise a flight. Confirm against your current operations manual and aircraft documentation.'
        }
      />
    </Screen>
  );
}
