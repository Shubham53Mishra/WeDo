import { Feather } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import type { ImageSource } from '@/services/images';
import { radius } from '@/theme/typography';
import { IconTile } from './IconTile';
import { AppText } from './ui/AppText';
import { Sheet } from './ui/Sheet';

/** Bottom sheet: Take photo / Choose from gallery / (optional) Remove. */
export function ImageSourceSheet({
  visible,
  title = 'Add image',
  onPick,
  onRemove,
  onClose,
}: {
  visible: boolean;
  title?: string;
  onPick: (source: ImageSource) => void;
  onRemove?: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const options: { label: string; icon: keyof typeof Feather.glyphMap; danger?: boolean; run: () => void }[] = [
    { label: 'Take photo', icon: 'camera', run: () => onPick('camera') },
    { label: 'Choose from gallery', icon: 'image', run: () => onPick('library') },
  ];
  if (onRemove) options.push({ label: 'Remove image', icon: 'trash-2', danger: true, run: onRemove });
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      {options.map((o) => (
        <Pressable
          key={o.label}
          onPress={() => {
            onClose();
            // Let the sheet close before the system picker opens.
            setTimeout(o.run, 250);
          }}
          style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]}
          accessibilityRole="button"
        >
          <IconTile
            icon={o.icon}
            color={o.danger ? colors.danger : colors.text}
            background={o.danger ? colors.dangerSoft : colors.surfaceAlt}
            size={44}
          />
          <AppText size={15} weight="semibold" style={{ marginLeft: 14 }} tone={o.danger ? 'danger' : 'default'}>
            {o.label}
          </AppText>
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', padding: 8, marginHorizontal: -8, borderRadius: radius.md },
});
