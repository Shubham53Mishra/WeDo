import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  RefreshControl,
  ScrollView,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';

interface Props {
  children: ReactNode;
  scroll?: boolean;
  /** Extra bottom padding so content clears the floating tab bar. */
  withTabBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  background?: string;
  edges?: { top?: boolean };
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
}

export function Screen({
  children,
  scroll = true,
  withTabBar,
  contentStyle,
  background,
  edges = { top: true },
  refreshing,
  onRefresh,
  footer,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const paddingTop = edges.top ? insets.top + 8 : 0;
  const paddingBottom = (withTabBar ? 110 : 24) + (withTabBar ? 0 : insets.bottom);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: background ?? colors.background }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {scroll ? (
        <ScrollView
          contentContainerStyle={[{ paddingTop, paddingBottom, paddingHorizontal: 20 }, contentStyle]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl refreshing={!!refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[{ flex: 1, paddingTop, paddingHorizontal: 20 }, contentStyle]}>{children}</View>
      )}
      {footer}
    </KeyboardAvoidingView>
  );
}
