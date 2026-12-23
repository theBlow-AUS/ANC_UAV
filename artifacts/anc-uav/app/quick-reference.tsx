import { router } from 'expo-router';
import { Text, View } from 'react-native';
import { ActionButton, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import { CautionBar } from '@/components/CautionBar';
import { DemoBanner } from '@/components/SourceChooser';
import { GENERAL_REFERENCE_SECTIONS } from '@/data/general-reference';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

export default function QuickReferenceScreen() {
  const colors = useColors();
  const ui = useUi();

  return (
    <Screen
      eyebrow="General reference"
      title="Quick Reference"
      back
      subtitle="Navigation and weather shorthand only."
    >
      <DemoBanner />
      <CautionBar
        testID="qrg-caution"
        summary="General shorthand only — not an operator manual or flight clearance."
        detail="Confirm current charts, NOTAMs, ERSA, CASA rules, and your operator’s approved procedures before flight."
      />

      <View style={{ marginBottom: 4 }}>
        <ActionButton secondary icon="send" label="Operating limits (Aviate)" onPress={() => router.navigate('/')} />
        <ActionButton secondary icon="radio" label="Radio scripts (Comms)" onPress={() => router.navigate('/comms')} />
      </View>

      {GENERAL_REFERENCE_SECTIONS.map((section) => (
        <View key={section.heading}>
          <SectionHeading title={section.heading} detail={section.subtitle} />
          <Panel>
            {section.entries.map(([label, value]) => (
              <View key={label} style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                <Text style={{ flex: 1, fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>{label}</Text>
                <Text style={{ flex: 1.1, fontSize: ui.fs(14), lineHeight: ui.fs(19), fontWeight: '700', textAlign: 'right', color: colors.foreground }}>{value}</Text>
              </View>
            ))}
            <Text style={{ fontSize: ui.fs(14), lineHeight: ui.fs(19), color: colors.mutedForeground }}>{section.source}</Text>
          </Panel>
        </View>
      ))}
    </Screen>
  );
}
