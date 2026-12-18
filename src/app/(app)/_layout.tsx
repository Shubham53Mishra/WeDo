import { Stack } from 'expo-router';
import { useTheme } from '@/context/ThemeContext';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  const { colors } = useTheme();
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: 'slide_from_right',
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(tabs)" />
      <Stack.Screen name="analytics" />
      <Stack.Screen name="goals/index" />
      <Stack.Screen name="goals/[id]" />
      <Stack.Screen name="task/[id]" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="event/[id]" options={{ animation: 'slide_from_bottom' }} />
      <Stack.Screen name="note" />
      <Stack.Screen name="planner" />
      <Stack.Screen name="notifications" />
      <Stack.Screen name="settings" />
      <Stack.Screen name="help" />
    </Stack>
  );
}
