import {
  SchibstedGrotesk_400Regular,
  SchibstedGrotesk_500Medium,
  SchibstedGrotesk_600SemiBold,
  SchibstedGrotesk_700Bold,
  useFonts,
} from '@expo-google-fonts/schibsted-grotesk';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ConfigMissing } from '@/components/ConfigMissing';
import { LoadingView } from '@/components/ui/States';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { DataProvider } from '@/context/DataContext';
import { useNotifications } from '@/hooks/useNotifications';
import { ThemeProvider, useTheme } from '@/context/ThemeContext';
import { isFirebaseConfigured } from '@/lib/firebase';

SplashScreen.preventAutoHideAsync().catch(() => undefined);

function RootNavigator() {
  const { user, initializing } = useAuth();
  const { colors, isDark } = useTheme();
  useNotifications(!initializing && !!user, initializing);

  useEffect(() => {
    if (!initializing) SplashScreen.hideAsync().catch(() => undefined);
  }, [initializing]);

  if (initializing) return <LoadingView fill label="Starting up…" />;

  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
        <Stack.Protected guard={!user}>
          <Stack.Screen name="(auth)" />
        </Stack.Protected>
        <Stack.Protected guard={!!user}>
          <Stack.Screen name="(app)" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SchibstedGrotesk_400Regular,
    SchibstedGrotesk_500Medium,
    SchibstedGrotesk_600SemiBold,
    SchibstedGrotesk_700Bold,
  });

  useEffect(() => {
    if (!isFirebaseConfigured && (fontsLoaded || fontError)) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  if (!isFirebaseConfigured) {
    return (
      <SafeAreaProvider>
        <ConfigMissing />
      </SafeAreaProvider>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <ThemeProvider>
          <DataProvider>
            <RootNavigator />
          </DataProvider>
        </ThemeProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}
