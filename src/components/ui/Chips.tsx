import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from './AppText';

interface Option<T extends string> {
  key: T;
  label: string;
}

/** Underlined filter tabs, used on Tasks and Analytics. */
export function FilterTabs<T extends string>({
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
        aria-selected={active}
        style={[styles.tab, { borderBottomColor: active ? colors.panel : 'transparent' }]}
      >
        <AppText size={16} weight={active ? 'semibold' : 'medium'} color={active ? colors.text : colors.textMuted}>
          {o.label}
        </AppText>
      </Pressable>
    );
  });
  if (scroll) {
    return (
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {items}
      </ScrollView>
    );
  }
  return <View style={styles.row}>{items}</View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: 22 },
  tab: { height: 44, justifyContent: 'center', borderBottomWidth: 3 },
});
