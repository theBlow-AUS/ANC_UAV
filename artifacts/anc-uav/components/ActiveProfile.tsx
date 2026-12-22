import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, DISPLAY, Panel } from '@/components/FieldKit';
import { useEffectiveOperatingSource, useEffectiveViewMode } from '@/components/SourceChooser';
import { CASA_BASICS } from '@/data/casa-basics';
import {
  DEMO_AIRCRAFT,
  DEMO_BANNER_TEXT,
  DEMO_LIMITS,
  DEMO_MANUAL,
  DEMO_OPERATOR,
  DEMO_PROFILE_NAME,
} from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { formatMetres, type Aircraft } from '@/lib/aircraft';
import { findVersion, type OperatingProfile, type ProfileVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

/** Accessible single-line summary of an operator profile version. */
export function operationText(version: ProfileVersion): string {
  const L = version.limits;
  return `${formatMetres(L.maxHeightM)} m AGL · ${formatMetres(L.peopleM)} m people · ${formatMetres(L.verticalFt)} ft / ${formatMetres(L.horizontalM)} m`;
}

/** Compact metric cell: max 4 per row on phones, 6 on tablets, operational text >= 14 px at Normal. */
function MetricCell({
  label,
  value,
  hot = false,
  widthPct,
}: {
  label: string;
  value: string;
  hot?: boolean;
  widthPct: `${number}%`;
}) {
  const c = useColors();
  const ui = useUi();
  return (
    <View style={{ width: widthPct, padding: 3 }}>
      <View
        style={{
          backgroundColor: hot ? c.ink : c.card,
          borderLeftWidth: 5,
          borderLeftColor: hot ? c.signal : c.ink,
          paddingHorizontal: 8,
          paddingVertical: 8,
          gap: 2,
        }}
      >
        <Text
          numberOfLines={2}
          style={{
            color: hot ? c.signal : c.mutedForeground,
            fontSize: ui.fs(14),
            fontWeight: '800',
            lineHeight: ui.fs(17),
          }}
        >
          {label}
        </Text>
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          style={{
            color: hot ? c.background : c.foreground,
            fontFamily: DISPLAY,
            fontWeight: '800',
            fontSize: ui.fs(24),
            lineHeight: ui.fs(28),
          }}
        >
          {value}
        </Text>
      </View>
    </View>
  );
}

function AircraftRow({ aircraft, cols }: { aircraft: Aircraft[]; cols: number }) {
  const c = useColors();
  const ui = useUi();
  if (!aircraft.length) return null;
  const widthPct = `${100 / Math.min(cols, Math.max(2, aircraft.length))}%` as `${number}%`;
  return (
    <View style={{ marginBottom: 8 }}>
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800', marginBottom: 4 }}>
        AIRCRAFT DISTANCES
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3 }}>
        {aircraft.map((a) => (
          <MetricCell key={a.id} label={a.name} value={`${formatMetres(a.distanceM)} m`} widthPct={widthPct} />
        ))}
      </View>
    </View>
  );
}

function inferSeparationJoin(notes?: string): 'or' | 'and' | null {
  if (!notes) return null;
  const lower = notes.toLowerCase();
  if (/\bvertical\b.*\band\b.*\bhorizontal\b|\bhorizontal\b.*\band\b.*\bvertical\b|\b500\s*ft\s+and\s+500\s*m\b/.test(lower)) return 'and';
  if (/\bvertical\b.*\bor\b.*\bhorizontal\b|\bhorizontal\b.*\bor\b.*\bvertical\b|\b500\s*ft\s+or\s+500\s*m\b/.test(lower)) return 'or';
  return null;
}

export function ActiveProfile() {
  const c = useColors();
  const ui = useUi();
  const { doc, hydrated, readBlocked, error } = useProfiles();
  const { source } = useEffectiveOperatingSource();
  const viewMode = useEffectiveViewMode();
  const simple = viewMode === 'simple';

  if (!hydrated || !ui.hydrated) {
    return (
      <Panel>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>Loading operating limits…</Text>
      </Panel>
    );
  }

  // 1. Recreational — CASA basic rules summary
  if (source === 'recreational') {
    const limitWidth = `${100 / (ui.tablet ? 4 : 2)}%` as `${number}%`;
    return (
      <View testID="active-recreational" style={{ marginBottom: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 6 }}>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
            {CASA_BASICS.heading}
          </Text>
          <Badge tone="warning">UNVERIFIED SUMMARY</Badge>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginBottom: 6 }}>
          <MetricCell hot label={simple ? 'Max height above ground level (AGL)' : 'Max AGL'} value="120 m" widthPct={limitWidth} />
          <MetricCell hot label="From people" value="30 m" widthPct={limitWidth} />
          <MetricCell label={simple ? 'Controlled airport (>250 g)' : 'Ctrl airport'} value="5.5 km" widthPct={limitWidth} />
          <MetricCell label={simple ? 'Helicopter landing site (HLS)' : 'HLS'} value="1.4 km" widthPct={limitWidth} />
        </View>
        <View style={{ backgroundColor: c.card, borderLeftWidth: 6, borderLeftColor: c.ink, padding: 10, gap: 4 }}>
          {CASA_BASICS.rules.map((rule, idx) => (
            <Text key={idx} style={{ color: c.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(20) }}>
              • {rule}
            </Text>
          ))}
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), marginTop: 4 }}>
            {CASA_BASICS.label}. {CASA_BASICS.disclaimer}
          </Text>
        </View>
      </View>
    );
  }

  // 2. Demo ReOC — read-only invented example
  if (source === 'demo') {
    const cols = ui.tablet ? 6 : 3;
    const widthPct = `${100 / (ui.tablet ? 4 : 2)}%` as `${number}%`;
    return (
      <View testID="active-demo" style={{ marginBottom: 8 }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 6 }}>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
            {DEMO_OPERATOR} · {DEMO_PROFILE_NAME}
          </Text>
          <Badge tone="warning">{`UNVERIFIED · ${DEMO_BANNER_TEXT}`}</Badge>
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginBottom: 6 }}>
          <MetricCell hot label={simple ? 'Max height above ground level (AGL)' : 'Max AGL'} value={`${formatMetres(DEMO_LIMITS.maxHeightM)} m`} widthPct={widthPct} />
          <MetricCell hot label="From people" value={`${formatMetres(DEMO_LIMITS.peopleM)} m`} widthPct={widthPct} />
          <MetricCell label="Crewed vert" value={`${formatMetres(DEMO_LIMITS.verticalFt)} ft`} widthPct={widthPct} />
          <MetricCell label="Crewed horiz" value={`${formatMetres(DEMO_LIMITS.horizontalM)} m`} widthPct={widthPct} />
        </View>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), marginBottom: 6 }}>
          {DEMO_MANUAL} · Vertical and horizontal separation: check your manual for "or" vs "and".
        </Text>
        <AircraftRow aircraft={[...DEMO_AIRCRAFT]} cols={cols} />
      </View>
    );
  }

  // 3. My ReOC profile
  const matched = findVersion(doc, doc?.activeVersionId ?? null);
  if (readBlocked || !matched) {
    return (
      <View testID="profile-none" style={{ marginBottom: 8 }}>
        <Panel>
          <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(24), textTransform: 'uppercase' }}>
            {readBlocked ? 'Profiles could not load' : 'No profile in use. Choose one.'}
          </Text>
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
            {readBlocked
              ? (error ?? 'Saved profiles could not be read. Nothing has been overwritten.')
              : 'No operating limits are shown. Tap Source above or choose a saved profile version in Settings.'}
          </Text>
          <ActionButton
            icon="settings"
            label={readBlocked ? 'Open Settings to reload' : 'Choose in Settings'}
            onPress={() => router.push('/settings-profiles')}
            testID="profile-open-settings"
          />
        </Panel>
      </View>
    );
  }

  const { profile, version } = matched;
  const L = version.limits;
  const cols = ui.tablet ? 6 : 3;
  const widthPct = `${100 / (ui.tablet ? 4 : 2)}%` as `${number}%`;
  const sepJoin = inferSeparationJoin(version.customOperation);

  return (
    <View testID="active-profile" style={{ marginBottom: 8 }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6, gap: 6 }}>
        <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(18), textTransform: 'uppercase' }}>
          {profile.reoc} · {profile.name} v{version.label}
        </Text>
        <Badge tone="warning">UNVERIFIED</Badge>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -3, marginBottom: 6 }}>
        <MetricCell hot label={simple ? 'Max height above ground level (AGL)' : 'Max AGL'} value={`${formatMetres(L.maxHeightM)} m`} widthPct={widthPct} />
        <MetricCell hot label="From people" value={`${formatMetres(L.peopleM)} m`} widthPct={widthPct} />
        <MetricCell label="Crewed vert" value={`${formatMetres(L.verticalFt)} ft`} widthPct={widthPct} />
        <MetricCell label="Crewed horiz" value={`${formatMetres(L.horizontalM)} m`} widthPct={widthPct} />
      </View>
      <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), marginBottom: 6 }}>
        Crewed separation: {formatMetres(L.verticalFt)} ft vertical {sepJoin ? sepJoin : 'or / and'} {formatMetres(L.horizontalM)} m horizontal
        {sepJoin ? '' : ' (confirm in manual)'}.
        {version.manual ? ` · ${version.manual}` : ''}
      </Text>
      <AircraftRow aircraft={version.aircraft} cols={cols} />
      {version.customOperation ? (
        <Pressable onPress={() => router.push('/settings-profiles')} style={{ marginBottom: 4 }}>
          <Text numberOfLines={2} style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>
            Operation: {version.customOperation}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}
