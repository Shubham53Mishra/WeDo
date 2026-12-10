import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import { AppText } from './AppText';

interface Option<T extends string> {
  key: T;
  label: string;
}

/** Pill-shaped filter chips (filled when active), as used on Tasks and Analytics. */
export function PillTabs<T extends string>({
  options,
  value,
  onChange,
  scroll,
}: {
  options: Option<T>[];
  value: T;
  onChange: (v: T) => void;
  scroll?: boolean;
}) {
  const { colors } = useTheme();
  const items = options.map((o) => {
    const active = o.key === value;
    return (
      <Pressable
        key={o.key}
        onPress={() => onChange(o.key)}
        accessibilityRole="tab"
        accessibilityState={{ selected: active }}
        style={[
          styles.pill,
          active
            ? {
                backgroundColor: colors.primary,
                borderColor: colors.primary,
                shadowColor: colors.primary,
                shadowOpacity: 0.3,
                shadowRadius: 8,
                shadowOffset: { width: 0, height: 4 },
                elevation: 3,
              }
            : { backgroundColor: colors.surface, borderColor: colors.border },
        ]}
      >
        <AppText size={13} weight={active ? 'semibold' : 'medium'} color={active ? '#fff' : colors.textSecondary}>
          {o.label}
        </AppText>
      </Pressable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {items}
      </ScrollView>
    );
  }
  return <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>{items}</View>;
}

const styles = StyleSheet.create({
  pill: {
    paddingHorizontal: 16,
    height: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
