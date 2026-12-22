import { router } from 'expo-router';
import { ActionButton, Screen } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { DemoBanner, SourceChooser } from '@/components/SourceChooser';

export default function SettingsHowIFlyScreen() {
  return (
    <Screen title="How I fly" eyebrow="Settings" back subtitle="Choose which limits appear on Aviate.">
      <DemoBanner />
      <CautionBar
        testID="how-i-fly-caution"
        summary="Sources are never mixed and never chosen automatically from GPS."
        detail="Recreational shows a summary of CASA basic rules. Demo ReOC shows an invented read-only example marked DEMO: not for flight. My ReOC profile shows the saved profile version you explicitly activate."
      />
      <SourceChooser showDemoVisibilityToggle />
      <ActionButton secondary icon="user" label="Manage profiles and ReOC" onPress={() => router.push('/settings-profiles')} />
    </Screen>
  );
}
