import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import { BrandMark } from './BrandMark';
import { AppText } from './ui/AppText';
import { Header } from './ui/Header';
import { StatusStrip } from './ui/StatusStrip';

/** Shared layout for Log in / Create account / Reset password. */
export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior="padding">
      <ScrollView
        contentContainerStyle={[styles.content, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 24 }]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Header title={title} subtitle={subtitle} back right={<BrandMark width={44} />} />
        {children}
        {footer}
      </ScrollView>
      <StatusStrip />
    </KeyboardAvoidingView>
  );
}

/** "Already have an account? Log in" style row under the form. */
export function AuthSwitch({ prompt, action, onPress }: { prompt: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.switchRow}>
      <AppText size={16} tone="secondary">
        {prompt}{' '}
      </AppText>
      <Pressable onPress={onPress} hitSlop={12} accessibilityRole="link">
        <AppText size={16} weight="bold" tone="primary">
          {action}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24 },
  switchRow: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 28 },
});
