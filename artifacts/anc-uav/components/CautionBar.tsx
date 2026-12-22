import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

/**
 * Compact one-line caution bar with an accessible info button for longer explanation.
 * Keeps critical safety wording visible without crowding the screen.
 */
export function CautionBar({
  summary,
  detail,
  testID,
}: {
  summary: string;
  detail: string;
  testID?: string;
}) {
  const c = useColors();
  const ui = useUi();
  const [open, setOpen] = useState(false);

  return (
    <View
      testID={testID}
      style={{
        borderLeftWidth: 6,
        borderLeftColor: c.signal,
        backgroundColor: c.card,
        paddingHorizontal: 12,
        paddingVertical: 10,
        marginBottom: 12,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <Text style={{ flex: 1, color: c.foreground, fontSize: ui.fs(13), fontWeight: '800', lineHeight: ui.fs(18) }}>
          {summary}
        </Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={open ? 'Hide caution details' : 'Show caution details'}
          accessibilityState={{ expanded: open }}
          testID={testID ? `${testID}-info` : undefined}
          onPress={() => setOpen((v) => !v)}
          style={{
            minWidth: 44,
            minHeight: 40,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 4,
            paddingHorizontal: 8,
            borderWidth: 2,
            borderColor: c.ink,
            backgroundColor: open ? c.signal : c.background,
          }}
        >
          <Feather name="info" size={16} color={open ? c.onSignal : c.foreground} />
          <Text style={{ color: open ? c.onSignal : c.foreground, fontSize: ui.fs(12), fontWeight: '800' }}>
            {open ? 'Hide' : 'Info'}
          </Text>
        </Pressable>
      </View>
      {open ? (
        <Text style={{ color: c.mutedForeground, fontSize: ui.fs(13), lineHeight: ui.fs(19) }}>
          {detail}
        </Text>
      ) : null}
    </View>
  );
}
