import { Feather } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from './AppText';
import { Button } from './Button';

export function LoadingView({ label = 'Loading…', fill }: { label?: string; fill?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, fill && { flex: 1, backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.primary} size="large" />
      <AppText tone="muted" size={13} style={{ marginTop: 10 }}>
        {label}
      </AppText>
    </View>
  );
}

export function EmptyState({
  icon = 'inbox',
  title,
  message,
  actionLabel,
  onAction,
}: {
  icon?: keyof typeof Feather.glyphMap;
  title: string;
  message?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, { paddingVertical: 28 }]}>
      <View style={[styles.iconWrap, { backgroundColor: colors.primarySoft }]}>
        <Feather name={icon} size={24} color={colors.primary} />
      </View>
      <AppText weight="semibold" size={15} align="center">
        {title}
      </AppText>
      {!!message && (
        <AppText tone="muted" size={13} align="center" style={{ marginTop: 4, maxWidth: 260 }}>
          {message}
        </AppText>
      )}
      {actionLabel && onAction && (
        <Button title={actionLabel} onPress={onAction} icon="plus" style={{ marginTop: 16, height: 44 }} />
      )}
    </View>
  );
}

export function ErrorBanner({ message }: { message: string | null | undefined }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View style={[styles.banner, { backgroundColor: colors.dangerSoft }]}>
      <Feather name="alert-circle" size={16} color={colors.danger} style={{ marginRight: 8 }} />
      <AppText size={13} tone="danger" style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', padding: 16 },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  banner: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 12, marginBottom: 12 },
});
