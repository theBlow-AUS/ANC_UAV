import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActiveProfile } from '@/components/ActiveProfile';
import { CautionBar } from '@/components/CautionBar';
import { ActionButton, Panel, Screen } from '@/components/FieldKit';
import { ListRow } from '@/components/ListRow';
import { DemoBanner, useEffectiveOperatingSource, useEffectiveViewMode } from '@/components/SourceChooser';
import { SourceBar } from '@/components/SourceSheet';
import { TrafficBar } from '@/components/TrafficBar';
import { useAppData } from '@/context/AppDataContext';
import { useNavigation } from '@/context/NavigationContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import {
  formatFrequencyValue,
  selectAviateFrequencies,
  useAgencyFrequencies,
} from '@/lib/agency-frequencies';
import { formatPositionSummary } from '@/lib/location';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import {
  parseWeatherCache,
  weatherAge,
  weatherHoursNow,
  windUnits,
  WEATHER_CACHE_KEY,
  type WeatherSnapshot,
} from '@/lib/uav-weather';

export default function AviateScreen() {
  const c = useColors();
  const ui = useUi();
  const { crewMessage } = useLocalSearchParams<{ crewMessage?: string }>();
  const { incidentFrequencies } = useAppData();
  const { sharedPosition } = useNavigation();
  const { doc } = useProfiles();
  const { entries: standingFrequencies } = useAgencyFrequencies();
  const { source } = useEffectiveOperatingSource();
  const viewMode = useEffectiveViewMode();
  const [showCrewNotice, setShowCrewNotice] = useState(crewMessage === '1');
  const [weatherSnapshot, setWeatherSnapshot] = useState<WeatherSnapshot | null>(null);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (crewMessage === '1') setShowCrewNotice(true);
  }, [crewMessage]);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(WEATHER_CACHE_KEY)
      .then((raw) => {
        if (!active || !raw) return;
        setWeatherSnapshot(parseWeatherCache(JSON.parse(raw)));
      })
      .catch(() => {});
    const timer = setInterval(() => setNow(Date.now()), 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  const activeProfile = findVersion(doc, doc?.activeVersionId ?? null);
  const activeOperator = source === 'reoc' ? (activeProfile?.profile.reoc ?? null) : null;
  const { topAssigned, topStanding, moreCount } = selectAviateFrequencies(
    incidentFrequencies,
    standingFrequencies,
    activeOperator,
  );

  const posSummary = sharedPosition ? formatPositionSummary(sharedPosition, now) : null;
  const positionStatus = posSummary
    ? `${posSummary.sourceLabel} · ${posSummary.coordsLabel} · ${posSummary.ageLabel}`
    : 'Not set';

  const currentWeatherHour = weatherSnapshot
    ? weatherHoursNow(weatherSnapshot, now).find((h) => Date.parse(h.time) <= now) ?? null
    : null;
  const weatherStatus = weatherSnapshot
    ? `${currentWeatherHour ? `10 m ${windUnits(currentWeatherHour.wind_speed_10m)}` : 'Saved forecast'} · ${weatherAge(weatherSnapshot, now)}`
    : 'Not set';

  const frequencyStatus = topAssigned
    ? `${topAssigned.frequencyMHz} MHz · ${topAssigned.incident}${moreCount > 0 ? ` (+${moreCount} more)` : ''}`
    : topStanding
      ? `${formatFrequencyValue(topStanding)} · ${topStanding.name}${moreCount > 0 ? ` (+${moreCount} more)` : ''}`
      : 'Not set — No agency frequency for this profile';

  const priorityLine =
    ui.crew === 'multi'
      ? 'Priority (Multi-crew): Communicate · Aviate · Navigate · Communicate · Administrate'
      : 'Priority (Solo): Aviate · Navigate · Communicate · Administrate';

  return (
    <Screen eyebrow="Aviate the aircraft first · UAV / RPAS" title="Aviate" footer={<TrafficBar />}>
      <DemoBanner />

      {/* 1. Source bar (opens Source sheet) */}
      <SourceBar />

      {/* Single-line crew priority order + multi-crew reminder action */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6, marginBottom: 8 }}>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700', flex: 1 }} testID="crew-priority-line">
          {priorityLine}
        </Text>
        {ui.crew === 'multi' ? (
          <Pressable
            accessibilityRole="button"
            onPress={() => setShowCrewNotice((v) => !v)}
            testID="crew-reminder-toggle"
            style={{ minHeight: 48, paddingHorizontal: 10, justifyContent: 'center', borderWidth: 2, borderColor: c.ink, backgroundColor: c.card }}
          >
            <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>Crew comms</Text>
          </Pressable>
        ) : null}
      </View>

      {ui.crew === 'multi' && showCrewNotice ? (
        <Panel style={{ marginBottom: 8 }}>
          <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
            Communicate internally, with your crew, constantly.
          </Text>
          <ActionButton
            secondary
            label="Dismiss"
            onPress={() => {
              setShowCrewNotice(false);
              router.setParams({ crewMessage: undefined });
            }}
          />
        </Panel>
      ) : null}

      <CautionBar
        testID="aviate-caution"
        summary={
          viewMode === 'simple'
            ? 'Reference summary only — missing data does not mean clear airspace.'
            : 'Unverified reference — missing data does not mean clear.'
        }
        detail="Check current CASA rules, NOTAMs, weather, and your approved operator manual before flight. No status row below indicates ready, safe, clear, or go."
      />

      {/* 2. Limits & aircraft distances */}
      <ActiveProfile />

      {/* 3. Status rows: Position, Weather, Frequency (never ready/safe/clear/go/green tick) */}
      <View style={{ marginBottom: 8 }} testID="aviate-status-rows">
        <ListRow
          title="Position"
          value={positionStatus}
          icon="compass"
          testID="status-row-position"
          onPress={() => router.navigate('/navigate')}
        />
        <ListRow
          title="Weather"
          value={weatherStatus}
          icon="cloud"
          testID="status-row-weather"
          onPress={() => router.push('/weather')}
        />
        <ListRow
          title="Frequency"
          value={frequencyStatus}
          icon="radio"
          testID="status-row-frequency"
          onPress={() => router.navigate('/comms')}
        />
      </View>

      {/* 4. Compact Weather summary linking to full Weather screen */}
      <Panel style={{ marginBottom: 8 }}>
        <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
          Weather summary · Open-Meteo (non-commercial)
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(20) }}>
          {currentWeatherHour
            ? `10 m: ${windUnits(currentWeatherHour.wind_speed_10m)} · Gust: ${windUnits(currentWeatherHour.wind_gusts_10m)} · 120 m: ${windUnits(currentWeatherHour.wind_speed_120m)} (${weatherAge(weatherSnapshot!, now)})`
            : 'No saved model forecast yet. Open Weather to review non-commercial Open-Meteo terms and refresh.'}
        </Text>
        <ActionButton
          secondary
          icon="cloud"
          label="Open full forecast & Refresh (non-commercial)"
          onPress={() => router.push('/weather')}
          testID="aviate-open-weather"
        />
      </Panel>
    </Screen>
  );
}
