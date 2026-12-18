import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandMark } from '@/components/BrandMark';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { WelcomeArt } from '@/components/WelcomeArt';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';

const FEATURES: { icon: keyof typeof Feather.glyphMap; label: string }[] = [
  { icon: 'sun', label: 'Daily planner' },
  { icon: 'layers', label: 'Projects' },
  { icon: 'flag', label: 'Goals' },
];

export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 700 || width < 360;
  // The art fits the width, but takes at most ~40% of the height (~22% on small phones), so the actions stay in view.
  const artWidth = Math.min(width - 48, height * (compact ? 0.22 : 0.4) * (320 / 280), 420);

  // A short rise-in on arrival; skipped when the phone asks for reduced motion.
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled().then((reduce) => {
      if (!active) return;
      if (reduce) enter.setValue(1);
      else Animated.timing(enter, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
    });
    return () => {
      active = false;
    };
  }, [enter]);
  const rise = (from: number) => ({
    opacity: enter,
    transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [from, 0] }) }],
  });

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.panel }}
      contentContainerStyle={styles.page}
      showsVerticalScrollIndicator={false}
      bounces={false}
    >
      <View style={[styles.hero, { paddingTop: insets.top + 16 }]}>
        <View style={styles.brand} accessible accessibilityLabel="WeDo">
          <BrandMark width={34} first="#FFFFFF" second={colors.onPanel} />
          <AppText size={20} weight="bold" color={colors.onPanel} style={styles.brandName}>
            WeDo
          </AppText>
        </View>
        <Animated.View
          style={[styles.art, rise(18)]}
          importantForAccessibility="no-hide-descendants"
          accessibilityElementsHidden
        >
          <WelcomeArt width={artWidth} />
        </Animated.View>
      </View>

      <Animated.View
        style={[styles.card, { backgroundColor: colors.background, paddingBottom: insets.bottom + 20 }, rise(28)]}
      >
        <View style={styles.inner}>
          <AppText
            size={compact ? 32 : 40}
            weight="bold"
            accessibilityRole="header"
            maxFontSizeMultiplier={1.15}
            style={styles.title}
          >
            What we plan,{'\n'}we do.
          </AppText>
          <AppText size={compact ? 15 : 16} tone="secondary" style={styles.body}>
            Plan your day, move projects forward and reach your goals. Tasks, calendar and notes, kept together in one
            calm place.
          </AppText>

          <View style={[styles.features, compact && styles.featuresCompact]}>
            {FEATURES.map((f) => (
              <View key={f.label} style={[styles.chip, compact && styles.chipCompact, { backgroundColor: colors.surfaceAlt }]}>
                <Feather name={f.icon} size={15} color={colors.panel} />
                <AppText size={compact ? 13 : 14} weight="medium" style={styles.chipText} numberOfLines={1}>
                  {f.label}
                </AppText>
              </View>
            ))}
          </View>

          <Button title="Get started" icon="arrow-right" onPress={() => router.push('/signup')} />
          <Button
            title="I already have an account"
            variant="soft"
            onPress={() => router.push('/login')}
            style={styles.secondary}
          />
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1 },
  hero: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingBottom: 28 },
  brand: { flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch', maxWidth: 480, width: '100%' },
  brandName: { marginLeft: 10, letterSpacing: -0.4 },
  art: { flexGrow: 1, justifyContent: 'center', paddingTop: 16 },
  card: {
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    paddingTop: 30,
    paddingHorizontal: 24,
  },
  inner: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  title: { letterSpacing: -1.4 },
  body: { marginTop: 12, lineHeight: 23 },
  features: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 20, marginBottom: 26 },
  featuresCompact: { gap: 6, marginTop: 16, marginBottom: 20 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.pill,
  },
  chipCompact: { paddingHorizontal: 10, paddingVertical: 7 },
  chipText: { marginLeft: 6 },
  secondary: { marginTop: 10 },
});
