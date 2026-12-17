import { useState } from 'react';
import { View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { CheckBox } from '@/components/ui/CheckBox';
import { Sheet } from '@/components/ui/Sheet';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { MAX_UPDATE_TASKS, type UpdateInput } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import type { ProjectUpdate } from '@/types';

/** Post or edit an update. Only "What did you work on?" is required. */
export function UpdateForm({
  visible,
  update,
  doneTitles,
  onClose,
  onSave,
}: {
  visible: boolean;
  update?: ProjectUpdate;
  /** Titles of the project's completed tasks, to tick into the update. */
  doneTitles: string[];
  onClose: () => void;
  onSave: (input: UpdateInput) => Promise<unknown>;
}) {
  const [worked, setWorked] = useState(update?.worked ?? '');
  const [tasks, setTasks] = useState<string[]>(update?.tasks ?? []);
  const [blockers, setBlockers] = useState(update?.blockers ?? '');
  const [next, setNext] = useState(update?.next ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = [...new Set([...tasks, ...doneTitles])].slice(0, 40);

  const toggle = (t: string) =>
    setTasks((cur) => (cur.includes(t) ? cur.filter((x) => x !== t) : cur.length < MAX_UPDATE_TASKS ? [...cur, t] : cur));

  const save = async () => {
    if (!worked.trim()) return setError('Say what you worked on.');
    setSaving(true);
    setError(null);
    try {
      await onSave({ worked, tasks, blockers, next });
      onClose();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title={update ? 'Edit update' : 'Post an update'} onClose={onClose}>
      <ErrorBanner message={error} />
      <TextField label="What did you work on?" value={worked} onChangeText={setWorked} multiline maxLength={5000} />
      {choices.length > 0 && (
        <View style={{ marginBottom: 18 }}>
          <AppText size={14} weight="semibold" style={{ marginBottom: 8 }}>
            Completed tasks
          </AppText>
          {choices.map((t) => (
            <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
              <CheckBox checked={tasks.includes(t)} onPress={() => toggle(t)} label={`Include ${t}`} />
              <AppText size={16} numberOfLines={2} style={{ flex: 1 }}>
                {t}
              </AppText>
            </View>
          ))}
        </View>
      )}
      <TextField label="Blocked by" placeholder="Anything in the way? (optional)" value={blockers} onChangeText={setBlockers} multiline maxLength={2000} />
      <TextField label="Next" placeholder="What comes next? (optional)" value={next} onChangeText={setNext} multiline maxLength={2000} />
      <Button title={update ? 'Save changes' : 'Post update'} onPress={save} loading={saving} />
    </Sheet>
  );
}
