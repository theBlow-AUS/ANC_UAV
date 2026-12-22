import { Text } from 'react-native';
import { Panel, Screen, Seg } from '@/components/FieldKit';
import { DemoBanner } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { setUi } from '@/lib/ui-store';

export default function SettingsDisplayScreen() {
  const c = useColors();
  const ui = useUi();

  return (
    <Screen title="Display" eyebrow="Settings" back subtitle="Theme, text size, units, and crew priority order.">
      <DemoBanner />
      <Panel>
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700', marginBottom: 8 }}>
          Day is for glare. Night is for the dark. Auto follows the device.
        </Text>
        <Seg label="Mode" value={ui.theme} onChange={(v) => setUi({ theme: v })} options={[['auto', 'Auto'], ['day', 'Day'], ['night', 'Night']]} />
        <Seg label="Text size" value={ui.text} onChange={(v) => setUi({ text: v })} options={[[1, 'Normal'], [1.15, 'Large'], [1.3, 'XL']]} />
        <Seg label="Default distance unit" value={ui.unit} onChange={(v) => setUi({ unit: v })} options={[['km', 'km'], ['nm', 'NM']]} />
        <Seg label="Crew priority order" value={ui.crew} onChange={(v) => setUi({ crew: v })} options={[['solo', 'Solo'], ['multi', 'Multi-crew']]} />
        {!ui.hydrated ? <Text style={{ color: c.mutedForeground, fontWeight: '700', marginTop: 8 }}>Loading saved preferences…</Text> : null}
      </Panel>
    </Screen>
  );
}
