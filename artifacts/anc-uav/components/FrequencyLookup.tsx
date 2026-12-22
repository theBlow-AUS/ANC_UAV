import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { useNavigation } from '../context/NavigationContext';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';
import { insideBounds, lookupFrequencies, parseQueryUtc } from '../lib/navigation';
import { ActionButton, Badge, Callout, Panel, SectionHeading, TextField } from './FieldKit';
import { SourceDetails } from './NavigationPacks';

export type FrequencyLookupResult = ReturnType<typeof lookupFrequencies>[number];

function serviceLabel(service: string) {
  return service === 'AREA_FREQUENCY' ? 'AREA FREQUENCY' : service;
}

/** True when a frequency record's lower altitude bound starts at a Flight Level (FL). */
export function startsAtFlightLevel(result: FrequencyLookupResult): boolean {
  const alt = result.frequency.applicability.altitude;
  if ('reference' in alt) return alt.reference === 'FL';
  return alt.lower.reference === 'FL';
}

/** Filter and partition area frequency records — returns empty until a position or search term is entered. */
export function filterAreaFrequencyResults(params: {
  rows: readonly FrequencyLookupResult[];
  hasPosition: boolean;
  searchText: string;
}) {
  const q = params.searchText.trim().toLowerCase();
  if (!params.hasPosition && !q) {
    return { gated: true as const, surface: [] as FrequencyLookupResult[], flightLevel: [] as FrequencyLookupResult[], excludedCount: 0, totalMatching: 0 };
  }
  const active = params.rows.filter((r) => r.state !== 'outside');
  const excludedCount = params.rows.length - active.length;
  const matched = q
    ? active.filter((r) =>
        `${r.frequency.label} ${r.frequency.frequencyMHz} ${r.frequency.service} ${r.pack.name}`
          .toLowerCase()
          .includes(q),
      )
    : active;
  const flightLevel = matched.filter(startsAtFlightLevel);
  const surface = matched.filter((r) => !startsAtFlightLevel(r));
  return {
    gated: false as const,
    surface,
    flightLevel,
    excludedCount,
    totalMatching: matched.length,
  };
}

function FrequencyRecordCard({ item, utc }: { item: FrequencyLookupResult; utc: string }) {
  const colors = useColors();
  const ui = useUi();
  const [showDetails, setShowDetails] = useState(false);
  const { frequency: f, pack, state, reasons } = item;
  const labelStyle = { color: colors.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(20) };

  return (
    <Panel>
      <Text style={{ color: colors.primary, fontSize: ui.fs(20), fontWeight: '800' }}>
        {f.frequencyMHz} MHz · {serviceLabel(f.service)}
      </Text>
      <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '700' }}>{f.label}</Text>
      <Text style={labelStyle}>
        {state === 'matches' ? 'Matches imported rules (unverified)' : 'Possible — check conditions'} · {pack.name}
      </Text>
      {reasons.length ? <Text style={{ ...labelStyle, color: colors.destructive }}>{reasons.join(' · ')}</Text> : null}
      <ActionButton
        secondary
        label={showDetails ? 'Hide details' : 'Details'}
        onPress={() => setShowDetails((v) => !v)}
        testID={`freq-details-${f.id}`}
      />
      {showDetails ? (
        <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 4 }}>
          <Text style={labelStyle}>
            Area: {f.applicability.area.kind === 'circle'
              ? `${f.applicability.area.radiusKm} km from ${f.applicability.area.centre.latitude}, ${f.applicability.area.centre.longitude}`
              : `${f.applicability.area.ring.length}-vertex polygon`}
          </Text>
          <Text style={labelStyle}>
            Altitude: {'reference' in f.applicability.altitude
              ? `${f.applicability.altitude.lower}–${f.applicability.altitude.upper} ${f.applicability.altitude.reference === 'FL' ? 'FL' : `ft ${f.applicability.altitude.reference}`}`
              : `${f.applicability.altitude.lower.value} ${f.applicability.altitude.lower.reference === 'FL' ? 'FL' : `ft ${f.applicability.altitude.lower.reference}`} – ${f.applicability.altitude.upper.value} ${f.applicability.altitude.upper.reference === 'FL' ? 'FL' : `ft ${f.applicability.altitude.upper.reference}`}`}
          </Text>
          <Text style={labelStyle}>
            UTC: {f.applicability.activeUtc.length ? f.applicability.activeUtc.map((t) => `${t.from} → ${t.to}`).join('; ') : 'H24 within source validity'}
          </Text>
          <SourceDetails source={f.provenance} utc={utc} />
        </View>
      ) : null}
    </Panel>
  );
}

const INITIAL_LIMIT = 5;

export function FrequencyLookup() {
  const colors = useColors();
  const ui = useUi();
  const { packs, query, setQuery, ready, error, liveTime, setLiveTime, altitudeInput, setAltitudeInput } = useNavigation();
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(INITIAL_LIMIT);
  const [showFl, setShowFl] = useState(false);
  const [showFilters, setShowFilters] = useState(false);

  const rows = useMemo(() => (ready ? lookupFrequencies(packs, query) : []), [ready, packs, query]);
  const filtered = useMemo(
    () => filterAreaFrequencyResults({ rows, hasPosition: Boolean(query.position), searchText: search }),
    [rows, query.position, search],
  );
  const anyData = packs.some((p) => p.coverage.frequencies !== 'absent');
  const labelStyle = { color: colors.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(20) };

  return (
    <View testID="area-frequency-lookup">
      <SectionHeading
        title="Area frequency lookup"
        detail="Installed reference geometry only — enter a position or search term to view matching records."
      />
      <Panel>
        <Badge tone="warning">{anyData ? 'IMPORTED REFERENCE · UNVERIFIED' : 'NO SPATIAL PACK IMPORTED'}</Badge>
        <Text style={labelStyle}>
          Position: {query.position ? `${query.position.latitude.toFixed(5)}, ${query.position.longitude.toFixed(5)}` : 'Not set'}
        </Text>
        <TextField
          label="Search area, airspace, or frequency"
          value={search}
          onChangeText={(t: string) => { setSearch(t); setLimit(INITIAL_LIMIT); }}
          placeholder="e.g. Sydney, 124.55, FIA"
          testID="area-lookup-search"
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          <ActionButton label="Set position in Navigate" icon="compass" secondary onPress={() => router.navigate('/navigate')} testID="area-set-position" />
          <ActionButton label={showFilters ? 'Hide altitude / UTC' : 'Altitude / UTC'} secondary onPress={() => setShowFilters((v) => !v)} testID="area-filters-toggle" />
        </View>
        {showFilters ? (
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 8, gap: 6 }}>
            <TextField
              label={query.altitudeReference === 'FL' ? 'Flight level (not feet)' : `Altitude in feet ${query.altitudeReference}`}
              value={altitudeInput}
              onChangeText={(value) => {
                setAltitudeInput(value);
                const n = Number(value);
                setQuery({ ...query, altitude: value.trim() && Number.isFinite(n) && n >= -2000 && n <= 100000 ? n : null });
              }}
              placeholder="Unknown"
              keyboardType="numbers-and-punctuation"
              testID="lookup-altitude"
            />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7 }}>
              {(['AMSL', 'AGL', 'FL'] as const).map((reference) => (
                <ActionButton
                  key={reference}
                  label={reference}
                  secondary={query.altitudeReference !== reference}
                  onPress={() => { setAltitudeInput(''); setQuery({ ...query, altitudeReference: reference, altitude: null }); }}
                  testID={`lookup-datum-${reference}`}
                />
              ))}
            </View>
            <Text style={labelStyle}>Evaluated UTC: {query.utc} · {liveTime ? 'device clock' : 'planned time'}</Text>
            <ActionButton
              label={liveTime ? 'Use planned UTC' : 'Use live device UTC'}
              secondary
              onPress={() => { setQuery({ ...query, utc: new Date().toISOString() }); setLiveTime(!liveTime); }}
            />
            {!liveTime ? (
              <TextField
                label="Planned UTC ISO 8601"
                value={query.utc}
                autoCapitalize="none"
                onChangeText={(utc) => setQuery({ ...query, utc })}
                placeholder="2026-11-09T12:00:00Z"
                testID="lookup-utc"
              />
            ) : null}
            {!liveTime && !Number.isFinite(parseQueryUtc(query.utc)) ? (
              <Text style={{ color: colors.destructive, fontSize: ui.fs(14) }}>Include a full ISO date and explicit UTC Z or offset.</Text>
            ) : null}
          </View>
        ) : null}
        {error ? <Text style={{ color: colors.destructive, fontSize: ui.fs(14) }}>Stored packs could not be loaded.</Text> : null}
        {query.position && packs.some((p) => !insideBounds(query.position!, p.bounds)) ? (
          <Text style={{ color: colors.destructive, fontSize: ui.fs(14) }}>Position is outside one or more pack bounds.</Text>
        ) : null}
      </Panel>

      {filtered.gated ? (
        <Panel>
          <Text style={labelStyle} testID="area-lookup-gated">
            No area records shown until a position is set in Navigate or a search term is entered. Incident FCTAF is never inferred from GPS.
          </Text>
        </Panel>
      ) : (
        <>
          <Text style={{ ...labelStyle, marginBottom: 6 }} testID="area-lookup-count">
            {filtered.totalMatching} matching record{filtered.totalMatching === 1 ? '' : 's'}
            {filtered.excludedCount > 0 ? ` (${filtered.excludedCount} outside current bounds/rules)` : ''} · showing {Math.min(limit, filtered.surface.length)} of {filtered.surface.length} surface/altitude records.
          </Text>

          {filtered.surface.length === 0 && filtered.flightLevel.length === 0 ? (
            <Callout title="No matching area records">
              {anyData
                ? 'No matching records in installed packs. Missing data does not mean clear airspace or no radio requirement.'
                : 'No spatial applicability pack imported. Use Nearby airports above for community reference discovery.'}
            </Callout>
          ) : null}

          {filtered.surface.slice(0, limit).map((item) => (
            <FrequencyRecordCard key={`${item.pack.id}-${item.frequency.id}`} item={item} utc={query.utc} />
          ))}

          {filtered.surface.length > limit ? (
            <ActionButton
              secondary
              label={`Show more (${filtered.surface.length - limit} remaining of ${filtered.surface.length})`}
              onPress={() => setLimit((n) => n + 10)}
              testID="area-lookup-show-more"
            />
          ) : null}

          {filtered.flightLevel.length > 0 ? (
            <Panel>
              <Text style={{ color: colors.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="area-fl-group">
                Flight-level records (starting at FL): {filtered.flightLevel.length} record{filtered.flightLevel.length === 1 ? '' : 's'}
              </Text>
              <ActionButton
                secondary
                label={showFl ? 'Hide flight-level records' : `Show ${filtered.flightLevel.length} flight-level records`}
                onPress={() => setShowFl((v) => !v)}
                testID="area-fl-toggle"
              />
              {showFl
                ? filtered.flightLevel.map((item) => (
                    <FrequencyRecordCard key={`${item.pack.id}-${item.frequency.id}`} item={item} utc={query.utc} />
                  ))
                : null}
            </Panel>
          ) : null}
        </>
      )}
    </View>
  );
}
