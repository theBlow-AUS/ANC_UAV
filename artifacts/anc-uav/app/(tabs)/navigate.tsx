import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, Text, View } from 'react-native';
import { getLocalDateOffsetIso } from '@/lib/local-date';
import { CautionBar } from '@/components/CautionBar';
import { ActionButton, Badge, DISPLAY, Panel, Screen } from '@/components/FieldKit';
import { NearbyPlaces } from '@/components/NearbyPlaces';
import { OfflineMap } from '@/components/OfflineMap';
import { OfflineTileManager } from '@/components/OfflineTileManager';
import { DemoBanner } from '@/components/SourceChooser';
import { TrafficBar } from '@/components/TrafficBar';
import { useNavigation } from '@/context/NavigationContext';
import { useOpenAip } from '@/context/OpenAipContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { distanceKm, formatCoordinate, initialBearingDegrees, kmToNm, parseCoordinate, type Coordinate } from '@/lib/geo';
import { formatPositionSummary, requestOneTimeGpsPosition } from '@/lib/location';
import type { TileBounds, TileLayerId } from '@/lib/map-tiles';
import { insideBounds } from '@/lib/navigation';

type NavDrawer = 'measure' | 'layers' | null;

export default function NavigateScreen() {
  const colors = useColors();
  const ui = useUi();
  const { active, sharedPosition, setSharedPosition } = useNavigation();
  const openAip = useOpenAip();
  const [tapTarget, setTapTarget] = useState<'origin' | 'destination'>('origin');
  const [drawer, setDrawer] = useState<NavDrawer>('measure');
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
  const [satelliteDate, setSatelliteDate] = useState(() => getLocalDateOffsetIso(-1));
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
    setOriginLatitude(formatCoordinate(p.latitude));
    setOriginLongitude(formatCoordinate(p.longitude));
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
    <Screen eyebrow="Position and map" title="Navigate" footer={<TrafficBar />}>
      <DemoBanner />
      <CautionBar
        testID="navigate-map-caution"
        summary="Reference map, not an aviation chart. Missing data never means clear."
        detail="OpenStreetMap, topographic and satellite layers contact their named public map hosts directly when online; downloads are saved locally. No map requests go through Replit. OpenAIP airspace/frequency overlays are partial and not for primary navigation or flight planning."
      />

      {/* Map takes most of the screen */}
      <Panel style={{ marginBottom: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 }}>
          <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>{active.name}</Text>
          <Badge tone="warning">
            {mapLayer === 'openfreemap' ? 'OSM · REFERENCE' : mapLayer === 'topographic' ? 'TOPO · REFERENCE' : 'SATELLITE · DATED'}
          </Badge>
        </View>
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
            } else {
              chooseDestination(p);
            }
          }}
        />
        {positionSummary ? (
          <Text style={{ color: colors.foreground, fontSize: ui.fs(14), fontWeight: '700' }} testID="shared-position-summary">
            {positionSummary.sourceLabel} · {positionSummary.coordsLabel}
            {positionSummary.accuracyLabel ? ` · ${positionSummary.accuracyLabel}` : ''} · {positionSummary.ageLabel}
          </Text>
        ) : (
          <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
            No position set. Tap My position or tap the map.
          </Text>
        )}
      </Panel>

      {/* Thumb-reach strip: My position, Measure, Layers */}
      <View style={{ flexDirection: 'row', gap: 6, marginBottom: 10 }} testID="navigate-thumb-bar">
        <Pressable
          accessibilityRole="button"
          onPress={() => void useCurrentLocation()}
          disabled={gpsBusy}
          testID="use-current-location"
          style={{
            flex: 1,
            minHeight: 56,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: colors.signal,
            borderWidth: 2,
            borderColor: colors.ink,
            paddingHorizontal: 6,
          }}
        >
          <Feather name="crosshair" size={18} color={colors.onSignal} />
          <Text style={{ color: colors.onSignal, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
            {gpsBusy ? 'Locating…' : 'My position'}
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setDrawer(drawer === 'measure' ? null : 'measure')}
          testID="navigate-measure-toggle"
          style={{
            flex: 1,
            minHeight: 56,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: drawer === 'measure' ? colors.ink : colors.card,
            borderWidth: 2,
            borderColor: colors.ink,
            paddingHorizontal: 6,
          }}
        >
          <Feather name="compass" size={18} color={drawer === 'measure' ? colors.background : colors.foreground} />
          <Text style={{ color: drawer === 'measure' ? colors.background : colors.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
            Measure
          </Text>
        </Pressable>

        <Pressable
          accessibilityRole="button"
          onPress={() => setDrawer(drawer === 'layers' ? null : 'layers')}
          testID="navigate-layers-toggle"
          style={{
            flex: 1,
            minHeight: 56,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            backgroundColor: drawer === 'layers' ? colors.ink : colors.card,
            borderWidth: 2,
            borderColor: colors.ink,
            paddingHorizontal: 6,
          }}
        >
          <Feather name="layers" size={18} color={drawer === 'layers' ? colors.background : colors.foreground} />
          <Text style={{ color: drawer === 'layers' ? colors.background : colors.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
            Layers
          </Text>
        </Pressable>
      </View>

      {positionError ? (
        <Panel>
          <Text style={{ color: colors.destructive, fontSize: ui.fs(14), fontWeight: '700' }}>{positionError}</Text>
          {blockedInSettings && Platform.OS !== 'web' ? (
            <ActionButton label="Open device Settings" icon="settings" secondary onPress={openDeviceSettings} />
          ) : null}
        </Panel>
      ) : null}

      {/* Measure drawer: km, NM and true bearing together */}
      {drawer === 'measure' ? (
        <Panel>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <View style={{ flex: 1 }}>
              <ActionButton label="Tap sets A" secondary={tapTarget !== 'origin'} onPress={() => setTapTarget('origin')} testID="tap-origin-mode" />
            </View>
            <View style={{ flex: 1 }}>
              <ActionButton label="Tap sets B" secondary={tapTarget !== 'destination'} onPress={() => setTapTarget('destination')} testID="tap-destination-mode" />
            </View>
          </View>
          {sharedPosition ? (
            <ActionButton label="Set A from my position" icon="map-pin" secondary onPress={setAFromMyPosition} testID="set-a-from-position" />
          ) : null}
          {measurement ? (
            <View style={{ borderTopWidth: 2, borderTopColor: colors.border, paddingTop: 8, gap: 4 }} testID="navigate-measurement">
              <Text style={{ color: colors.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(24) }}>
                {measurement.kilometres.toFixed(2)} km · {kmToNm(measurement.kilometres).toFixed(2)} NM · {Math.round(measurement.bearing)}° true
              </Text>
              <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
                Initial true bearing · A {originLatitude}, {originLongitude} → B {destinationName || `${destinationLatitude}, ${destinationLongitude}`}
              </Text>
            </View>
          ) : (
            <Text style={{ color: colors.mutedForeground, fontSize: ui.fs(14) }}>
              Tap the map or use My position to set A and B. Distance (km & NM) and initial true bearing appear together here.
            </Text>
          )}
          {origin && !insideBounds(origin, active.bounds) ? (
            <Text style={{ color: colors.destructive, fontSize: ui.fs(14) }}>
              Point A is outside the active navigation pack’s coverage bounds.
            </Text>
          ) : null}
        </Panel>
      ) : null}

      {/* Layers drawer */}
      {drawer === 'layers' ? (
        <View>
          <OfflineTileManager
            layer={mapLayer}
            onLayerChange={setMapLayer}
            satelliteDate={satelliteDate}
            onSatelliteDateChange={setSatelliteDate}
            currentBounds={visibleBounds}
            initialBounds={active.bounds}
            onFocusBounds={setFocusBounds}
          />
          <Panel>
            <ActionButton
              secondary
              icon="database"
              label="Manage packs & OpenAIP in Data and storage"
              onPress={() => router.push('/settings-data')}
            />
          </Panel>
        </View>
      ) : null}

      {/* Nearby places under the map */}
      <NearbyPlaces onSelect={(place) => chooseDestination(place.position, place.name)} />
    </Screen>
  );
}
