import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { DISPLAY } from './FieldKit';
import { useColors } from '../hooks/useColors';
import { useUi } from '../hooks/useUi';

/**
 * Persistent TRAFFIC action bar (>= 56 px tall) placed cleanly in a fixed bar
 * above the tab bar on Aviate, Navigate, and Comms so it never covers scroll content or tabs.
 */
export function TrafficBar() {
  const c = useColors();
  const ui = useUi();

  return (
    <View
      style={{
        backgroundColor: c.background,
        borderTopWidth: 3,
        borderTopColor: c.ink,
        paddingHorizontal: 14,
        paddingVertical: 8,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Traffic: open crewed aircraft action and radio script"
        testID="traffic-button"
        onPress={() => router.push('/traffic')}
        style={({ pressed }) => ({
          minHeight: 56,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          backgroundColor: c.ink,
          borderLeftWidth: 8,
          borderLeftColor: c.signal,
          paddingHorizontal: 16,
          opacity: pressed ? 0.85 : 1,
        })}
      >
        <Feather name="alert-triangle" size={22} color={c.inkAccent} />
        <Text
          style={{
            color: c.background,
            fontFamily: DISPLAY,
            fontWeight: '800',
            fontSize: ui.fs(20),
            letterSpacing: 1.1,
            textTransform: 'uppercase',
          }}
        >
          TRAFFIC
        </Text>
      </Pressable>
    </View>
  );
}
