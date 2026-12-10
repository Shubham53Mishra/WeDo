import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppLogo } from './AppLogo';
import { AppText } from './ui/AppText';
import { Header } from './ui/Header';
import { useTheme } from '@/context/ThemeContext';

/** Shared layout for Log In / Sign Up / Forgot password, in the onboarding style. */
export function AuthShell({
  title,
  highlight,
  subtitle,
  children,
  footer,
}: {
  title: string;
  highlight?: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <LinearGradient colors={[colors.primarySoft, colors.background]} style={[StyleSheet.absoluteFill, { bottom: '55%' }]} />
      <ScrollView
        contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <Header title="" back />
        <AppLogo size={48} />
        <View style={{ marginTop: 20, marginBottom: 24 }}>
          <AppText size={28} weight="bold">
            {title}
            {highlight ? <AppText size={28} weight="bold" tone="primary">{` ${highlight}`}</AppText> : null}
          </AppText>
          <AppText tone="secondary" style={{ marginTop: 6 }}>
            {subtitle}
          </AppText>
        </View>
        {children}
        {footer}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
