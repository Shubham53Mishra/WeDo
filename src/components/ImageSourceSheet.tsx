import { Feather } from '@expo/vector-icons';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import type { ImageSource } from '@/services/images';
import { IconTile } from './IconTile';
import { AppText } from './ui/AppText';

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
  const insets = useSafeAreaInsets();
  const options: { key: string; label: string; icon: keyof typeof Feather.glyphMap; color: string; bg: string; run: () => void }[] = [
    { key: 'camera', label: 'Take photo', icon: 'camera', color: colors.primary, bg: colors.primarySoft, run: () => onPick('camera') },
    { key: 'library', label: 'Choose from gallery', icon: 'image', color: colors.teal, bg: colors.tealSoft, run: () => onPick('library') },
  ];
  if (onRemove) {
    options.push({ key: 'remove', label: 'Remove image', icon: 'trash-2', color: colors.danger, bg: colors.dangerSoft, run: onRemove });
  }
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <AppText size={18} weight="bold" style={{ marginBottom: 10 }}>
          {title}
        </AppText>
        {options.map((o) => (
          <Pressable
            key={o.key}
            onPress={() => {
              onClose();
              // Let the sheet close before the system picker opens.
              setTimeout(o.run, 250);
            }}
            style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]}
            accessibilityRole="button"
          >
            <IconTile icon={o.icon} color={o.color} background={o.bg} size={42} />
            <AppText size={15} weight="semibold" style={{ marginLeft: 14 }} color={o.key === 'remove' ? colors.danger : undefined}>
              {o.label}
            </AppText>
          </Pressable>
        ))}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: { alignSelf: 'center', width: 40, height: 4, borderRadius: 2, marginBottom: 14 },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, paddingHorizontal: 6, borderRadius: 14 },
});
