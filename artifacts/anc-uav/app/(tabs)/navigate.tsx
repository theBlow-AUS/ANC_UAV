import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Text, View } from 'react-native';
import { ActionButton, Badge, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { OfflineMap } from '@/components/OfflineMap';
import { NearbyPlaces } from '@/components/NearbyPlaces';
import { OfflineTileManager } from '@/components/OfflineTileManager';
import { DemoBanner } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useNavigation } from '@/context/NavigationContext';
import { useOpenAip } from '@/context/OpenAipContext';
import { distanceKm, formatCoordinate, initialBearingDegrees, kmToNm, parseCoordinate, type Coordinate } from '@/lib/geo';
import { formatPositionSummary, requestOneTimeGpsPosition } from '@/lib/location';
import { insideBounds } from '@/lib/navigation';
import type { TileBounds, TileLayerId } from '@/lib/map-tiles';

export default function NavigateScreen() {
  const colors = useColors();
  const { active, sharedPosition, setSharedPosition } = useNavigation();
  const openAip = useOpenAip();
  const [tapTarget, setTapTarget] = useState<'origin' | 'destination'>('origin');
  const [originLatitude, setOriginLatitude] = useState('');
  const [originLongitude, setOriginLongitude] = useState('');
  const [destinationName, setDestinationName] = useState('');
  const [destinationLatitude, setDestinationLatitude] = useState('');
  const [destinationLongitude, setDestinationLongitude] = useState('');
  const [positionError, setPositionError] = useState<string | null>(null);
  const [blockedInSettings, setBlockedInSettings] = useState(false);
  const [gpsBusy, setGpsBusy] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mapLayer, setMapLayer] = useState<TileLayerId>('openfreemap');
  const [satelliteDate, setSatelliteDate] = useState(() => new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString().slice(0, 10));
  const [visibleBounds, setVisibleBounds] = useState<TileBounds | null>(null);
  const [focusBounds, setFocusBounds] = useState<TileBounds | null>(null);

  useEffect(() => {
    const t = setInterval(() => setNowMs(Date.now()), 30000);
    return () => clearInterval(t);
  }, []);

  const origin = useMemo(
    () => parseCoordinate(originLatitude, originLongitude),
    [originLatitude, originLongitude],
  );
  const destination = useMemo(
    () => parseCoordinate(destinationLatitude, destinationLongitude),
    [destinationLatitude, destinationLongitude],
  );
  const measurement =
    origin && destination
      ? {
          kilometres: distanceKm(origin, destination),
          bearing: initialBearingDegrees(origin, destination),
        }
      : null;

  const positionSummary = sharedPosition ? formatPositionSummary(sharedPosition, nowMs) : null;

  function chooseOriginFromMap(p: Coordinate) {
    const lat = formatCoordinate(p.latitude);
    const lon = formatCoordinate(p.longitude);
    setOriginLatitude(lat);
    setOriginLongitude(lon);
    setSharedPosition({
      latitude: p.latitude,
      longitude: p.longitude,
      source: 'map',
      accuracyM: null,
      capturedAt: new Date().toISOString(),
    });
  }

  function chooseDestination(p: Coordinate, name = 'Map-selected point') {
    setDestinationLatitude(formatCoordinate(p.latitude));
    setDestinationLongitude(formatCoordinate(p.longitude));
    setDestinationName(name);
  }

  function setAFromMyPosition() {
    if (!sharedPosition) return;
    setOriginLatitude(formatCoordinate(sharedPosition.latitude));
    setOriginLongitude(formatCoordinate(sharedPosition.longitude));
  }

  async function useCurrentLocation() {
    if (gpsBusy) return;
    setGpsBusy(true);
    setPositionError(null);
    setBlockedInSettings(false);
    try {
      const res = await requestOneTimeGpsPosition();
      if (!res.ok) {
        setPositionError(res.error);
        setBlockedInSettings(res.blockedInSettings);
        return;
      }
      setSharedPosition(res.position);
      setOriginLatitude(formatCoordinate(res.position.latitude));
      setOriginLongitude(formatCoordinate(res.position.longitude));
    } finally {
      setGpsBusy(false);
    }
  }

  async function openDeviceSettings() {
    if (Platform.OS === 'web') return;
    try {
      await Linking.openSettings();
    } catch {
      Alert.alert('Settings unavailable', 'Open device settings and allow location while using the app.');
    }
  }

  return (
    <Screen eyebrow="Position and map" title="Navigate">
      <DemoBanner />
      <CautionBar
        testID="navigate-map-caution"
        summary="Reference map, not an aviation chart. Missing data never means clear."
        detail="OpenStreetMap, topographic and satellite layers contact their named public map hosts directly when online; downloads are saved locally. No map requests go through Replit. OpenAIP airspace/frequency overlays are partial and not for primary navigation or flight planning."
      />

      <Panel>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <Text style={{ color: colors.foreground, fontSize: 16, fontWeight: '800' }}>{active.name}</Text>
          <Badge tone="warning">
            {mapLayer === 'openfreemap' ? 'OSM · REFERENCE' : mapLayer === 'topographic' ? 'TOPO · REFERENCE' : 'SATELLITE · DATED'}
          </Badge>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton label="Tap sets A" secondary={tapTarget !== 'origin'} onPress={() => setTapTarget('origin')} testID="tap-origin-mode" />
          <ActionButton label="Tap sets B" secondary={tapTarget !== 'destination'} onPress={() => setTapTarget('destination')} testID="tap-destination-mode" />
        </View>
        <Text style={{ color: colors.mutedForeground, fontSize: 13 }}>
          Next tap sets {tapTarget === 'origin' ? 'point A' : 'point B'}.
        </Text>
        <OfflineMap
          key={`${active.id}-${active.provenance.retrievedAt}`}
          pack={active}
          origin={origin}
          destination={destination}
          layer={mapLayer}
          satelliteDate={satelliteDate}
          onBoundsChange={setVisibleBounds}
          focusBounds={focusBounds}
          onSelect={(p) => {
            if (openAip.visible) openAip.inspect(p);
            if (tapTarget === 'origin') {
              chooseOriginFromMap(p);
              setTapTarget('destination');
            } else {
              chooseDestination(p);
            }
          }}
        />
        {origin && !insideBounds(origin, active.bounds) ? (
          <Text style={{ color: colors.destructive }}>
            Point A is outside the displayed pack. Coordinate measurement still works; map coverage is unavailable there.
          </Text>
        ) : null}
        {destination && !insideBounds(destination, active.bounds) ? (
          <Text style={{ color: colors.destructive }}>Point B is outside the displayed map’s coverage.</Text>
        ) : null}
      </Panel>

      <SectionHeading title="Shared position" detail="Used across Navigate, Comms lookup, and Tools when requested." />
      <Panel>
        {positionSummary ? (
          <View style={{ gap: 4, marginBottom: 6 }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
              <Badge>{positionSummary.sourceLabel}</Badge>
              {positionSummary.old ? <Badge tone="danger">OLD (&gt;10 MIN)</Badge> : <Badge tone="good">{positionSummary.ageLabel}</Badge>}
            </View>
            <Text selectable style={{ fontSize: 14, fontWeight: '800', color: colors.foreground }}>
              {positionSummary.coordsLabel}
            </Text>
            <Text style={{ fontSize: 12, color: colors.mutedForeground }}>
              {positionSummary.accuracyLabel ? `${positionSummary.accuracyLabel} · ` : ''}
              {positionSummary.ageLabel} · {positionSummary.timeIso}
            </Text>
          </View>
        ) : (
          <Text style={{ fontSize: 13, color: colors.mutedForeground, marginBottom: 6 }}>
            No shared position set yet. Tap Use current location or tap the map.
          </Text>
        )}
        <ActionButton
          label={gpsBusy ? 'Getting GPS…' : 'Use current location'}
          icon="crosshair"
          disabled={gpsBusy}
          onPress={() => void useCurrentLocation()}
          testID="navigate-use-gps"
        />
        {positionError ? (
          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 12, lineHeight: 18, color: colors.destructive }}>{positionError}</Text>
            {blockedInSettings ? <ActionButton label="Open device settings" onPress={openDeviceSettings} secondary /> : null}
          </View>
        ) : null}
      </Panel>

      <SectionHeading title="Measure A to B" detail="Points A and B stay separate unless you choose From my position." />
      <Panel>
        <Text selectable style={{ color: colors.foreground }}>A: {origin ? `${originLatitude}, ${originLongitude}` : 'Not selected'}</Text>
        <Text selectable style={{ color: colors.foreground }}>B: {destination ? `${destinationLatitude}, ${destinationLongitude}${destinationName ? ` · ${destinationName}` : ''}` : 'Not selected'}</Text>
        {sharedPosition ? (
          <ActionButton secondary icon="map-pin" label="Set A from my position" onPress={setAFromMyPosition} testID="navigate-a-from-shared" />
        ) : null}
        {measurement ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 4 }}>
            <Text style={{ fontSize: 26, fontWeight: '800', color: colors.foreground }}>
              {measurement.kilometres.toFixed(2)} km · {kmToNm(measurement.kilometres).toFixed(2)} NM
            </Text>
            <Text style={{ fontSize: 14, color: colors.mutedForeground }}>
              Initial true bearing: {measurement.kilometres < 0.001 ? 'undefined (coincident points)' : `${measurement.bearing.toFixed(0)}°`}
              {destinationName ? ` to ${destinationName}` : ''}
            </Text>
          </View>
        ) : null}
        <ActionButton secondary icon="tool" label="Open distance & bearing tool" onPress={() => router.push('/tool-distance-bearing')} />
      </Panel>

      <SectionHeading title="Nearby aerodromes & localities" detail="Offline reference lookup · no complete coverage claimed" />
      <NearbyPlaces onSelect={(p) => chooseDestination(p.position, p.name)} />

      <SectionHeading title="Map layers" detail="Switch base layer or manage downloads in Settings → Data and storage" />
      <OfflineTileManager
        layer={mapLayer}
        onLayerChange={setMapLayer}
        satelliteDate={satelliteDate}
        onSatelliteDateChange={setSatelliteDate}
        currentBounds={visibleBounds}
        initialBounds={active.bounds}
        onFocusBounds={setFocusBounds}
      />
      <ActionButton secondary icon="database" label="Open Data and storage (packs & OpenAIP)" onPress={() => router.push('/settings-data')} />
    </Screen>
  );
}
