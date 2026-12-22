import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Badge, Callout, Panel, Screen, SectionHeading } from '@/components/FieldKit';
import {
  GENERAL_REFERENCE_SECTIONS,
  SAMPLE_RADIO_SCRIPTS,
  SAMPLE_RADIO_SCRIPTS_LABEL,
} from '@/data/general-reference';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

type Side = 'reference' | 'scripts';

export default function QuickReferenceScreen() {
  const [side, setSide] = useState<Side>('reference');
  const colors = useColors();
  const ui = useUi();

  return (
    <Screen
      eyebrow="General reference"
      title="Quick Reference"
      back
      subtitle="Navigation and weather shorthand, plus sample radio wording."
    >
      <Callout title="General reference only — not an operator manual">
        This screen holds general navigation and weather shorthand only. Confirm current charts, NOTAMs, ERSA, CASA rules, and your operator’s approved procedures before flight.
      </Callout>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 14 }}>
        {([
          ['reference', 'Navigation & Weather'],
          ['scripts', 'Sample Radio Wording'],
        ] as const).map(([key, label]) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            accessibilityState={{ selected: side === key }}
            testID={`qrg-side-${key}`}
            onPress={() => setSide(key)}
            style={{
              flex: 1,
              minHeight: 46,
              borderWidth: 3,
              borderColor: colors.ink,
              alignItems: 'center',
              justifyContent: 'center',
              paddingHorizontal: 8,
              backgroundColor: side === key ? colors.primary : colors.secondary,
            }}
          >
            <Text style={{ color: side === key ? colors.primaryForeground : colors.secondaryForeground, fontSize: 12, fontWeight: '700', textAlign: 'center' }}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>

      {side === 'reference' ? (
        GENERAL_REFERENCE_SECTIONS.map((section) => (
          <View key={section.heading}>
            <SectionHeading title={section.heading} detail={section.subtitle} />
            <Panel>
              {section.entries.map(([label, value]) => (
                <View key={label} style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <Text style={{ flex: 1, fontSize: 13, lineHeight: 19, color: colors.mutedForeground }}>{label}</Text>
                  <Text style={{ flex: 1.1, fontSize: 14, lineHeight: 19, fontWeight: '700', textAlign: 'right', color: colors.foreground }}>{value}</Text>
                </View>
              ))}
              <Text style={{ fontSize: 12, lineHeight: 17, color: colors.mutedForeground }}>{section.source}</Text>
            </Panel>
          </View>
        ))
      ) : (
        <>
          <Callout title={SAMPLE_RADIO_SCRIPTS_LABEL} tone="warning">
            {ui.operatingSource === 'recreational'
              ? 'Recreational pilots are not required or authorised to transmit on aviation VHF radio. Shown for general reading only.'
              : 'Sample wording, not from your manual. Confirm your operator’s approved radio script and required licence before transmitting.'}
          </Callout>
          {SAMPLE_RADIO_SCRIPTS.map((script) => (
            <View key={script.id}>
              <SectionHeading title={script.title} detail={script.when} />
              <Panel>
                <Badge tone="warning">{SAMPLE_RADIO_SCRIPTS_LABEL.toUpperCase()}</Badge>
                <Text style={{ fontSize: 14, lineHeight: 21, color: colors.foreground }}>
                  {script.build(Object.fromEntries(script.fields.map(([k, label]) => [k, `[${label}]`])))}
                </Text>
              </Panel>
            </View>
          ))}
        </>
      )}
    </Screen>
  );
}
