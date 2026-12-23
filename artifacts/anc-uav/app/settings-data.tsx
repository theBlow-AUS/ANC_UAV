import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { getLocalDateOffsetIso } from '@/lib/local-date';
import { ActionButton, Badge, Callout, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { NavigationPacks } from '@/components/NavigationPacks';
import { OfflineTileManager } from '@/components/OfflineTileManager';
import { OpenAipManager } from '@/components/OpenAipManager';
import { DemoBanner } from '@/components/SourceChooser';
import { useAppData } from '@/context/AppDataContext';
import { useNavigation } from '@/context/NavigationContext';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { communityStore, useCommunityAviation } from '@/lib/community-store';
import type { TileLayerId } from '@/lib/map-tiles';
import { parseWeatherCache, WEATHER_CACHE_KEY, WEATHER_CONSENT_KEY, type WeatherSnapshot } from '@/lib/uav-weather';

export default function SettingsDataScreen() {
  const c = useColors();
  const ui = useUi();
  const { activePack, packs, localDocuments } = useAppData();
  const { active } = useNavigation();
  const community = useCommunityAviation();
  const [layer, setLayer] = useState<TileLayerId>('openfreemap');
  const [satDate, setSatDate] = useState(() => getLocalDateOffsetIso(-1));
  const [weatherInfo, setWeatherInfo] = useState<{ snapshot: WeatherSnapshot | null; bytes: number; error: string | null }>({
    snapshot: null,
    bytes: 0,
    error: null,
  });
  const [weatherBusy, setWeatherBusy] = useState(false);

  async function loadWeatherMeta() {
    try {
      const raw = await AsyncStorage.getItem(WEATHER_CACHE_KEY);
      if (!raw) {
        setWeatherInfo({ snapshot: null, bytes: 0, error: null });
        return;
      }
      const snapshot = parseWeatherCache(JSON.parse(raw));
      setWeatherInfo({ snapshot, bytes: raw.length, error: null });
    } catch {
      setWeatherInfo({ snapshot: null, bytes: 0, error: 'Saved weather could not be read.' });
    }
  }

  useEffect(() => {
    void loadWeatherMeta();
  }, []);

  async function clearSavedWeather() {
    setWeatherBusy(true);
    try {
      await AsyncStorage.removeItem(WEATHER_CACHE_KEY);
      await AsyncStorage.removeItem(WEATHER_CONSENT_KEY);
      setWeatherInfo({ snapshot: null, bytes: 0, error: null });
    } finally {
      setWeatherBusy(false);
    }
  }

  return (
    <Screen title="Data and storage" eyebrow="Settings" back subtitle="Offline packs, OpenAIP, community frequencies, maps, and saved weather.">
      <DemoBanner />
      <CautionBar
        testID="data-storage-caution"
        summary="All reference datasets are unverified — missing data does not mean clear."
        detail="Updates contact each named public source directly from this device only when you tap Update. No requests pass through Replit."
      />

      <SectionHeading title="Content packs & documents" detail="Operator manuals, imported packs, and built-in General reference" />
      <Panel>
        <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>{activePack.name}</Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
          Source: {activePack.issuer} · Version {activePack.version} · {packs.length} pack{packs.length === 1 ? '' : 's'} · {localDocuments.length} local document{localDocuments.length === 1 ? '' : 's'}
        </Text>
        <ActionButton icon="folder" label="Manage packs and documents" onPress={() => router.push('/library')} testID="data-open-library" />
      </Panel>

      <SectionHeading title="Community airport frequencies" detail="OurAirports public-domain CSV snapshot" />
      <Panel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          <Badge tone="warning">PUBLIC DOMAIN · UNVERIFIED</Badge>
          <Badge tone="muted">{community.usingBundled ? 'BUNDLED' : 'DOWNLOADED'}</Badge>
        </View>
        <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
          Source: OurAirports (ourairports.com/data)
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
          Retrieved: {community.snapshot.retrievedAt.slice(0, 10)} · {community.snapshot.airports.length} airports · {community.snapshot.frequencies.length} frequencies
        </Text>
        {community.error ? <Callout title="Community data issue" tone="danger">{community.error}</Callout> : null}
        <ActionButton
          icon="refresh-cw"
          label={community.busy ? 'Updating…' : 'Update from OurAirports'}
          disabled={community.busy || community.readBlocked}
          onPress={() => void communityStore.refresh()}
          testID="data-update-community"
        />
      </Panel>

      <SectionHeading title="OpenAIP overlays & details" detail="Optional public Australian exports" />
      <OpenAipManager />

      <SectionHeading title="Navigation reference packs" detail="Bundled Natural Earth overview and imported navigation packs" />
      <NavigationPacks />

      <SectionHeading title="Offline map tiles" detail="Saved map regions on this device" />
      <OfflineTileManager
        layer={layer}
        onLayerChange={setLayer}
        satelliteDate={satDate}
        onSatelliteDateChange={setSatDate}
        currentBounds={null}
        initialBounds={active.bounds}
        onFocusBounds={() => {}}
      />

      <SectionHeading title="Saved weather" detail="Last Open-Meteo non-commercial forecast snapshot" />
      <Panel>
        <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
          Source: Open-Meteo (model forecast, non-commercial)
        </Text>
        {weatherInfo.error ? (
          <Text style={{ color: c.destructive, fontSize: ui.fs(13) }}>{weatherInfo.error}</Text>
        ) : weatherInfo.snapshot ? (
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>
            Retrieved: {weatherInfo.snapshot.retrievedAt.slice(0, 16).replace('T', ' ')} UTC · Size: {(weatherInfo.bytes / 1024).toFixed(1)} KB
          </Text>
        ) : (
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13) }}>No saved weather snapshot on this device.</Text>
        )}
        <ActionButton
          secondary
          icon="trash-2"
          label={weatherBusy ? 'Clearing…' : 'Remove saved weather & consent'}
          disabled={weatherBusy || (!weatherInfo.snapshot && !weatherInfo.error)}
          onPress={() => void clearSavedWeather()}
          testID="data-clear-weather"
        />
      </Panel>
    </Screen>
  );
}
