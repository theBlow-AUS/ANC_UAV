import { router } from 'expo-router';
import { Text } from 'react-native';
import { ActionButton, Panel, Screen, SectionHeading, Seg } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { DemoBanner, SourceChooser, useEffectiveViewMode } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { setUi } from '@/lib/ui-store';

export default function SettingsHowIFlyScreen() {
  const c = useColors();
  const ui = useUi();
  const viewMode = useEffectiveViewMode();

  return (
    <Screen title="How I fly" eyebrow="Settings" back subtitle="Choose which limits appear on Aviate and your screen layout.">
      <DemoBanner />
      <CautionBar
        testID="how-i-fly-caution"
        summary="Sources are never mixed and never chosen automatically from GPS."
        detail="Recreational shows a summary of CASA basic rules. Demo ReOC shows an invented read-only example marked DEMO: not for flight. My ReOC profile shows the saved profile version you explicitly activate."
      />
      <SourceChooser showDemoVisibilityToggle />

      <SectionHeading title="View density" detail="Changes order, wording, and density only — everything stays reachable." />
      <Panel>
        <Seg
          label="Simple or Full view"
          value={viewMode}
          onChange={(v) => setUi({ viewMode: v, viewModeExplicit: true })}
          options={[
            ['simple', 'Simple'],
            ['full', 'Full'],
          ]}
        />
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), lineHeight: ui.fs(20) }}>
          Simple spells out terms at first use (such as above ground level (AGL)) and puts nearby airports and scripts first in Comms. Full shows operational density. This choice never implies you are qualified, licensed, or approved.
        </Text>
      </Panel>

      <ActionButton secondary icon="user" label="Manage profiles and ReOC" onPress={() => router.push('/settings-profiles')} />
    </Screen>
  );
}
