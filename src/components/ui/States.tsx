import { Feather } from '@expo/vector-icons';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { AppText } from './AppText';
import { Button } from './Button';

export function LoadingView({ label = 'Loading…', fill }: { label?: string; fill?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={[styles.center, fill && { flex: 1, backgroundColor: colors.background }]}>
      <ActivityIndicator color={colors.textMuted} />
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
      <View style={[styles.iconWrap, { backgroundColor: colors.panelSoft }]}>
        <Feather name={icon} size={22} color={colors.text} />
      </View>
      <AppText weight="bold" size={18} align="center">
        {title}
      </AppText>
      {!!message && (
        <AppText tone="secondary" size={15} align="center" style={{ marginTop: 4, maxWidth: 260 }}>
          {message}
        </AppText>
      )}
      {actionLabel && onAction && (
        <Button title={actionLabel} onPress={onAction} icon="plus" style={{ marginTop: 16, height: 44 }} />
      )}
    </View>
  );
}

export const ErrorBanner = ({ message }: { message: string | null | undefined }) => (
  <Banner message={message} kind="danger" />
);

export const SuccessBanner = ({ message }: { message: string | null | undefined }) => (
  <Banner message={message} kind="success" />
);

function Banner({ message, kind }: { message: string | null | undefined; kind: 'danger' | 'success' }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View
      style={[styles.banner, { backgroundColor: kind === 'danger' ? colors.dangerSoft : colors.successSoft }]}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
    >
      <Feather
        name={kind === 'danger' ? 'alert-circle' : 'check-circle'}
        size={16}
        color={colors[kind]}
        style={{ marginRight: 8 }}
      />
      <AppText size={14} tone={kind} style={{ flex: 1 }}>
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
  banner: { flexDirection: 'row', alignItems: 'center', padding: 12, borderRadius: 14, marginBottom: 16 },
});
