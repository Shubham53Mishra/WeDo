import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Sheet } from '@/components/ui/Sheet';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/context/ThemeContext';
import { accentColor } from '@/theme/colors';
import type { Project } from '@/types';
import { byDeadline, dateRange } from '@/utils/projects';

/** Pick a live project: search, colour dot, name and deadline. */
export function ProjectPicker({
  visible,
  projects,
  exclude,
  title = 'Choose a project',
  onClose,
  onPick,
}: {
  visible: boolean;
  projects: Project[];
  exclude?: string;
  title?: string;
  onClose: () => void;
  onPick: (p: Project) => void;
}) {
  const { colors } = useTheme();
  const [search, setSearch] = useState('');
  const shown = useMemo(
    () =>
      projects
        .filter((p) => p.state === 'live' && p.id !== exclude)
        .filter((p) => p.name.toLowerCase().includes(search.trim().toLowerCase()))
        .sort(byDeadline),
    [projects, exclude, search],
  );
  return (
    <Sheet visible={visible} title={title} onClose={onClose}>
      <TextField icon="search" placeholder="Search projects" value={search} onChangeText={setSearch} autoCorrect={false} />
      {shown.length === 0 && (
        <AppText tone="secondary" size={15} style={{ paddingVertical: 12 }}>
          {search ? 'No project matches.' : 'No other projects yet.'}
        </AppText>
      )}
      {shown.map((p) => (
        <Pressable
          key={p.id}
          onPress={() => onPick(p)}
          accessibilityRole="button"
          style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
        >
          <View style={[styles.dot, { backgroundColor: accentColor(colors, p.color).solid }]} />
          <AppText size={17} weight="medium" numberOfLines={1} style={{ flex: 1 }}>
            {p.name}
          </AppText>
          <AppText size={14} tone="secondary">
            {dateRange(p) ?? ''}
          </AppText>
        </Pressable>
      ))}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 },
  dot: { width: 12, height: 12, borderRadius: 6 },
});
