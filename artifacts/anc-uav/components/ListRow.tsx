import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useColors } from '@/hooks/useColors';
import { useUi } from '@/hooks/useUi';

export function ListRow({
  title,
  value,
  icon,
  onPress,
  testID,
}: {
  title: string;
  value?: string;
  icon: ComponentProps<typeof Feather>['name'];
  onPress: () => void;
  testID?: string;
}) {
  const c = useColors();
  const ui = useUi();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={value ? `${title}. ${value}` : title}
      testID={testID}
      onPress={onPress}
      style={{
        flex: 1,
        minHeight: 60,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        backgroundColor: c.card,
        borderWidth: 2,
        borderColor: c.ink,
        marginBottom: 8,
      }}
    >
      <Feather name={icon} size={20} color={c.foreground} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ color: c.foreground, fontSize: ui.fs(16), fontWeight: '800' }}>{title}</Text>
        {value ? (
          <Text style={{ color: c.mutedForeground, fontSize: ui.fs(14), fontWeight: '600' }} numberOfLines={2}>
            {value}
          </Text>
        ) : null}
      </View>
      <Feather name="chevron-right" size={20} color={c.mutedForeground} />
    </Pressable>
  );
}
