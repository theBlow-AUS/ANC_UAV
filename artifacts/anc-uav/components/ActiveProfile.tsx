import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY, Grid, Hazard, Panel, Tile } from '@/components/FieldKit';
import { AircraftTiles } from '@/components/AircraftKit';
import { useEffectiveOperatingSource } from '@/components/SourceChooser';
import { CASA_BASICS } from '@/data/casa-basics';
import {
  DEMO_AIRCRAFT,
  DEMO_BANNER_TEXT,
  DEMO_LIMITS,
  DEMO_MANUAL,
  DEMO_OPERATOR,
  DEMO_PROCEDURES,
  DEMO_PROFILE_NAME,
} from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { formatMetres } from '@/lib/aircraft';
import { findVersion, type ProfileVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

export function operationText(v: Pick<ProfileVersion, 'operationType' | 'customOperation'>) {
  return v.operationType === 'CUSTOM' ? `Custom: ${v.customOperation}` : v.operationType;
}

const openSettings = () => router.navigate('/settings');
const openBlankNewProfile = () => router.navigate({ pathname: '/settings', params: { createProfile: '1' } });

/** Aviate: shows limits and procedures strictly for the chosen source — never mixes sources or shows limits before hydration. */
export function ActiveProfile() {
  const c = useColors();
  const ui = useUi();
  const { doc, hydrated, readBlocked, error } = useProfiles();
  const { source } = useEffectiveOperatingSource();
  const cols = ui.wide ? 4 : 2;

  if (!hydrated || !ui.hydrated) {
    return (
      <View testID="profile-loading" accessibilityLabel="Loading saved operating settings" style={{ marginBottom: 12, gap: 8 }}>
        <View style={{ height: ui.fs(80), backgroundColor: c.card, borderLeftWidth: 8, borderLeftColor: c.border, opacity: 0.6 }} />
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(15), fontWeight: '700' }}>Loading saved settings. No limits are shown until saved data has loaded.</Text>
      </View>
    );
  }

  if (source === 'recreational') {
    return (
      <View testID="source-recreational-card" style={{ marginBottom: 12, gap: 10 }}>
        <View
          style={{
            backgroundColor: c.card,
            borderLeftWidth: 8,
            borderLeftColor: c.ink,
            padding: 12,
            gap: 6,
          }}
        >
          <Badge tone="muted">{CASA_BASICS.label}</Badge>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(26), textTransform: 'uppercase' }}>
            {CASA_BASICS.heading}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }}>
            {CASA_BASICS.disclaimer}
          </Text>
          <View style={{ gap: 6, marginTop: 4 }}>
            {CASA_BASICS.rules.map((rule) => (
              <Text key={rule} style={{ color: c.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(20), fontWeight: '700' }}>
                {`• ${rule}`}
              </Text>
            ))}
          </View>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12), lineHeight: ui.fs(17), marginTop: 4 }}>
            {CASA_BASICS.sourceNote}
          </Text>
        </View>
        <Hazard title="Crewed aircraft nearby">{CASA_BASICS.crewedAircraftNearby}</Hazard>
      </View>
    );
  }

  if (source === 'demo') {
    return (
      <View testID="source-demo-card" style={{ marginBottom: 12, gap: 10 }}>
        <View
          style={{
            backgroundColor: c.card,
            borderLeftWidth: 8,
            borderLeftColor: c.signal,
            padding: 12,
            gap: 6,
          }}
        >
          <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>{DEMO_OPERATOR}</Text>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(28), textTransform: 'uppercase' }}>
            {DEMO_PROFILE_NAME}
          </Text>
          <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
            {`Manual: ${DEMO_MANUAL}`}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '700' }}>
            {`Aerodromes: ${DEMO_LIMITS.aerodromes}\nConditions: ${DEMO_LIMITS.conditions}\nWind & temperature: ${DEMO_LIMITS.windAndTemperature}\nBattery: ${DEMO_LIMITS.battery}`}
          </Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 }}>
            <ActionButton
              secondary
              icon="file-text"
              label="Demo ReOC record"
              onPress={() => router.push({ pathname: '/reoc-details', params: { demo: '1' } })}
              testID="open-demo-reoc-details"
            />
            <ActionButton
              icon="plus"
              label="Set up my own"
              onPress={openBlankNewProfile}
              testID="demo-setup-my-own"
            />
          </View>
        </View>

        <Grid cols={cols}>
          <Tile hot label="Max height AGL" value={formatMetres(DEMO_LIMITS.maxHeightM)} unit="m" />
          <Tile hot label="From people" value={formatMetres(DEMO_LIMITS.peopleM)} unit="m" />
          <Tile label="Crewed aircraft vertical" value={formatMetres(DEMO_LIMITS.verticalFt)} unit="ft" />
          <Tile label="Crewed aircraft horizontal" value={formatMetres(DEMO_LIMITS.horizontalM)} unit="m" />
        </Grid>

        <AircraftTiles aircraft={[...DEMO_AIRCRAFT]} onOpenSettings={openBlankNewProfile} />

        <Panel>
          <Badge tone="warning">{DEMO_BANNER_TEXT}</Badge>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(22), textTransform: 'uppercase' }}>
            Demo procedures
          </Text>
          {DEMO_PROCEDURES.map((proc) => (
            <View key={proc.title} style={{ borderTopWidth: 1, borderTopColor: c.border, paddingTop: 8, gap: 3 }}>
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '800' }}>{proc.title}</Text>
              <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), lineHeight: ui.fs(19) }}>{proc.body}</Text>
            </View>
          ))}
        </Panel>
      </View>
    );
  }

  const matched = findVersion(doc, doc?.activeVersionId ?? null);
  if (readBlocked || !matched) {
    return (
      <View testID="profile-none" style={{ marginBottom: 12 }}>
        <Panel>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(28), textTransform: 'uppercase' }}>
            {readBlocked ? 'Profiles could not load' : 'No profile in use. Choose one.'}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(15), fontWeight: '700' }}>
            {readBlocked
              ? (error ?? 'Saved profiles could not be read. Nothing has been overwritten.')
              : 'No operating limits are shown. Choose a saved profile version in Settings, or switch to Recreational or Demo ReOC above.'}
          </Text>
          <ActionButton icon="settings" label={readBlocked ? 'Open Settings to reload' : 'Choose in Settings'} onPress={openSettings} testID="profile-open-settings" />
        </Panel>
      </View>
    );
  }
  const { profile, version } = matched;
  const L = version.limits;
  const labelLine = [profile.reoc, version.manual || profile.name, `version ${version.label}`].join(', ');
  return (
    <View testID="active-profile">
      <View accessible accessibilityLabel={`In use: ${labelLine}`}
        style={{ backgroundColor: c.card, borderLeftWidth: 8, borderLeftColor: c.signal, padding: 12, marginBottom: 10, gap: 4 }}>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800' }}>{labelLine}</Text>
        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(30), lineHeight: ui.fs(32), textTransform: 'uppercase' }}>{profile.name}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <Badge>{operationText(version)}</Badge>
          <Badge>{`Version ${version.label}`}</Badge>
        </View>
        <Text style={{ color: c.foreground, fontSize: ui.fs(14), fontWeight: '700' }}>
          {version.manual ? `Manual: ${version.manual}` : 'No manual reference entered.'}
          {version.effectiveNote ? `\nEffective: ${version.effectiveNote}` : ''}
        </Text>
        <ActionButton
          secondary
          icon="file-text"
          label="ReOC details"
          onPress={() => router.push({ pathname: '/reoc-details', params: { reoc: profile.reoc } })}
          testID="active-profile-reoc-details"
        />
      </View>
      <Badge tone="warning">OPERATOR-CONFIGURED · UNVERIFIED</Badge>
      <View style={{ height: 8 }} />
      <Grid cols={cols}>
        <Tile hot label="Max height AGL" value={formatMetres(L.maxHeightM)} unit="m" />
        <Tile hot label="From people" value={formatMetres(L.peopleM)} unit="m" />
        <Tile label="Crewed aircraft vertical" value={formatMetres(L.verticalFt)} unit="ft" />
        <Tile label="Crewed aircraft horizontal" value={formatMetres(L.horizontalM)} unit="m" />
      </Grid>
      <AircraftTiles aircraft={version.aircraft} onOpenSettings={openSettings} />
      <Panel>
        <Badge tone="muted">PROCEDURES</Badge>
        <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
          Not recorded from your manual
        </Text>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(12), fontWeight: '800', marginTop: 4 }}>
          CASA general rule
        </Text>
        <Text style={{ color: c.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(20) }}>
          {`Crewed aircraft nearby: ${CASA_BASICS.crewedAircraftNearby}`}
        </Text>
      </Panel>
      {error ? <Callout title="Profiles" tone="danger">{error}</Callout> : null}
    </View>
  );
}
