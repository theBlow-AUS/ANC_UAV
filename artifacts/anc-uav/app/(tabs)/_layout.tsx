import { Feather } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import type { ComponentProps } from 'react';
import { Platform, View, type ColorValue } from 'react-native';
import { DISPLAY } from '@/components/FieldKit';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

const icon = (name: ComponentProps<typeof Feather>['name']) =>
  function TabIcon({ color }: { color: ColorValue }) {
    return <Feather name={name} size={22} color={color as string} />;
  };

/** Five tabs: Aviate, Navigate, Comms, Tools, Settings. Bottom bar on phones, left rail on tablets/landscape. */
export default function TabLayout() {
  const c = useColors();
  const ui = useUi();
  const web = Platform.OS === 'web';
  return (
    <Tabs
      screenOptions={() => ({
        headerShown: false,
        tabBarPosition: ui.rail ? 'left' : 'bottom',
        tabBarVariant: ui.rail ? 'material' : 'uikit',
        tabBarActiveTintColor: c.onSignal,
        tabBarInactiveTintColor: c.foreground,
        tabBarActiveBackgroundColor: c.signal,
        tabBarInactiveBackgroundColor: c.background,
        tabBarBackground: () => <View style={{ flex: 1, backgroundColor: c.background }} />,
        sceneStyle: { backgroundColor: c.background },
        tabBarLabelStyle: {
          fontFamily: DISPLAY,
          fontWeight: '800',
          fontSize: ui.rail ? Math.round(14 * Math.min(ui.text, 1.15)) : 11,
          textTransform: 'uppercase',
        },
        tabBarStyle: {
          backgroundColor: c.background,
          borderColor: c.ink,
          borderTopWidth: ui.rail ? 0 : 4,
          borderRightWidth: ui.rail ? 4 : 0,
          elevation: 0,
          ...(web && !ui.rail ? { height: 78 } : null),
          ...(ui.rail ? { minWidth: 108 } : null),
        },
      })}
    >
      <Tabs.Screen name="index" options={{ title: 'Aviate', tabBarIcon: icon('send') }} />
      <Tabs.Screen name="navigate" options={{ title: 'Navigate', tabBarIcon: icon('compass') }} />
      <Tabs.Screen name="comms" options={{ title: 'Comms', tabBarIcon: icon('radio') }} />
      <Tabs.Screen name="tools" options={{ title: 'Tools', tabBarIcon: icon('tool') }} />
      <Tabs.Screen name="settings" options={{ title: 'Settings', tabBarIcon: icon('sliders') }} />
    </Tabs>
  );
}
