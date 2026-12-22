import { Feather } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { AppState, Linking, Pressable, Text, View } from 'react-native';
import { useNavigation } from '../context/NavigationContext';
import { Accordion } from './Accordion';
import { ActionButton, Badge, Callout, Panel, SectionHeading } from './FieldKit';
import { useColors } from '../hooks/useColors';
import {
  formatPositionSummary,
  isPositionOld,
  requestOneTimeGpsPosition,
} from '../lib/location';
import {
  downloadWeather, parseWeatherCache, roundedWeatherPoint, weatherAge, weatherHoursNow,
  windUnits, WEATHER_CACHE_KEY, WEATHER_CONSENT_KEY, type WeatherSnapshot,
} from '../lib/uav-weather';

function formatTime(iso: string) {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export function UavWeather() {
  const c = useColors();
  const { sharedPosition, setSharedPosition } = useNavigation();
  const [snapshot, setSnapshot] = useState<WeatherSnapshot | null>(null);
  const [accepted, setAccepted] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [error, setError] = useState('');
  const [unreadable, setUnreadable] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const locked = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const lifecycle = useRef({ mounted: false, generation: 0 });
  const [permission, requestPermission] = Location.useForegroundPermissions();

  useEffect(() => {
    let mounted = true;
    lifecycle.current.mounted = true;
    Promise.all([AsyncStorage.getItem(WEATHER_CACHE_KEY), AsyncStorage.getItem(WEATHER_CONSENT_KEY)])
      .then(([raw, consent]) => {
        if (raw && raw.length > 1200000) throw new Error('Saved weather is oversized.');
        const saved = raw ? parseWeatherCache(JSON.parse(raw)) : null;
        if (mounted) { setSnapshot(saved); setAccepted(consent === 'accepted'); }
      }).catch(() => {
        if (mounted) { setUnreadable(true); setError('Saved weather could not be read. It was not overwritten; clear saved weather to reset.'); }
      }).finally(() => { if (mounted) setReady(true); });
    const timer = setInterval(() => setNow(Date.now()), 60000);
    const appState = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        lifecycle.current.generation += 1;
        controller.current?.abort();
      } else if (mounted) {
        setNow(Date.now());
      }
    });
    return () => {
      mounted = false;
      lifecycle.current.mounted = false;
      lifecycle.current.generation += 1;
      clearInterval(timer);
      appState.remove();
      controller.current?.abort();
    };
  }, []);

  async function toggleConsent() {
    if (locked.current) return;
    if (!accepted) { setAccepted(true); return; }
    locked.current = true; setBusy(true);
    try {
      await AsyncStorage.removeItem(WEATHER_CONSENT_KEY);
      setAccepted(false);
    } catch { setError('Consent is still saved and enabled. Tap the checkbox to retry, or use Clear saved weather.'); }
    finally { locked.current = false; setBusy(false); }
  }

  async function updateSharedPosition() {
    if (locked.current || gpsBusy) return;
    setGpsBusy(true);
    setError('');
    try {
      const res = await requestOneTimeGpsPosition();
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setSharedPosition(res.position);
      setAccuracy(res.position.accuracyM);
      setNow(Date.now());
    } finally {
      if (lifecycle.current.mounted) setGpsBusy(false);
    }
  }

  async function refresh() {
    if (!accepted || !ready || unreadable || locked.current) return;
    const generation = ++lifecycle.current.generation;
    locked.current = true; setBusy(true); setError('');
    try {
      await AsyncStorage.setItem(WEATHER_CONSENT_KEY, 'accepted');
      if (!lifecycle.current.mounted || lifecycle.current.generation !== generation) {
        throw new Error('Weather request cancelled because the app became inactive.');
      }
      let activePosition = sharedPosition;
      if (!activePosition || isPositionOld(activePosition, Date.now())) {
        const res = await requestOneTimeGpsPosition();
        if (!res.ok) throw new Error(res.error);
        if (!lifecycle.current.mounted || lifecycle.current.generation !== generation) {
          throw new Error('Weather request cancelled because the app became inactive.');
        }
        activePosition = res.position;
        setSharedPosition(res.position);
      }
      const point = roundedWeatherPoint(activePosition.latitude, activePosition.longitude);
      setAccuracy(activePosition.accuracyM);
      const age = snapshot ? Date.now() - Date.parse(snapshot.retrievedAt) : Infinity;
      if (snapshot && snapshot.latitude === point.latitude && snapshot.longitude === point.longitude && age >= 0 && age < 30 * 60000) {
        setError('This area was retrieved less than 30 minutes ago. Showing the saved forecast to avoid unnecessary requests.');
        setNow(Date.now()); return;
      }
      if (AppState.currentState !== 'active') throw new Error('Weather requests are paused while the app is not active.');
      const abort = new AbortController(); controller.current = abort;
      const timeout = setTimeout(() => abort.abort(), 15000);
      try {
        const next = await downloadWeather(point.latitude, point.longitude, abort.signal);
        if (abort.signal.aborted || !lifecycle.current.mounted || lifecycle.current.generation !== generation) {
          throw new Error('Weather request cancelled.');
        }
        await AsyncStorage.setItem(WEATHER_CACHE_KEY, JSON.stringify(next.cache));
        setSnapshot(next.snapshot); setNow(Date.now());
      } finally { clearTimeout(timeout); controller.current = null; }
    } catch (e) {
      if (lifecycle.current.mounted) {
        setError(e instanceof Error && e.name === 'AbortError' ? 'Weather request timed out or was cancelled. Any saved forecast is unchanged.' :
          e instanceof Error ? `${e.message} Any saved forecast is unchanged.` : 'Weather is unavailable. Any saved forecast is unchanged.');
      }
    } finally {
      locked.current = false;
      if (lifecycle.current.mounted) setBusy(false);
    }
  }

  async function clear() {
    if (locked.current) return;
    locked.current = true; setBusy(true);
    let forecastCleared = false;
    try {
      await AsyncStorage.removeItem(WEATHER_CACHE_KEY);
      forecastCleared = true;
      setSnapshot(null); setAccuracy(null); setUnreadable(false);
      await AsyncStorage.removeItem(WEATHER_CONSENT_KEY);
      setAccepted(false); setError('');
    } catch {
      setError(forecastCleared
        ? 'The saved forecast was cleared, but consent is still saved and enabled. Retry Clear saved weather to remove consent.'
        : 'Could not clear the saved forecast. The forecast and consent are unchanged. Retry Clear saved weather.');
    }
    finally { locked.current = false; setBusy(false); }
  }

  const posSummary = sharedPosition ? formatPositionSummary(sharedPosition, now) : null;
  const hours = snapshot ? weatherHoursNow(snapshot, now) : [];
  const current = hours.find(hour => Date.parse(hour.time) <= now);
  const body = { color: c.foreground, fontSize: 14, lineHeight: 21 };
  const small = { color: c.mutedForeground, fontSize: 14, lineHeight: 20 };

  return <View>
    <SectionHeading title="Local UAV weather" detail="Model forecast · surface to 120 m (~394 ft)" />
    <Callout title="Forecast, not an on-site measurement">
      400 ft is about 122 m. Wind may vary with terrain, buildings and height. No flight-suitability verdict is given. Check official warnings, aviation weather, your aircraft limits and actual conditions.
    </Callout>
    <Panel>
      <Text style={{ color: c.foreground, fontSize: 14, fontWeight: '700' }}>
        {!posSummary
          ? 'Shared position: Not set. Tap Update position or Refresh forecast to request a one-time GPS fix.'
          : posSummary.old
            ? `Shared position is old (${posSummary.ageLabel}): ${posSummary.coordsLabel} (${posSummary.sourceLabel}). Tap Update position before refreshing.`
            : `Shared position (${posSummary.sourceLabel}, ${posSummary.ageLabel}): ${posSummary.coordsLabel}${posSummary.accuracyLabel ? ` · ${posSummary.accuracyLabel}` : ''}`}
      </Text>
      <ActionButton
        secondary
        icon="crosshair"
        label={gpsBusy ? 'Updating position…' : 'Update position (GPS)'}
        disabled={gpsBusy || busy}
        onPress={updateSharedPosition}
        testID="weather-update-position"
      />
      {snapshot ? <Badge tone="warning">{weatherAge(snapshot, now)}</Badge> : null}
      {snapshot ? <Text style={small}>Saved requested area: {snapshot.latitude.toFixed(3)}, {snapshot.longitude.toFixed(3)} · not live GPS.</Text> : null}
      {current ? <>
        <Text style={{ color: c.foreground, fontSize: 16, fontWeight: '700' }}>Model hour · {formatTime(current.time)}</Text>
        <Text style={body}>
          10 m wind: {windUnits(current.wind_speed_10m)}{current.wind_direction_10m != null ? ` from ${Math.round(current.wind_direction_10m)}°` : ''}{'\n'}
          Surface gusts: {windUnits(current.wind_gusts_10m)}{'\n'}
          80 m wind (~262 ft): {windUnits(current.wind_speed_80m)}{current.wind_direction_80m != null ? ` from ${Math.round(current.wind_direction_80m)}°` : ''}{'\n'}
          120 m wind (~394 ft): {windUnits(current.wind_speed_120m)}{current.wind_direction_120m != null ? ` from ${Math.round(current.wind_direction_120m)}°` : ''}{'\n'}
          Temp: {current.temperature_2m?.toFixed(1) ?? 'Unavailable'} °C · Humidity: {current.relative_humidity_2m ?? 'Unavailable'}%{'\n'}
          Rain: {current.precipitation?.toFixed(1) ?? 'Unavailable'} mm/h ({current.precipitation_probability ?? 'Unavailable'}% chance) · Cloud: {current.cloud_cover ?? 'Unavailable'}% · Visibility: {current.visibility != null ? `${(current.visibility / 1000).toFixed(1)} km` : 'Unavailable'}
        </Text>
        <Text style={small}>Directions are FROM degrees true. Temperatures are model 2 m values. Retrieved {formatTime(snapshot!.retrievedAt)}{accuracy != null ? ` · GPS ±${Math.round(accuracy)} m` : ''}.</Text>
        <Accordion title={`Next ${hours.length} hours (UTC)`} testID="weather-hours">
          {hours.map(hour => <Text key={hour.time} style={small}>
            {hour.time.slice(11, 16)}Z · 10m {windUnits(hour.wind_speed_10m)} · gust {windUnits(hour.wind_gusts_10m)} · 120m {windUnits(hour.wind_speed_120m)} · rain {hour.precipitation?.toFixed(1) ?? '—'} mm ({hour.precipitation_probability ?? '—'}%)
          </Text>)}
        </Accordion>
      </> : <Text style={small}>{snapshot ? 'Saved forecast has no current or upcoming hours left. Refresh when online.' : 'No saved weather yet. Nothing is sent until you accept non-commercial terms and tap Refresh forecast.'}</Text>}
      {error ? <Text accessibilityRole="alert" style={{ color: c.destructive, fontSize: 14, fontWeight: '700' }}>{error}</Text> : null}
      {permission?.status === 'denied' && !permission.canAskAgain ? <ActionButton label="Open device Settings" icon="settings" secondary onPress={() => void Linking.openSettings()} testID="weather-open-settings" /> : null}
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: accepted }} onPress={toggleConsent} testID="weather-consent"
        style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 8, minHeight: 48 }}>
        <Feather name={accepted ? 'check-square' : 'square'} size={22} color={c.foreground} />
        <Text style={{ ...body, flex: 1 }}>
          I understand this uses Open-Meteo’s free API for non-commercial use only, and sends my shared position rounded to 0.001° (~110 m) directly to api.open-meteo.com when I tap Refresh forecast.
        </Text>
      </Pressable>
      <ActionButton label={busy ? 'Fetching forecast' : 'Refresh forecast (non-commercial)'} icon="cloud" onPress={refresh} disabled={!accepted || !ready || busy || unreadable} testID="weather-refresh" />
      <ActionButton label="Clear saved weather" icon="trash-2" secondary onPress={clear} disabled={busy || (!snapshot && !accepted && !unreadable)} testID="weather-clear" />
      <Text style={small}>Source: Open-Meteo Weather Forecast API (CC BY 4.0, non-commercial free tier). No account, API key, Replit server or commercial-licence warranty.</Text>
    </Panel>
  </View>;
}
