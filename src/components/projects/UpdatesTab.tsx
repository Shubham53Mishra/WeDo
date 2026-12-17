import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { FilterTabs } from '@/components/ui/Chips';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { useTheme } from '@/context/ThemeContext';
import { useProjectUpdates } from '@/hooks/useProjectHistory';
import { deleteUpdate, editUpdate, postUpdate } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import type { Project, ProjectTask, ProjectUpdate } from '@/types';
import { formatShortDate, formatTime } from '@/utils/date';
import { UpdateForm } from './UpdateForm';

/** A journal, newest first, with completed tasks, a marked "Blocked by" line and "Next". */
export function UpdatesTab({ uid, project, tasks }: { uid: string; project: Project; tasks: ProjectTask[] }) {
  const { colors } = useTheme();
  const { items, loading, error } = useProjectUpdates(uid, project.id);
  const [filter, setFilter] = useState<'all' | 'blocked'>('all');
  const [form, setForm] = useState<{ update?: ProjectUpdate } | null>(null);
  const live = project.state === 'live';
  const shown = filter === 'blocked' ? items.filter((u) => u.blockers.trim()) : items;
  const doneTitles = tasks.filter((t) => t.completed).map((t) => t.title);

  const manage = (u: ProjectUpdate) =>
    Alert.alert('Update', undefined, [
      { text: 'Edit', onPress: () => setForm({ update: u }) },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => deleteUpdate(uid, u).catch((e) => Alert.alert("Couldn't delete the update", authErrorMessage(e))),
      },
      { text: 'Cancel', style: 'cancel' },
    ]);

  return (
    <View>
      {live && <Button title="Post an update" icon="edit-3" variant="soft" onPress={() => setForm({})} />}
      <ErrorBanner message={error} />
      {items.length > 0 && (
        <View style={{ marginTop: 12 }}>
          <FilterTabs
            options={[
              { key: 'all', label: 'All' },
              { key: 'blocked', label: 'Blocked' },
            ]}
            value={filter}
            onChange={setFilter}
          />
        </View>
      )}
      {loading ? (
        <LoadingView label="Loading updates…" />
      ) : shown.length === 0 ? (
        <EmptyState
          icon="edit-3"
          title={filter === 'blocked' ? 'Nothing blocked' : 'No updates yet'}
          message={filter === 'all' && live ? 'Write down what moved forward, and what is in the way.' : undefined}
        />
      ) : (
        shown.map((u) => (
          <Pressable
            key={u.id}
            onPress={live ? () => manage(u) : undefined}
            disabled={!live}
            accessibilityRole={live ? 'button' : undefined}
            accessibilityHint={live ? 'Edit or delete this update' : undefined}
            style={({ pressed }) => [styles.entry, { borderBottomColor: colors.border }, pressed && { opacity: 0.7 }]}
          >
            <AppText size={13} tone="muted">
              {`${formatShortDate(u.createdAt)}, ${formatTime(u.createdAt)}`}
            </AppText>
            <AppText size={16} style={{ marginTop: 4 }}>
              {u.worked}
            </AppText>
            {u.tasks.map((t) => (
              <View key={t} style={styles.line}>
                <Feather name="check" size={15} color={colors.success} />
                <AppText size={15} tone="secondary" style={{ flex: 1 }}>
                  {t}
                </AppText>
              </View>
            ))}
            {!!u.blockers && (
              <View style={[styles.blocked, { borderLeftColor: colors.danger }]}>
                <AppText size={14} weight="semibold" tone="danger">
                  Blocked by
                </AppText>
                <AppText size={15}>{u.blockers}</AppText>
              </View>
            )}
            {!!u.next && (
              <AppText size={15} tone="secondary" style={{ marginTop: 6 }}>
                <AppText size={15} weight="semibold">
                  Next:{' '}
                </AppText>
                {u.next}
              </AppText>
            )}
          </Pressable>
        ))
      )}
      {form && (
        <UpdateForm
          visible
          update={form.update}
          doneTitles={doneTitles}
          onClose={() => setForm(null)}
          onSave={(input) => (form.update ? editUpdate(uid, form.update, input) : postUpdate(uid, project.id, input))}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  entry: { paddingVertical: 16, borderBottomWidth: StyleSheet.hairlineWidth },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  blocked: { borderLeftWidth: 3, paddingLeft: 10, marginTop: 8 },
});
