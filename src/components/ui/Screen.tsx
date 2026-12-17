import type { ReactNode, Ref } from 'react';
import {
  KeyboardAvoidingView,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import { MAX_CONTENT_WIDTH } from '@/theme/typography';
import { StatusStrip } from './StatusStrip';

interface Props {
  children: ReactNode;
  scroll?: boolean;
  /** Set on tab screens: the tab bar below already covers the bottom safe area. */
  withTabBar?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  background?: string;
  edges?: { top?: boolean };
  refreshing?: boolean;
  onRefresh?: () => void;
  footer?: ReactNode;
  scrollRef?: Ref<ScrollViewInstance>;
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
  scrollRef,
}: Props) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const paddingTop = edges.top ? insets.top + 8 : 0;
  const paddingBottom = 32 + (withTabBar ? 0 : insets.bottom);

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, overflow: 'hidden', backgroundColor: background ?? colors.background }}
      // Android is edge-to-edge, so the window no longer resizes for the keyboard by itself.
      behavior="padding"
    >
      {scroll ? (
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={[{ paddingTop, paddingBottom, paddingHorizontal: 24 }, styles.content, contentStyle]}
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
        <View style={[{ flex: 1, paddingTop, paddingHorizontal: 24 }, styles.content, contentStyle]}>{children}</View>
      )}
      {footer}
      <StatusStrip />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: MAX_CONTENT_WIDTH, alignSelf: 'center' },
});
