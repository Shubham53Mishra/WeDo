import { router } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/context/ThemeContext';

export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.panel }}
      contentContainerStyle={[styles.content, { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 16 }]}
      showsVerticalScrollIndicator={false}
    >
      <AppText size={22} weight="bold" color={colors.onPanel}>
        WeDo
      </AppText>
      <View style={styles.mark}>
        <BrandMark width={Math.min(width - 96, 300)} first="#FFFFFF" second={colors.onPanel} />
      </View>
      <AppText
        size={width < 360 ? 42 : 52}
        weight="bold"
        color={colors.onPanel}
        accessibilityRole="header"
        maxFontSizeMultiplier={1.15}
        style={{ letterSpacing: -1.8 }}
      >
        What we plan,{'\n'}we do.
      </AppText>
      <AppText size={17} color={colors.onPanelMuted} style={{ marginTop: 14, marginBottom: 32 }}>
        Tasks, calendar, goals and notes, kept in one calm place.
      </AppText>
      <Button title="Get started" variant="onPanel" onPress={() => router.push('/signup')} />
      <Button title="Log in" variant="ghost" onPress={() => router.push('/login')} style={{ marginTop: 4 }} />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', paddingHorizontal: 24 },
  mark: { flexGrow: 1, justifyContent: 'center', paddingVertical: 40 },
});
