import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { accentColor, accentKeys } from '@/theme/colors';
import { radius } from '@/theme/typography';
import { AppText } from './AppText';

/** Row of selectable options rendered as equal-width segments. */
export function Segmented<T extends string>({
  label,
  options,
  value,
  onChange,
  colorFor,
}: {
  label?: string;
  options: { key: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  colorFor?: (key: T) => { solid: string; soft: string };
}) {
  const { colors } = useTheme();
  return (
    <View style={{ marginBottom: 22 }}>
      {label && (
        <AppText size={14} weight="semibold" style={{ marginBottom: 10 }}>
          {label}
        </AppText>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const sel = o.key === value;
          const c = colorFor?.(o.key) ?? { solid: colors.onInk, soft: colors.ink };
          return (
            <Pressable
              key={o.key}
              onPress={() => onChange(o.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={[
                styles.seg,
                {
                  backgroundColor: sel ? c.soft : colors.surfaceAlt,
                  borderColor: sel ? (colorFor ? c.solid : c.soft) : colors.surfaceAlt,
                },
              ]}
            >
              <AppText size={15} weight="medium" color={sel ? c.solid : colors.textSecondary}>
                {o.label}
              </AppText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Coloured circles (Quick Note colour row). */
export function ColorPicker({
  value,
  onChange,
  size = 36,
}: {
  value: string;
  onChange: (k: string) => void;
  size?: number;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
      {accentKeys.map((k) => {
        const c = accentColor(colors, k).solid;
        const sel = value === k;
        return (
          <Pressable
            key={k}
            onPress={() => onChange(k)}
            accessibilityRole="radio"
            accessibilityState={{ selected: sel }}
            accessibilityLabel={`Colour ${k}`}
            hitSlop={6}
            style={{
              width: size,
              height: size,
              borderRadius: size / 2,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: c,
            }}
          >
            {sel && <Feather name="check" size={16} color={colors.onPrimary} />}
          </Pressable>
        );
      })}
    </View>
  );
}

export function ListRow({
  icon,
  label,
  value,
  onPress,
  badge,
  danger,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  onPress: () => void;
  badge?: number;
  danger?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
    >
      <Feather name={icon} size={22} color={danger ? colors.danger : colors.text} />
      <AppText size={17} weight="medium" style={{ flex: 1, marginLeft: 16 }} color={danger ? colors.danger : undefined}>
        {label}
      </AppText>
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: colors.panel }]}>
          <AppText size={12} weight="bold" color={colors.onPanel}>
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      )}
      {!!value && (
        <AppText size={15} tone="secondary" style={{ marginRight: 6 }}>
          {value}
        </AppText>
      )}
      <Feather name="chevron-right" size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  seg: {
    paddingHorizontal: 14,
    height: 44,
    borderRadius: radius.md,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, minHeight: 56 },
  badge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    marginRight: 8,
  },
});
