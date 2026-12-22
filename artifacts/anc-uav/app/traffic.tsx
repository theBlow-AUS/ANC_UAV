import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, Badge, DISPLAY, Panel, TextField } from '@/components/FieldKit';
import { useEffectiveOperatingSource } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { resolveTrafficContent, useFlightProcedures } from '@/lib/flight-procedures';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

function fillTemplate(template: string, callsign: string, location: string, height: string): string {
  return template
    .replace(/\[CALLSIGN\]/g, callsign.trim() || '[CALLSIGN]')
    .replace(/\[LOCATION\]/g, location.trim() || '[LOCATION]')
    .replace(/\[HEIGHT\]/g, height.trim() || '[HEIGHT]');
}

export default function TrafficScreen() {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { source } = useEffectiveOperatingSource();
  const { doc } = useProfiles();
  const { entries } = useFlightProcedures();
  const activeProfile = findVersion(doc, doc?.activeVersionId ?? null);

  const [callsign, setCallsign] = useState('');
  const [location, setLocation] = useState('');
  const [height, setHeight] = useState('');

  const content = resolveTrafficContent({ source, activeProfile, entries });
  const close = () => (router.canGoBack() ? router.back() : router.navigate('/'));

  return (
    <View style={{ flex: 1, backgroundColor: c.background, paddingTop: Math.max(insets.top, 8) }} testID="traffic-screen">
      <ScrollView
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 8,
          paddingBottom: Math.max(insets.bottom, 20),
          maxWidth: 820,
          width: '100%',
          alignSelf: 'center',
          gap: 10,
        }}
      >
        {content.demoBanner ? (
          <View style={{ backgroundColor: c.signal, paddingHorizontal: 12, paddingVertical: 6 }} testID="traffic-demo-banner">
            <Text style={{ color: c.onSignal, fontFamily: DISPLAY, fontWeight: '800', fontSize: ui.fs(15), textTransform: 'uppercase' }}>
              {content.demoBanner}
            </Text>
          </View>
        ) : null}

        {/* 1. Crewed aircraft action — first and largest */}
        <View
          style={{
            backgroundColor: c.ink,
            borderLeftWidth: 10,
            borderLeftColor: c.signal,
            padding: 14,
            gap: 8,
          }}
          testID="traffic-action-card"
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Feather name="alert-triangle" size={22} color={c.signal} />
            <Text
              style={{
                color: c.signal,
                fontFamily: DISPLAY,
                fontWeight: '800',
                fontSize: ui.fs(16),
                letterSpacing: 0.8,
                textTransform: 'uppercase',
              }}
            >
              {content.heading}
            </Text>
          </View>

          {content.notRecordedFromManual ? (
            <Badge tone="warning">NOT RECORDED FROM YOUR MANUAL · CASA GENERAL RULE</Badge>
          ) : null}

          <Text
            style={{
              color: c.background,
              fontFamily: DISPLAY,
              fontWeight: '800',
              fontSize: ui.fs(24),
              lineHeight: ui.fs(30),
            }}
            testID="traffic-action-text"
          >
            {content.actionText}
          </Text>

          {/* 2. Source line */}
          <Text style={{ color: c.background, opacity: 0.85, fontSize: ui.fs(14), fontWeight: '700' }} testID="traffic-source-line">
            Source: {content.sourceLine}
          </Text>
        </View>

        {/* 3. Traffic avoidance script (ReOC or Demo only) OR link to Comms (Recreational) */}
        {content.script ? (
          <View
            style={{
              backgroundColor: c.card,
              borderWidth: 2,
              borderColor: c.ink,
              padding: 12,
              gap: 6,
            }}
            testID="traffic-script-card"
          >
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '800', textTransform: 'uppercase' }}>
              {content.script.heading}
            </Text>
            <Text
              selectable
              style={{
                color: c.foreground,
                fontFamily: DISPLAY,
                fontWeight: '800',
                fontSize: ui.fs(19),
                lineHeight: ui.fs(25),
              }}
              testID="traffic-script-text"
            >
              {fillTemplate(content.script.template, callsign, location, height)}
            </Text>
            <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }} testID="traffic-script-source">
              {content.script.sourceLabel}
            </Text>
          </View>
        ) : (
          <View
            style={{
              backgroundColor: c.card,
              borderWidth: 2,
              borderColor: c.ink,
              padding: 12,
              gap: 8,
            }}
            testID="traffic-recreational-comms"
          >
            {content.secondaryLabel ? (
              <Text style={{ color: c.foreground, fontSize: ui.fs(14), lineHeight: ui.fs(20), fontWeight: '600' }}>
                {content.secondaryLabel}
              </Text>
            ) : null}
            <ActionButton
              secondary
              icon="radio"
              label="Open Comms"
              onPress={() => router.navigate('/comms')}
              testID="traffic-open-comms"
            />
          </View>
        )}

        {/* 4. Close button — visible above fold on 390x844 */}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Traffic screen"
          testID="traffic-close"
          onPress={close}
          style={({ pressed }) => ({
            minHeight: 56,
            backgroundColor: c.signal,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            opacity: pressed ? 0.85 : 1,
          })}
        >
          <Feather name="x" size={22} color={c.onSignal} />
          <Text
            style={{
              color: c.onSignal,
              fontFamily: DISPLAY,
              fontWeight: '800',
              fontSize: ui.fs(20),
              textTransform: 'uppercase',
            }}
          >
            Close
          </Text>
        </Pressable>

        {/* Optional fill-in fields below the fold (only when script is shown) */}
        {content.script ? (
          <Panel style={{ marginTop: 10 }}>
            <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }}>
              Optional: fill script blanks
            </Text>
            <TextField label="Callsign" value={callsign} onChangeText={setCallsign} placeholder="e.g. UAV 1" testID="traffic-callsign" />
            <TextField label="Location" value={location} onChangeText={setLocation} placeholder="e.g. 3 NM south of Camden" testID="traffic-location" />
            <TextField label="Height (ft AGL)" value={height} onChangeText={setHeight} placeholder="e.g. 400" keyboardType="number-pad" testID="traffic-height" />
          </Panel>
        ) : null}
      </ScrollView>
    </View>
  );
}
