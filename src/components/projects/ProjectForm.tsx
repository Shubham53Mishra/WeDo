import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { DateTimeField } from '@/components/DateTimeField';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ColorPicker, Segmented } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import type { ProjectInput } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import type { Project, ProjectStatus } from '@/types';
import { startOfDay } from '@/utils/date';
import { STATUS_OPTIONS } from '@/utils/projects';

/** One date that can also be left empty. */
function OptionalDate({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
  if (value == null) {
    return (
      <View style={{ flexGrow: 1, flexBasis: 140, marginBottom: 18 }}>
        <AppText size={14} weight="semibold" style={{ marginBottom: 8 }}>
          {label}
        </AppText>
        <Button title="Add" icon="plus" variant="soft" onPress={() => onChange(startOfDay(Date.now()).getTime())} />
      </View>
    );
  }
  return (
    <View style={{ flexGrow: 1, flexBasis: 140 }}>
      <DateTimeField label={label} mode="date" value={value} onChange={(ms) => onChange(startOfDay(ms).getTime())} />
      <Pressable onPress={() => onChange(null)} hitSlop={8} accessibilityRole="button" style={{ marginTop: -10, marginBottom: 14 }}>
        <AppText size={14} weight="semibold" tone="primary">
          Remove {label.toLowerCase()}
        </AppText>
      </Pressable>
    </View>
  );
}

/** Create or edit a project: name, description, dates side by side, status and colour. Delete sits at the bottom. */
export function ProjectForm({
  visible,
  project,
  onClose,
  onSave,
  onDelete,
}: {
  visible: boolean;
  project?: Project;
  onClose: () => void;
  onSave: (input: ProjectInput) => Promise<unknown>;
  onDelete?: () => void;
}) {
  const [name, setName] = useState(project?.name ?? '');
  const [description, setDescription] = useState(project?.description ?? '');
  const [status, setStatus] = useState<ProjectStatus>(project?.status ?? 'planning');
  const [startAt, setStartAt] = useState<number | null>(project?.startAt ?? null);
  const [dueAt, setDueAt] = useState<number | null>(project?.dueAt ?? null);
  const [color, setColor] = useState(project?.color ?? 'primary');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const save = async () => {
    if (!name.trim()) return setError('Give the project a name.');
    if (startAt != null && dueAt != null && dueAt < startAt) return setError('The deadline must be on or after the start date.');
    setError(null);
    setSaving(true);
    try {
      await onSave({ name, description, status, startAt, dueAt, color });
      onClose();
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet visible={visible} title={project ? 'Edit project' : 'New project'} onClose={onClose}>
      <ErrorBanner message={error} />
      <TextField label="Name" placeholder="e.g. Website redesign" value={name} onChangeText={setName} maxLength={100} />
      <TextField
        label="Description"
        placeholder="What is it for? (optional)"
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={5000}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 }}>
        <OptionalDate label="Start" value={startAt} onChange={setStartAt} />
        <OptionalDate label="Deadline" value={dueAt} onChange={setDueAt} />
      </View>
      <Segmented<ProjectStatus> label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} />
      <AppText size={14} weight="semibold" style={{ marginBottom: 10 }}>
        Colour
      </AppText>
      <ColorPicker value={color} onChange={setColor} />
      <Button title={project ? 'Save changes' : 'Create project'} onPress={save} loading={saving} style={{ marginTop: 24 }} />
      {onDelete && (
        <Button title="Delete project" variant="danger" icon="trash-2" onPress={onDelete} style={{ marginTop: 40 }} />
      )}
    </Sheet>
  );
}
