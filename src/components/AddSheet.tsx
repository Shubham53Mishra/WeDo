import { router, type Href } from 'expo-router';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/context/ThemeContext';
import { IconTile } from './IconTile';
import { AppText } from './ui/AppText';

/** Bottom sheet opened by the centre "+" tab button. */
export function AddSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const actions: { label: string; hint: string; icon: string; color: string; bg: string; href: Href }[] = [
    { label: 'New Task', hint: 'Add a task with priority & time', icon: 'check-square', color: colors.primary, bg: colors.primarySoft, href: '/task/new' },
    { label: 'New Event', hint: 'Schedule something on your calendar', icon: 'calendar', color: colors.teal, bg: colors.tealSoft, href: '/event/new' },
    { label: 'New Goal', hint: 'Set a goal and track its steps', icon: 'target', color: colors.pink, bg: colors.pinkSoft, href: '/goals/new' },
    { label: 'Quick Note', hint: 'Capture an idea', icon: 'file-text', color: colors.orange, bg: colors.orangeSoft, href: '/note' },
  ];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
        <View style={[styles.handle, { backgroundColor: colors.border }]} />
        <AppText size={18} weight="bold" style={{ marginBottom: 12 }}>
          Create new
        </AppText>
        {actions.map((a) => (
          <Pressable
            key={a.label}
            onPress={() => {
              onClose();
              router.push(a.href);
            }}
            style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]}
          >
            <IconTile icon={a.icon} color={a.color} background={a.bg} size={44} />
            <View style={{ marginLeft: 14, flex: 1 }}>
              <AppText weight="semibold" size={15}>
                {a.label}
              </AppText>
              <AppText tone="muted" size={12}>
                {a.hint}
              </AppText>
            </View>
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
