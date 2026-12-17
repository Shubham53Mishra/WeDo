import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { radius } from '@/theme/typography';
import { IconTile } from './IconTile';
import { AppText } from './ui/AppText';
import { Sheet } from './ui/Sheet';

const ACTIONS: { label: string; hint: string; icon: string; href: Href }[] = [
  { label: 'Task', hint: 'With a priority and due time', icon: 'check-square', href: '/task/new' },
  { label: 'Event', hint: 'Scheduled on your calendar', icon: 'calendar', href: '/event/new' },
  { label: 'Goal', hint: 'Broken down into steps', icon: 'target', href: '/goals/new' },
  { label: 'Note', hint: 'A quick thought or list', icon: 'file-text', href: '/note' },
];

/** Bottom sheet opened by the centre "+" tab button. */
export function AddSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <Sheet visible={visible} title="Create new" onClose={onClose}>
      {ACTIONS.map((a) => (
        <Pressable
          key={a.label}
          onPress={() => {
            onClose();
            router.push(a.href);
          }}
          accessibilityRole="button"
          accessibilityLabel={`New ${a.label.toLowerCase()}`}
          style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surfaceAlt }]}
        >
          <IconTile icon={a.icon} color={colors.text} background={colors.surfaceAlt} size={48} />
          <View style={{ marginLeft: 14, flex: 1 }}>
            <AppText weight="semibold" size={17}>
              {a.label}
            </AppText>
            <AppText tone="secondary" size={14}>
              {a.hint}
            </AppText>
          </View>
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  item: { flexDirection: 'row', alignItems: 'center', padding: 8, marginHorizontal: -8, borderRadius: radius.md },
});
