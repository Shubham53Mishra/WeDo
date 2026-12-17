import { Feather } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import { AddSheet } from './AddSheet';
import { AppText } from './ui/AppText';

const TABS: Record<string, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  index: { label: 'Home', icon: 'home' },
  tasks: { label: 'Tasks', icon: 'check-square' },
  calendar: { label: 'Calendar', icon: 'calendar' },
  profile: { label: 'Profile', icon: 'user' },
};

/** Bottom bar with a centre "+" button. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState(false);

  const routes = state.routes.filter((r) => TABS[r.name]);
  const renderTab = (route: (typeof state.routes)[number]) => {
    const meta = TABS[route.name];
    const focused = state.routes[state.index]?.key === route.key;
    const color = focused ? colors.text : colors.textMuted;
    return (
      <Pressable
        key={route.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={meta.label}
        onPress={() => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        }}
        style={styles.tab}
      >
        <Feather name={meta.icon} size={21} color={color} />
        <AppText
          size={11}
          maxFontSizeMultiplier={1.1}
          weight={focused ? 'semibold' : 'medium'}
          color={color}
          style={{ marginTop: 4 }}
        >
          {meta.label}
        </AppText>
      </Pressable>
    );
  };

  return (
    <>
      <View
        style={[
          styles.bar,
          {
            backgroundColor: colors.surface,
            paddingBottom: Math.max(insets.bottom, 8),
            borderTopColor: colors.border,
          },
        ]}
      >
        {routes.slice(0, 2).map(renderTab)}
        <View style={styles.tab}>
          <Pressable
            onPress={() => setSheet(true)}
            accessibilityRole="button"
            accessibilityLabel="Create new"
            style={({ pressed }) => [styles.add, { backgroundColor: colors.panel, opacity: pressed ? 0.8 : 1 }]}
          >
            <Feather name="plus" size={22} color={colors.onPanel} />
          </Pressable>
        </View>
        {routes.slice(2).map(renderTab)}
      </View>
      <AddSheet visible={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', paddingTop: 8, borderTopWidth: 1 },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  add: { width: 52, height: 46, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
