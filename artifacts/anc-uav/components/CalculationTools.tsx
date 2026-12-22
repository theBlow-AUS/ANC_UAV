import { router } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
import { ActionButton, Callout, Grid, Panel, Seg, TextField, Verdict } from './FieldKit';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';
import { setUi } from '../lib/ui-store';
import { aerodromeComparison, NM, windCheckComparison, type AeroType } from '../lib/airspace';
import { kmToNm, nmToKm } from '../lib/geo';

const number = (value: string) => value.trim() !== '' && Number.isFinite(Number(value)) ? Number(value) : null;

export function DistanceConverter() {
  const c = useColors();
  const [input, setInput] = useState('');
  const [unit, setUnit] = useState<'km' | 'nm'>('km');
  const value = number(input);
  const converted = value === null ? null : unit === 'km' ? kmToNm(value) : nmToKm(value);
  const valid = value !== null && value >= 0 && converted !== null && Number.isFinite(converted);
  return <>
    <Seg label="Input unit" options={[['km', 'Kilometres'], ['nm', 'Nautical miles']]} value={unit} onChange={setUnit} />
    <TextField label={unit === 'km' ? 'Kilometres' : 'Nautical miles'} value={input} onChangeText={setInput}
      keyboardType="decimal-pad" placeholder="0.0" maxLength={24} testID="unit-converter-input" />
    <Text accessibilityLiveRegion="polite" selectable style={{ color: c.foreground, fontSize: 28, fontWeight: '700', marginBottom: 8 }}>
      {valid ? `${converted.toFixed(3)} ${unit === 'km' ? 'NM' : 'km'}` : input.trim() ? 'Enter a finite, non-negative distance.' : 'Enter a distance to convert.'}
    </Text>
    <Text style={{ color: c.mutedForeground, fontSize: 13 }}>1 nautical mile = 1.852 kilometres. Changing the input unit reinterprets the entered value.</Text>
  </>;
}

export function AerodromeDistanceComparison() {
  const c = useColors();
  const ui = useUi();
  const [type, setType] = useState<AeroType>('tower');
  const unit = ui.unit;
  const [input, setInput] = useState('');
  const value = number(input);
  const km = value !== null && value >= 0 ? value * (unit === 'km' ? 1 : NM) : null;
  const result = km !== null && Number.isFinite(km) ? aerodromeComparison(type, km) : null;
  const showRadioLink = ui.operatingSource !== 'recreational';
  return <>
    <Callout title="Distance comparison only">
      Compares your entered distance against general 5.5 km / 3 NM reference values. Not a regulatory ruling, current airspace data, or a determination that a radio call is required or permitted.
    </Callout>
    <Seg label="Nearest aerodrome is" value={type} onChange={setType} options={[['tower', 'Towered'], ['unc', 'Uncontrolled / HLS']]} />
    <Seg label="Input unit" value={unit} onChange={v => setUi({ unit: v })} options={[['km', 'km'], ['nm', 'NM']]} />
    <TextField label={`Distance to aerodrome (${unit})`} value={input} onChangeText={setInput} keyboardType="decimal-pad"
      placeholder="0.0" maxLength={24} testID="navigate-distance" />
    {result ? <Verdict tone={result.tone} glyph={result.glyph} title={result.title} text={result.text}>
      <Text style={{ color: c.foreground, fontWeight: '700', marginVertical: 4 }}>{km!.toFixed(2)} km · {kmToNm(km!).toFixed(2)} NM</Text>
      {result.script && showRadioLink ? <ActionButton secondary label={result.script === 'twr' ? 'Sample tower script' : 'Sample CTAF script'} icon="radio"
        onPress={() => router.navigate({ pathname: '/comms', params: { sc: result.script! } })} /> : null}
    </Verdict> : input.trim() ? <Text style={{ color: c.destructive }}>Enter a finite, non-negative distance.</Text> : null}
    <ActionButton secondary icon="map" label="Measure on map" onPress={() => router.navigate('/map')} />
  </>;
}

export function WindCheckTool() {
  const c = useColors();
  const [limit, setLimit] = useState('');
  const [wind, setWind] = useState('');
  const limitVal = number(limit);
  const windVal = number(wind);
  const validLimit = limitVal !== null && limitVal > 0 && Number.isFinite(limitVal * 3.6);
  const validWind = windVal !== null && windVal >= 0 && Number.isFinite(windVal * 3.6);
  return <>
    <Callout title="User-entered wind comparison">
      Enter your aircraft’s wind limit from its manufacturer manual and the current wind speed. This is a number comparison only and not a go/no-go decision.
    </Callout>
    <Grid cols={2}>
      <TextField label="Aircraft wind limit (m/s)" value={limit} onChangeText={setLimit} keyboardType="decimal-pad" maxLength={24} placeholder="e.g. 10.7" testID="tools-wind-limit" />
      <TextField label="Current wind (m/s)" value={wind} onChangeText={setWind} keyboardType="decimal-pad" maxLength={24} placeholder="e.g. 8" testID="tools-wind" />
    </Grid>
    {limit.trim() && !validLimit ? <Text style={{ color: c.destructive }}>Enter a positive aircraft wind limit in m/s.</Text> : null}
    {wind.trim() && !validWind ? <Text style={{ color: c.destructive }}>Enter a finite, non-negative current wind speed in m/s.</Text> : null}
    {validLimit && validWind ? <Verdict {...windCheckComparison(limitVal, windVal)} /> : null}
    <Panel><Text style={{ color: c.mutedForeground, fontSize: 13 }}>Check manufacturer manuals, gust limits, altitude wind, and your operator’s procedures before flight.</Text></Panel>
  </>;
}
