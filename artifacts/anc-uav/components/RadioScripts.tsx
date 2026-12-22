import * as Clipboard from 'expo-clipboard';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, DISPLAY, Grid, TextField } from '@/components/FieldKit';
import { SAMPLE_RADIO_SCRIPTS, SAMPLE_RADIO_SCRIPTS_LABEL } from '@/data/general-reference';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

/** Sample aviation radio scripts with live fill-in. Single definition in data/general-reference.ts. */
export function RadioScripts() {
  const c = useColors();
  const ui = useUi();
  const { sc } = useLocalSearchParams<{ sc?: string }>();
  const [open, setOpen] = useState<string>(sc ?? 'ctaf');
  const [lastSc, setLastSc] = useState(sc);
  if (sc !== lastSc) { setLastSc(sc); if (sc) setOpen(sc); }
  const [vals, setVals] = useState<Record<string, string>>({});
  const [copied, setCopied] = useState('');
  const [copyError, setCopyError] = useState('');

  const text = (s: (typeof SAMPLE_RADIO_SCRIPTS)[number]) =>
    s.build(Object.fromEntries(s.fields.map(([k, label]) => [k, vals[s.id + k]?.trim() || `[${label}]`])));

  return (
    <View>
      <View style={{ marginBottom: 8, gap: 6 }}>
        <Badge tone="warning">{SAMPLE_RADIO_SCRIPTS_LABEL.toUpperCase()}</Badge>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
          {`${SAMPLE_RADIO_SCRIPTS_LABEL}. Verify against your operator’s approved procedures and confirm you hold the required radio licence before transmitting.`}
        </Text>
      </View>
      <Grid cols={ui.wide ? 2 : 1}>
        {SAMPLE_RADIO_SCRIPTS.map((s) => {
          const on = open === s.id || ui.wide;
          return (
            <View key={s.id} style={{ marginBottom: 12, backgroundColor: c.card, borderLeftWidth: 8, borderLeftColor: open === s.id ? c.signal : c.ink }}>
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: on }} onPress={() => setOpen(open === s.id ? '' : s.id)} style={{ padding: 14, gap: 2 }}>
                <Text style={{ color: c.foreground, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(28), textTransform: 'uppercase' }}>{s.title}</Text>
                <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>{s.when}</Text>
              </Pressable>
              {on ? (
                <View style={{ paddingHorizontal: 14, paddingBottom: 4 }}>
                  {s.fields.map(([k, label]) => (
                    <TextField key={k} label={label} value={vals[s.id + k] ?? ''} onChangeText={(t) => setVals((p) => ({ ...p, [s.id + k]: t }))} />
                  ))}
                  <Text selectable style={{ color: c.foreground, fontSize: ui.fs(22), lineHeight: ui.fs(29), fontWeight: '700', marginBottom: 12 }}>{text(s)}</Text>
                  <ActionButton secondary icon="copy" label={copied === s.id ? 'Copied' : 'Copy script'}
                    onPress={async () => { setCopyError(''); try { await Clipboard.setStringAsync(text(s)); setCopied(s.id); setTimeout(() => setCopied(''), 1400); } catch { setCopyError(s.id); } }} />
                  {copyError === s.id ? <Text accessibilityRole="alert" style={{ color: c.destructive, marginBottom: 12 }}>Could not copy. Select the script text to copy it manually.</Text> : null}
                </View>
              ) : null}
            </View>
          );
        })}
      </Grid>
    </View>
  );
}
