import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppLogo } from '@/components/AppLogo';
import { OnboardingIllustration } from '@/components/illustrations/OnboardingIllustration';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { useTheme } from '@/context/ThemeContext';

export default function Welcome() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const compact = height < 720;
  const titleSize = Math.min(34, width * 0.085);

  return (
    <View style={{ flex: 1, backgroundColor: colors.surface }}>
      <LinearGradient
        colors={['#E4E5FF', '#F1F1FF', '#F8F8FF']}
        style={[StyleSheet.absoluteFill, { bottom: '22%' }]}
      />
      <View style={{ flex: 1, paddingTop: insets.top + 20, paddingHorizontal: 24 }}>
        <AppLogo />
        <View style={{ marginTop: compact ? 18 : 28 }}>
          <AppText size={titleSize} weight="bold" color="#171A2C" style={{ lineHeight: titleSize * 1.15 }}>
            Your Life,
          </AppText>
          <AppText size={titleSize} weight="bold" color={colors.primary} style={{ lineHeight: titleSize * 1.15 }}>
            Organized
          </AppText>
          <AppText size={titleSize} weight="bold" color="#171A2C" style={{ lineHeight: titleSize * 1.15 }}>
            in One Place
          </AppText>
        </View>
        <AppText size={14} color="#5F6477" style={{ marginTop: 12, maxWidth: 300, lineHeight: 21 }}>
          Track your goals, manage your tasks, and see your progress — all in one beautiful dashboard.
        </AppText>
        <View style={{ flex: 1, justifyContent: 'flex-end', alignItems: 'center' }}>
          <OnboardingIllustration width={Math.min(width - 32, compact ? 270 : 340)} />
        </View>
      </View>

      <View
        style={[
          styles.bottom,
          { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 },
        ]}
      >
        <Button
          title="Get Started"
          variant="navy"
          iconRight="arrow-right"
          onPress={() => router.push('/signup')}
          style={{ height: 54 }}
        />
        <View style={styles.loginRow}>
          <AppText size={13} tone="secondary">
            Already have an account?{' '}
          </AppText>
          <Pressable onPress={() => router.push('/login')} hitSlop={8}>
            <AppText size={13} weight="semibold" tone="primary">
              Log In
            </AppText>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: {
    paddingHorizontal: 24,
    paddingTop: 28,
    borderTopLeftRadius: 36,
    borderTopRightRadius: 36,
    marginTop: -24,
  },
  loginRow: { flexDirection: 'row', justifyContent: 'center', marginTop: 18 },
});
