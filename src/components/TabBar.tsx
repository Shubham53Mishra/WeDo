import { Feather } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import { AddSheet } from './AddSheet';
import { AppText } from './ui/AppText';

const TABS: Record<string, { label: string; icon: keyof typeof Feather.glyphMap }> = {
  index: { label: 'Home', icon: 'home' },
  tasks: { label: 'Tasks', icon: 'check-square' },
  calendar: { label: 'Calendar', icon: 'calendar' },
  profile: { label: 'Profile', icon: 'user' },
};

/** Bottom bar with a raised centre "+" button, matching the reference. */
export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [sheet, setSheet] = useState(false);

  const routes = state.routes.filter((r) => TABS[r.name]);
  const renderTab = (route: (typeof state.routes)[number]) => {
    const meta = TABS[route.name];
    const focused = state.routes[state.index]?.key === route.key;
    const color = focused ? colors.primary : colors.textMuted;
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
        <AppText size={10.5} weight={focused ? 'semibold' : 'medium'} color={color} style={{ marginTop: 4 }}>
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
            paddingBottom: Math.max(insets.bottom, 10),
            borderTopColor: colors.border,
            shadowOpacity: isDark ? 0 : 0.08,
          },
        ]}
      >
        {routes.slice(0, 2).map(renderTab)}
        <View style={styles.tab}>
          <Pressable
            onPress={() => setSheet(true)}
            accessibilityLabel="Create new"
            style={({ pressed }) => [
              styles.fab,
              { backgroundColor: colors.primary, shadowColor: colors.primary, transform: [{ scale: pressed ? 0.94 : 1 }] },
            ]}
          >
            <Feather name="plus" size={26} color="#fff" />
          </Pressable>
        </View>
        {routes.slice(2).map(renderTab)}
      </View>
      <AddSheet visible={sheet} onClose={() => setSheet(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    paddingTop: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    shadowColor: '#1B2341',
    shadowRadius: 16,
    shadowOffset: { width: 0, height: -4 },
    elevation: 12,
  },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  fab: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: -26,
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
