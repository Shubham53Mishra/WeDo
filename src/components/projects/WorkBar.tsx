import { View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import type { ProjectTask } from '@/types';
import { taskShare } from '@/utils/projects';

/** Above this many tasks the segments get too thin, so the bar becomes one continuous bar. */
const MAX_SEGMENTS = 24;

/**
 * One segment per task, each filled to that task's own progress (a completed task is full).
 * `time` adds a thin second line for the share of the project's time already used.
 */
export function WorkBar({
  tasks,
  time,
  onPanel,
  height = 8,
}: {
  tasks: ProjectTask[];
  time?: number | null;
  onPanel?: boolean;
  height?: number;
}) {
  const { colors } = useTheme();
  const fill = onPanel ? colors.onPanel : colors.panel;
  const track = onPanel ? colors.panelTrack : colors.border;
  const shares = tasks.map(taskShare);
  const total = shares.length ? shares.reduce((a, b) => a + b, 0) / shares.length : 0;
  const segment = (pct: number, key?: number) => (
    <View key={key} style={{ flex: 1, height, borderRadius: 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${pct}%`, height, backgroundColor: fill }} />
    </View>
  );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={
        tasks.length ? `Work ${Math.round(total)}% across ${tasks.length} ${tasks.length === 1 ? 'task' : 'tasks'}` : 'No tasks yet'
      }
      accessibilityValue={{ min: 0, max: 100, now: Math.round(total) }}
    >
      {tasks.length === 0 || tasks.length > MAX_SEGMENTS ? (
        <View style={{ flexDirection: 'row' }}>{segment(total)}</View>
      ) : (
        <View style={{ flexDirection: 'row', gap: tasks.length > 10 ? 3 : 4 }}>{shares.map((s, i) => segment(s, i))}</View>
      )}
      {time != null && (
        <View
          accessible
          accessibilityLabel={`${Math.round(time * 100)}% of the time used`}
          style={{ height: 2, borderRadius: 1, marginTop: 6, backgroundColor: track, overflow: 'hidden' }}
        >
          <View style={{ width: `${time * 100}%`, height: 2, backgroundColor: onPanel ? colors.onPanelMuted : colors.textMuted }} />
        </View>
      )}
    </View>
  );
}
