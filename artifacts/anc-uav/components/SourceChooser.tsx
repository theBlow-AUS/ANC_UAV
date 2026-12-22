import { Pressable, Text, View } from 'react-native';
import { ActionButton, Badge, Callout, DISPLAY } from '@/components/FieldKit';
import { DEMO_BANNER_TEXT } from '@/data/demo-reoc';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';
import { resolveOperatingSource, STARTER_NOTICE_TEXT } from '@/lib/operating-profiles';
import { useProfiles } from '@/lib/profile-store';
import { resolveViewMode, setUi, type OperatingSource, type ViewMode } from '@/lib/ui-store';

export function useEffectiveOperatingSource() {
  const ui = useUi();
  const profiles = useProfiles();
  return resolveOperatingSource({
    profilesDoc: profiles.doc,
    savedSource: ui.operatingSource,
    savedExplicit: ui.operatingSourceExplicit,
    hideDemo: ui.hideDemo,
    starterNoticeDismissed: ui.starterNoticeDismissed,
  });
}

export function useEffectiveViewMode(): ViewMode {
  const ui = useUi();
  const profiles = useProfiles();
  const { source } = useEffectiveOperatingSource();
  return resolveViewMode({
    savedViewMode: ui.viewMode,
    savedViewModeExplicit: ui.viewModeExplicit,
    operatingSource: source,
    existingInstall: ui.existingInstall,
    hasSavedProfiles: (profiles.doc?.profiles.length ?? 0) > 0,
  });
}

export function DemoBanner() {
  const c = useColors();
  const ui = useUi();
  const { source } = useEffectiveOperatingSource();
  if (!ui.hydrated || source !== 'demo') return null;
  return (
    <View
      testID="demo-banner"
      accessibilityRole="alert"
      style={{
        backgroundColor: c.signal,
        borderLeftWidth: 8,
        borderLeftColor: c.ink,
        paddingVertical: 10,
        paddingHorizontal: 12,
        marginBottom: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <Text
        style={{
          color: c.onSignal,
          fontFamily: DISPLAY,
          fontWeight: '800',
          fontSize: ui.fs(18),
          textTransform: 'uppercase',
        }}
      >
        {DEMO_BANNER_TEXT}
      </Text>
      <Badge tone="warning">EXAMPLE ONLY</Badge>
    </View>
  );
}

export function SourceChooser({ showDemoVisibilityToggle = false }: { showDemoVisibilityToggle?: boolean }) {
  const c = useColors();
  const ui = useUi();
  const { source, showStarterNotice } = useEffectiveOperatingSource();

  const options: Array<[OperatingSource, string]> = ui.hideDemo
    ? [
        ['recreational', 'Recreational'],
        ['reoc', 'My ReOC'],
      ]
    : [
        ['recreational', 'Recreational'],
        ['demo', 'Demo ReOC'],
        ['reoc', 'My ReOC'],
      ];

  return (
    <View testID="source-chooser" style={{ marginBottom: 12, gap: 8 }}>
      <Text
        style={{
          color: c.mutedForeground,
          fontSize: ui.fs(12),
          fontWeight: '800',
          textTransform: 'uppercase',
        }}
      >
        Operating rules source
      </Text>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {options.map(([key, label]) => {
          const selected = source === key;
          return (
            <Pressable
              key={key}
              testID={`source-option-${key}`}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => setUi({ operatingSource: key, operatingSourceExplicit: true })}
              style={{
                flex: 1,
                minHeight: 46,
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
                borderWidth: 3,
                borderColor: c.ink,
                backgroundColor: selected ? c.ink : 'transparent',
              }}
            >
              <Text
                style={{
                  color: selected ? c.background : c.foreground,
                  fontWeight: '800',
                  fontSize: ui.fs(13),
                  textAlign: 'center',
                }}
              >
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {showStarterNotice ? (
        <Callout title="Switched to Recreational" tone="warning">
          {STARTER_NOTICE_TEXT}
          {'\n'}
          <Text
            accessibilityRole="button"
            onPress={() => setUi({ starterNoticeDismissed: true })}
            style={{ textDecorationLine: 'underline', fontWeight: '800', color: c.foreground }}
          >
            Dismiss notice
          </Text>
        </Callout>
      ) : null}

      {showDemoVisibilityToggle ? (
        <ActionButton
          secondary
          icon={ui.hideDemo ? 'eye' : 'eye-off'}
          label={ui.hideDemo ? 'Bring back Demo ReOC' : 'Hide Demo ReOC'}
          testID="toggle-hide-demo"
          onPress={() => setUi({ hideDemo: !ui.hideDemo })}
        />
      ) : null}
    </View>
  );
}
