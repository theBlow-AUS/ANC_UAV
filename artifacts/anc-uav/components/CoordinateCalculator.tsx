import { useRef, useState } from 'react';
import { Linking, Platform, Text, View } from 'react-native';
import { ActionButton, Grid, Panel, TextField } from './FieldKit';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';
import { useNavigation } from '../context/NavigationContext';
import { distanceKm, formatCoordinate, initialBearingDegrees, kmToNm, parseCoordinate } from '../lib/geo';
import { formatPositionSummary, requestOneTimeGpsPosition } from '../lib/location';
import { toolSessionStore, useToolSession } from '../lib/tool-session-store';

export function CoordinateCalculator() {
  const c = useColors();
  const ui = useUi();
  const { sharedPosition, setSharedPosition } = useNavigation();
  const session = useToolSession();
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const [blockedInSettings, setBlockedInSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  const aLat = session.coordALat;
  const aLon = session.coordALon;
  const bLat = session.coordBLat;
  const bLon = session.coordBLon;
  const fix = session.coordOriginLabel ?? '';
  const a = parseCoordinate(aLat, aLon);
  const b = parseCoordinate(bLat, bLon);
  const km = a && b ? distanceKm(a, b) : null;

  async function gps() {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    setBlockedInSettings(false);
    try {
      const res = await requestOneTimeGpsPosition();
      if (!res.ok) {
        setError(res.error);
        setBlockedInSettings(res.blockedInSettings);
        return;
      }
      setSharedPosition(res.position);
      const summary = formatPositionSummary(res.position);
      toolSessionStore.patch({
        coordALat: formatCoordinate(res.position.latitude),
        coordALon: formatCoordinate(res.position.longitude),
        coordOriginLabel: `One-time GPS fix · ${summary.timeIso} · ${summary.accuracyLabel ?? 'accuracy unknown'}`,
      });
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  function useSharedForA() {
    if (!sharedPosition) return;
    const summary = formatPositionSummary(sharedPosition);
    toolSessionStore.patch({
      coordALat: formatCoordinate(sharedPosition.latitude),
      coordALon: formatCoordinate(sharedPosition.longitude),
      coordOriginLabel: `From my position (${summary.sourceLabel} · ${summary.ageLabel})`,
    });
  }

  return (
    <>
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), marginBottom: 10 }}>
        Straight-line geodesic distance and initial true bearing. WGS84 decimal degrees; not a flight route, airspace lookup or clearance.
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        <ActionButton
          label={busy ? 'Getting GPS…' : 'Use GPS for point A'}
          icon="crosshair"
          disabled={busy}
          onPress={() => void gps()}
          testID="tools-coordinate-gps"
        />
        {sharedPosition ? (
          <ActionButton
            secondary
            label="From my position"
            icon="map-pin"
            onPress={useSharedForA}
            testID="tools-coordinate-from-shared"
          />
        ) : null}
      </View>
      {fix ? <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), marginBottom: 8 }}>{fix}</Text> : null}
      {error ? <Text accessibilityRole="alert" style={{ color: c.destructive, marginBottom: 8 }}>{error}</Text> : null}
      {Platform.OS !== 'web' && blockedInSettings ? (
        <ActionButton
          secondary
          label="Open device settings"
          onPress={() => {
            void Linking.openSettings().catch(() => setError('Open device Settings manually.'));
          }}
        />
      ) : null}
      <Grid cols={2}>
        <TextField
          label="A · latitude"
          value={aLat}
          onChangeText={(v) => toolSessionStore.patch({ coordALat: v, coordOriginLabel: null })}
          keyboardType="numbers-and-punctuation"
          testID="tools-a-lat"
        />
        <TextField
          label="A · longitude"
          value={aLon}
          onChangeText={(v) => toolSessionStore.patch({ coordALon: v, coordOriginLabel: null })}
          keyboardType="numbers-and-punctuation"
          testID="tools-a-lon"
        />
      </Grid>
      <TextField label="Destination name (optional)" value={name} onChangeText={setName} maxLength={100} testID="tools-destination-name" />
      <Grid cols={2}>
        <TextField
          label="B · latitude"
          value={bLat}
          onChangeText={(v) => toolSessionStore.patch({ coordBLat: v })}
          keyboardType="numbers-and-punctuation"
          testID="tools-b-lat"
        />
        <TextField
          label="B · longitude"
          value={bLon}
          onChangeText={(v) => toolSessionStore.patch({ coordBLon: v })}
          keyboardType="numbers-and-punctuation"
          testID="tools-b-lon"
        />
      </Grid>
      {km !== null && a && b ? (
        <Panel>
          <Text selectable style={{ color: c.foreground, fontSize: ui.fs(28), fontWeight: '700' }}>
            {km.toFixed(2)} km · {kmToNm(km).toFixed(2)} NM
          </Text>
          <Text style={{ color: c.foreground, fontSize: ui.fs(16) }}>
            Initial true bearing: {km < 0.001 ? 'undefined (coincident points)' : `${initialBearingDegrees(a, b).toFixed(0)}°`}
            {name ? ` to ${name}` : ''}
          </Text>
        </Panel>
      ) : aLat || aLon || bLat || bLon ? (
        <Text style={{ color: c.destructive }}>Enter valid latitude (−90 to 90) and longitude (−180 to 180) for both points.</Text>
      ) : null}
    </>
  );
}
