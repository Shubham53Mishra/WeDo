import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { defaultFormat, notesApi } from '@/services/data';
import { postUpdate } from '@/services/projects';
import { authErrorMessage } from '@/services/users';
import { fonts, radius } from '@/theme/typography';
import type { Project } from '@/types';
import { AppText } from '../ui/AppText';
import { ProjectPicker } from '../projects/ProjectPicker';

/**
 * One-line way to log work from Home. By default each update is an ordinary note, so it also appears in Notes.
 * When projects exist, a "Project" choice posts it to a project's updates instead.
 */
export function UpdateComposer({
  uid,
  onFocus,
  projects = [],
}: {
  uid: string;
  onFocus?: () => void;
  projects?: Project[];
}) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const [target, setTarget] = useState<Project | null>(null);
  const [picking, setPicking] = useState(false);
  const ready = !!text.trim();
  // A chosen project that was since deleted falls back to Notes.
  const project = target && projects.some((p) => p.id === target.id) ? target : null;

  const save = () => {
    const content = text.trim();
    if (!content) return;
    // The update shows straight away, so clear now and restore the words only if saving fails.
    setText('');
    const saving = project
      ? postUpdate(uid, project.id, { worked: content, tasks: [], blockers: '', next: '' })
      : notesApi.create(uid, { content, color: 'primary', format: defaultFormat, imageUrl: null, imagePublicId: null });
    saving
      .then(() => AccessibilityInfo.announceForAccessibility('Update saved'))
      .catch((e) => {
        setText((current) => current || content);
        Alert.alert("Couldn't save your update", authErrorMessage(e));
      });
  };

  return (
    <View>
      <View style={[styles.box, { backgroundColor: colors.surfaceAlt }]}>
        <TextInput
          value={text}
          onChangeText={setText}
          onFocus={onFocus}
          onSubmitEditing={save}
          submitBehavior="blurAndSubmit"
          returnKeyType="done"
          multiline
          maxLength={2000}
          maxFontSizeMultiplier={1.3}
          placeholder="What did you work on?"
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
          accessibilityLabel="What did you work on?"
          style={[styles.input, { color: colors.text }]}
        />
        <Pressable
          onPress={save}
          disabled={!ready}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={project ? `Save update to ${project.name}` : 'Save update'}
          accessibilityState={{ disabled: !ready }}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: ready ? colors.panel : 'transparent', opacity: pressed ? 0.8 : 1 },
          ]}
        >
          <Feather name={ready ? 'arrow-up' : 'plus'} size={20} color={ready ? colors.onPanel : colors.textMuted} />
        </Pressable>
      </View>
      {projects.length > 0 && (
        <Pressable
          onPress={() => (project ? setTarget(null) : setPicking(true))}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel={project ? `Posting to ${project.name}. Post to Notes instead` : 'Post to a project'}
          style={styles.choice}
        >
          <Feather name={project ? 'briefcase' : 'edit-3'} size={15} color={colors.textSecondary} />
          <AppText size={14} tone="secondary" numberOfLines={1} style={{ flexShrink: 1 }}>
            {project ? project.name : 'Notes'}
          </AppText>
          <AppText size={14} weight="semibold" tone="primary">
            {project ? 'Use Notes' : 'Project'}
          </AppText>
        </Pressable>
      )}
      <ProjectPicker
        visible={picking}
        projects={projects}
        title="Post to project"
        onClose={() => setPicking(false)}
        onPick={(p) => {
          setTarget(p);
          setPicking(false);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radius.md, paddingLeft: 16, paddingRight: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    maxHeight: 120,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'center',
  },
  button: {
    width: 38,
    height: 38,
    marginBottom: 6,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choice: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 4 },
});
