import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionButton, Badge, DISPLAY, FixedBackBar, Panel, TextField } from '@/components/FieldKit';
import { useEffectiveOperatingSource } from '@/components/SourceChooser';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { resolveTrafficContent, useFlightProcedures } from '@/lib/flight-procedures';
import { findVersion } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';

export default function TrafficScreen() {
  const c = useColors();
  const ui = useUi();
  const insets = useSafeAreaInsets();
  const { source } = useEffectiveOperatingSource();
  const { doc, hydrated: profilesHydrated } = useProfiles();
  const { entries, hydrated: proceduresHydrated, readBlocked } = useFlightProcedures();
  const activeProfile = findVersion(doc, doc?.activeVersionId ?? null);

  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [showExtras, setShowExtras] = useState(false);
  const [openOtherId, setOpenOtherId] = useState<string | null>(null);

  const content = resolveTrafficContent({
    source,
    activeProfile,
    entries,
    hydrated: profilesHydrated && proceduresHydrated,
    readBlocked,
  });
  const close = () => (router.canGoBack() ? router.back() : router.navigate('/'));

  return (
    <View style={{ flex: 1, backgroundColor: c.background }} testID="traffic-screen">
      <FixedBackBar title="Traffic" showTitle onBack={close} />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingHorizontal: 14,
          paddingTop: 8,
          paddingBottom: 20,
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

        {content.loading ? (
          <Panel>
            <Text testID="traffic-loading" style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>
              Loading saved procedures…
            </Text>
          </Panel>
        ) : (
          <>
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

              {content.storageReadFailed ? (
                <Badge tone="danger">SAVED PROCEDURES COULD NOT BE READ · CASA GENERAL RULE</Badge>
              ) : content.notRecordedFromManual ? (
                <Badge tone="warning">NOT RECORDED FROM YOUR MANUAL · CASA GENERAL RULE</Badge>
              ) : null}

              {content.procedureTitle ? (
                <Text
                  style={{
                    color: c.signal,
                    fontSize: ui.fs(15),
                    fontWeight: '800',
                    borderBottomWidth: 1,
                    borderBottomColor: 'rgba(255,255,255,0.22)',
                    paddingBottom: 6,
                  }}
                  testID="traffic-procedure-title"
                >
                  {content.procedureTitle}
                </Text>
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

            {/* Extra confirmed crewed aircraft procedures if more than one is confirmed */}
            {content.extraCrewedProcedures.length > 0 ? (
              <View style={{ gap: 8 }}>
                <ActionButton
                  secondary
                  icon={showExtras ? 'chevron-up' : 'chevron-down'}
                  label={
                    showExtras
                      ? 'Hide extra procedures'
                      : `${content.extraCrewedProcedures.length} more procedure${content.extraCrewedProcedures.length === 1 ? '' : 's'} for this situation`
                  }
                  onPress={() => setShowExtras((v) => !v)}
                  testID="traffic-extra-procedures-toggle"
                />
                {showExtras
                  ? content.extraCrewedProcedures.map((extra) => (
                      <Panel key={extra.id} style={{ borderLeftColor: c.signal, borderLeftWidth: 6 }}>
                        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), fontWeight: '800', textTransform: 'uppercase' }}>{extra.heading}</Text>
                        {extra.procedureTitle ? (
                          <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800', borderBottomWidth: 1, borderBottomColor: c.border, paddingBottom: 4 }}>
                            {extra.procedureTitle}
                          </Text>
                        ) : null}
                        <Text selectable style={{ color: c.foreground, fontSize: ui.fs(16), lineHeight: ui.fs(23), fontWeight: '600' }}>
                          {extra.actionText}
                        </Text>
                        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
                          Source: {extra.sourceLine}
                        </Text>
                      </Panel>
                    ))
                  : null}
              </View>
            ) : null}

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
                  {content.script.build(fieldValues)}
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

            {/* Optional fill-in fields — ONLY when script has known editable blanks (never alters confirmed manual wording) */}
            {content.script && content.script.fields.length > 0 ? (
              <Panel style={{ marginTop: 4 }} >
                <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800' }} testID="traffic-fill-heading">
                  Optional: fill script blanks
                </Text>
                {content.script.fields.map(([key, label]) => (
                  <TextField
                    key={key}
                    label={label}
                    value={fieldValues[key] ?? ''}
                    onChangeText={(val) => setFieldValues((prev) => ({ ...prev, [key]: val }))}
                    placeholder={`Enter ${label.toLowerCase()}`}
                    testID={`traffic-field-${key}`}
                  />
                ))}
              </Panel>
            ) : null}

            {/* Other procedures: Loss of communications, Fly-away / lost link, or Demo procedures (omitted on Recreational) */}
            {content.otherProcedures.length > 0 ? (
              <View style={{ gap: 8, marginTop: 6 }} testID="traffic-other-procedures">
                <Text
                  style={{
                    color: c.foreground,
                    fontFamily: DISPLAY,
                    fontWeight: '800',
                    fontSize: ui.fs(20),
                    textTransform: 'uppercase',
                  }}
                >
                  Other procedures
                </Text>
                {content.otherProcedures.map((item) => {
                  const isOpen = openOtherId === item.id;
                  return (
                    <View key={item.id} style={{ gap: 6 }}>
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ expanded: isOpen }}
                        testID={`traffic-other-btn-${item.id}`}
                        onPress={() => setOpenOtherId(isOpen ? null : item.id)}
                        style={({ pressed }) => ({
                          minHeight: 56,
                          paddingHorizontal: 14,
                          paddingVertical: 12,
                          backgroundColor: isOpen ? c.ink : c.card,
                          borderWidth: 2,
                          borderColor: c.ink,
                          flexDirection: 'row',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 10,
                          opacity: pressed ? 0.85 : 1,
                        })}
                      >
                        <Text
                          style={{
                            flex: 1,
                            color: isOpen ? c.background : c.foreground,
                            fontFamily: DISPLAY,
                            fontWeight: '800',
                            fontSize: ui.fs(19),
                            textTransform: 'uppercase',
                          }}
                        >
                          {item.heading}
                        </Text>
                        <Feather name={isOpen ? 'chevron-up' : 'chevron-down'} size={20} color={isOpen ? c.background : c.foreground} />
                      </Pressable>
                      {isOpen ? (
                        <Panel style={{ borderLeftColor: c.signal, borderLeftWidth: 6 }}>
                          {item.procedureTitle ? (
                            <Text style={{ color: c.foreground, fontSize: ui.fs(15), fontWeight: '800', borderBottomWidth: 1, borderBottomColor: c.border, paddingBottom: 4 }}>
                              {item.procedureTitle}
                            </Text>
                          ) : null}
                          <Text selectable style={{ color: c.foreground, fontSize: ui.fs(16), lineHeight: ui.fs(23), fontWeight: '600' }}>
                            {item.actionText}
                          </Text>
                          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '700' }}>
                            Source: {item.sourceLine}
                          </Text>
                        </Panel>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : null}
          </>
        )}
      </ScrollView>

      {/* Close stays fixed at the bottom so it never scrolls out of reach */}
      <View
        style={{
          borderTopWidth: 3,
          borderTopColor: c.ink,
          backgroundColor: c.background,
          paddingHorizontal: 14,
          paddingTop: 10,
          paddingBottom: Math.max(insets.bottom, 12),
        }}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Close Traffic screen"
          testID="traffic-close"
          onPress={close}
          style={({ pressed }) => ({
            minHeight: 56,
            maxWidth: 820,
            width: '100%',
            alignSelf: 'center',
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
      </View>
    </View>
  );
}
