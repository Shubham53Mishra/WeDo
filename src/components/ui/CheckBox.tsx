import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { Tick } from '../BrandMark';

/** Square box with the brand tick, used for tasks and goal steps. */
export function CheckBox({ checked, onPress, label }: { checked: boolean; onPress: () => void; label: string }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      hitSlop={12}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      style={[
        styles.box,
        checked
          ? { backgroundColor: colors.panel, borderColor: colors.panel }
          : { backgroundColor: colors.surface, borderColor: colors.gray },
      ]}
    >
      {checked && <Tick size={14} color={colors.onPanel} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
});
