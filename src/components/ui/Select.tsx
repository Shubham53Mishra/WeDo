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
    <View style={{ marginBottom: 14 }}>
      {label && (
        <AppText size={13} weight="medium" tone="secondary" style={{ marginBottom: 6 }}>
          {label}
        </AppText>
      )}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {options.map((o) => {
          const sel = o.key === value;
          const c = colorFor?.(o.key) ?? { solid: colors.primary, soft: colors.primarySoft };
          return (
            <Pressable
              key={o.key}
              onPress={() => onChange(o.key)}
              accessibilityRole="radio"
              accessibilityState={{ selected: sel }}
              style={[
                styles.seg,
                {
                  backgroundColor: sel ? c.soft : colors.surface,
                  borderColor: sel ? c.solid : colors.border,
                },
              ]}
            >
              <AppText size={13} weight={sel ? 'semibold' : 'medium'} color={sel ? c.solid : colors.textSecondary}>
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
export function ColorPicker({ value, onChange, size = 28 }: { value: string; onChange: (k: string) => void; size?: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center' }}>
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
              backgroundColor: sel ? colors.surface : c,
              borderWidth: sel ? 3 : 0,
              borderColor: c,
            }}
          >
            {sel && <View style={{ width: size - 12, height: size - 12, borderRadius: size, backgroundColor: colors.surface }} />}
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
  last,
}: {
  icon: keyof typeof Feather.glyphMap;
  label: string;
  value?: string;
  onPress: () => void;
  badge?: number;
  danger?: boolean;
  last?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Feather name={icon} size={19} color={danger ? colors.danger : colors.text} />
      <AppText size={14.5} weight="medium" style={{ flex: 1, marginLeft: 14 }} color={danger ? colors.danger : undefined}>
        {label}
      </AppText>
      {!!badge && (
        <View style={[styles.badge, { backgroundColor: colors.orange }]}>
          <AppText size={11} weight="bold" color="#fff">
            {badge > 99 ? '99+' : badge}
          </AppText>
        </View>
      )}
      {!!value && (
        <AppText size={13} tone="muted" style={{ marginRight: 6 }}>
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
    height: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 15, paddingHorizontal: 4 },
  badge: {
    minWidth: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 5,
    marginRight: 8,
  },
});
