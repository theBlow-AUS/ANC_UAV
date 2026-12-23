import { router } from 'expo-router';
import { Text } from 'react-native';
import { ActionButton, Callout, Grid, Panel, Seg, TextField, Verdict } from './FieldKit';
import { useEffectiveOperatingSource } from './SourceChooser';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';
import { setUi } from '../lib/ui-store';
import { aerodromeComparison, NM, windCheckComparison, type AeroType } from '../lib/airspace';
import { kmToNm, nmToKm } from '../lib/geo';
import { toolSessionStore, useToolSession } from '../lib/tool-session-store';

const number = (value: string) => value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

export function DistanceConverter() {
  const c = useColors();
  const ui = useUi();
  const { distanceInput: input, distanceUnit: unit } = useToolSession();
  const value = number(input);
  const converted = value === null ? null : unit === 'km' ? kmToNm(value) : nmToKm(value);
  const valid = value !== null && value >= 0 && converted !== null && Number.isFinite(converted);
  return <>
    <Seg label="Input unit" options={[['km', 'Kilometres'], ['nm', 'Nautical miles']]} value={unit} onChange={(v) => toolSessionStore.patch({ distanceUnit: v })} />
    <TextField label={unit === 'km' ? 'Kilometres' : 'Nautical miles'} value={input} onChangeText={(v) => toolSessionStore.patch({ distanceInput: v })}
      keyboardType="decimal-pad" placeholder="0.0" maxLength={24} testID="unit-converter-input" />
    <Text accessibilityLiveRegion="polite" selectable style={{ color: c.foreground, fontSize: ui.fs(28), fontWeight: '700', marginBottom: 8 }}>
      {valid ? `${converted.toFixed(3)} ${unit === 'km' ? 'NM' : 'km'}` : input.trim() ? 'Enter a finite, non-negative distance.' : 'Enter a distance to convert.'}
    </Text>
    <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>1 nautical mile = 1.852 kilometres. Changing the input unit reinterprets the entered value.</Text>
  </>;
}

export function AerodromeDistanceComparison() {
  const c = useColors();
  const ui = useUi();
  const { source } = useEffectiveOperatingSource();
  const { aerodromeType: type, aerodromeInput: input } = useToolSession();
  const unit = ui.unit;
  const value = number(input);
  const km = value !== null && value >= 0 ? value * (unit === 'km' ? 1 : NM) : null;
  const result = km !== null && Number.isFinite(km) ? aerodromeComparison(type, km) : null;
  const showRadioLink = source !== 'recreational';
  return <>
    <Callout title="Distance comparison only">
      Compares your entered distance against general 5.5 km / 3 NM reference values. Not a regulatory ruling, current airspace data, or a determination that a radio call is required or permitted.
    </Callout>
    <Seg label="Nearest aerodrome is" value={type} onChange={(v: AeroType) => toolSessionStore.patch({ aerodromeType: v })} options={[['tower', 'Towered'], ['unc', 'Uncontrolled / HLS']]} />
    <Seg label="Input unit" value={unit} onChange={v => setUi({ unit: v })} options={[['km', 'km'], ['nm', 'NM']]} />
    <TextField label={`Distance to aerodrome (${unit})`} value={input} onChangeText={(v) => toolSessionStore.patch({ aerodromeInput: v })} keyboardType="decimal-pad"
      placeholder="0.0" maxLength={24} testID="navigate-distance" />
    {result ? <Verdict tone={result.tone} glyph={result.glyph} title={result.title} text={result.text}>
      <Text style={{ color: c.foreground, fontWeight: '700', marginVertical: 4 }}>{km!.toFixed(2)} km · {kmToNm(km!).toFixed(2)} NM</Text>
      {result.script && showRadioLink ? <ActionButton secondary label={result.script === 'twr' ? 'Sample tower script' : 'Sample CTAF script'} icon="radio"
        onPress={() => router.navigate({ pathname: '/comms', params: { sc: result.script! } })} /> : null}
    </Verdict> : input.trim() ? <Text style={{ color: c.destructive }}>Enter a finite, non-negative distance.</Text> : null}
    <ActionButton secondary icon="map" label="Measure on map" onPress={() => router.navigate('/navigate')} />
  </>;
}

export function WindCheckTool() {
  const c = useColors();
  const ui = useUi();
  const { windLimit: limit, windCurrent: wind } = useToolSession();
  const limitVal = number(limit);
  const windVal = number(wind);
  const validLimit = limitVal !== null && limitVal > 0 && Number.isFinite(limitVal * 3.6);
  const validWind = windVal !== null && windVal >= 0 && Number.isFinite(windVal * 3.6);
  return <>
    <Callout title="User-entered wind comparison">
      Enter your aircraft’s wind limit from its manufacturer manual and the current wind speed. This is a number comparison only and not a go/no-go decision.
    </Callout>
    <Grid cols={2}>
      <TextField label="Aircraft wind limit (m/s)" value={limit} onChangeText={(v) => toolSessionStore.patch({ windLimit: v })} keyboardType="decimal-pad" maxLength={24} placeholder="e.g. 10.7" testID="tools-wind-limit" />
      <TextField label="Current wind (m/s)" value={wind} onChangeText={(v) => toolSessionStore.patch({ windCurrent: v })} keyboardType="decimal-pad" maxLength={24} placeholder="e.g. 8" testID="tools-wind" />
    </Grid>
    {limit.trim() && !validLimit ? <Text style={{ color: c.destructive }}>Enter a positive aircraft wind limit in m/s.</Text> : null}
    {wind.trim() && !validWind ? <Text style={{ color: c.destructive }}>Enter a finite, non-negative current wind speed in m/s.</Text> : null}
    {validLimit && validWind ? <Verdict {...windCheckComparison(limitVal, windVal)} /> : null}
    <Panel><Text style={{ color: c.mutedForeground, fontSize: ui.fs(14) }}>Check manufacturer manuals, gust limits, altitude wind, and your operator’s procedures before flight.</Text></Panel>
  </>;
}
