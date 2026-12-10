import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextStyle,
} from 'react-native';
import { IconTile } from '@/components/IconTile';
import { AppText } from '@/components/ui/AppText';
import { Card } from '@/components/ui/Card';
import { Header, IconButton } from '@/components/ui/Header';
import { ColorPicker } from '@/components/ui/Select';
import { EmptyState, ErrorBanner, LoadingView } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { defaultFormat, notesApi, noteTitle } from '@/services/data';
import { ImageField } from '@/components/ImageField';
import { ImageSourceSheet } from '@/components/ImageSourceSheet';
import { draftFrom, saveWithImage, type DraftImage } from '@/services/imageDraft';
import { cldThumb, pickImage, type ImageSource } from '@/services/images';
import { authErrorMessage } from '@/services/users';
import { accentColor } from '@/theme/colors';
import { fonts } from '@/theme/typography';
import type { Note, NoteFormat } from '@/types';
import { formatShortDate } from '@/utils/date';

const NOTE_ICONS: Record<string, string> = {
  primary: 'star-four-points',
  blue: 'airplane',
  teal: 'leaf',
  warning: 'lightbulb-on',
  pink: 'heart',
  gray: 'note-text',
};

export default function QuickNote() {
  const { colors } = useTheme();
  const { uid } = useUser();
  const { notes, loading } = useData();
  const params = useLocalSearchParams<{ id?: string }>();
  const inputRef = useRef<TextInputInstance>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [content, setContent] = useState('');
  const [color, setColor] = useState('primary');
  const [format, setFormat] = useState<NoteFormat>(defaultFormat);
  const [image, setImage] = useState<DraftImage>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [sourceSheet, setSourceSheet] = useState(false);
  const [selection, setSelection] = useState({ start: 0, end: 0 });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedFlash, setSavedFlash] = useState(false);

  const editing = notes.find((n) => n.id === editingId) ?? null;

  const load = (n: Note | null) => {
    setEditingId(n?.id ?? null);
    setContent(n?.content ?? '');
    setColor(n?.color ?? 'primary');
    setFormat(n?.format ?? defaultFormat);
    setImage(draftFrom(n?.imageUrl, n?.imagePublicId));
    setError(null);
  };

  useEffect(() => {
    if (params.id && !loading.notes) {
      const n = notes.find((x) => x.id === params.id);
      if (n) load(n);
    }
    // Only when opened with an id param.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id, loading.notes]);

  const toggle = (k: keyof NoteFormat) => setFormat((f) => ({ ...f, [k]: !f[k] }));

  /** Toggle a bullet ("• ") or numbered ("1. ") prefix on the line under the cursor. */
  const toggleList = (kind: 'bullet' | 'number') => {
    const pos = selection.start;
    const lineStart = content.lastIndexOf('\n', pos - 1) + 1;
    const lineEndIdx = content.indexOf('\n', pos);
    const lineEnd = lineEndIdx === -1 ? content.length : lineEndIdx;
    const line = content.slice(lineStart, lineEnd);
    const bullet = /^•\s/;
    const numbered = /^\d+\.\s/;
    let next: string;
    if (kind === 'bullet') {
      next = bullet.test(line) ? line.replace(bullet, '') : `• ${line.replace(numbered, '')}`;
    } else if (numbered.test(line)) {
      next = line.replace(numbered, '');
    } else {
      const prevLine = content.slice(content.lastIndexOf('\n', lineStart - 2) + 1, Math.max(0, lineStart - 1));
      const prevNum = Number(prevLine.match(/^(\d+)\.\s/)?.[1] ?? 0);
      next = `${prevNum + 1}. ${line.replace(bullet, '')}`;
    }
    const updated = content.slice(0, lineStart) + next + content.slice(lineEnd);
    setContent(updated);
    inputRef.current?.focus();
  };

  const attach = async (source: ImageSource) => {
    try {
      const picked = await pickImage(source);
      if (picked) setImage({ kind: 'local', picked });
    } catch (e) {
      setError(authErrorMessage(e));
    }
  };

  const save = async () => {
    if (!content.trim() && !image) return setError('Write something before saving.');
    setSaving(true);
    setError(null);
    try {
      const saved = await saveWithImage(
        image,
        editing?.imagePublicId,
        'note',
        async (img) => {
          const data = { content, color, format, ...img };
          if (editing) {
            await notesApi.update(uid, editing.id, data);
            return { id: editing.id, ...img };
          }
          const id = await notesApi.create(uid, data);
          return { id, ...img };
        },
        setProgress,
      );
      setEditingId(saved.id);
      setImage(draftFrom(saved.imageUrl, saved.imagePublicId));
      setSavedFlash(true);
      setTimeout(() => setSavedFlash(false), 1500);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  const remove = () => {
    if (!editing) return;
    Alert.alert('Delete note', 'Delete this note?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await notesApi.remove(uid, editing);
            load(null);
          } catch (e) {
            setError(authErrorMessage(e));
          }
        },
      },
    ]);
  };

  const accent = accentColor(colors, color);
  const textStyle: TextStyle = {
    fontFamily: format.bold ? fonts.bold : fonts.regular,
    fontStyle: format.italic ? 'italic' : 'normal',
    textDecorationLine:
      format.underline && format.strike
        ? 'underline line-through'
        : format.underline
          ? 'underline'
          : format.strike
            ? 'line-through'
            : 'none',
  };

  const tools: { key: string; icon?: keyof typeof Feather.glyphMap; label?: string; active: boolean; onPress: () => void; style?: TextStyle }[] = [
    { key: 'bold', label: 'B', active: format.bold, onPress: () => toggle('bold'), style: { fontFamily: fonts.bold } },
    { key: 'italic', label: 'I', active: format.italic, onPress: () => toggle('italic'), style: { fontStyle: 'italic' } },
    { key: 'underline', label: 'U', active: format.underline, onPress: () => toggle('underline'), style: { textDecorationLine: 'underline' } },
    { key: 'strike', label: 'S', active: format.strike, onPress: () => toggle('strike'), style: { textDecorationLine: 'line-through' } },
    { key: 'bullet', icon: 'list', active: false, onPress: () => toggleList('bullet') },
    { key: 'number', label: '1.', active: false, onPress: () => toggleList('number') },
    { key: 'image', icon: 'image', active: !!image, onPress: () => setSourceSheet(true) },
  ];

  return (
    <Screen
      footer={
        <Pressable
          onPress={() => {
            load(null);
            inputRef.current?.focus();
          }}
          style={({ pressed }) => [styles.fab, { backgroundColor: colors.primary, shadowColor: colors.primary, opacity: pressed ? 0.9 : 1 }]}
          accessibilityLabel="New note"
        >
          <Feather name="plus" size={26} color="#fff" />
        </Pressable>
      }
    >
      <Header
        title="Quick Note"
        back
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {editing && <IconButton icon="trash-2" label="Delete note" color={colors.danger} onPress={remove} />}
            {saving ? (
              <ActivityIndicator color={colors.primary} style={{ width: 40 }} />
            ) : (
              <IconButton icon="check" label="Save note" onPress={save} color={savedFlash ? colors.success : colors.text} />
            )}
          </View>
        }
      />
      <ErrorBanner message={error} />

      <Card style={{ borderTopWidth: 3, borderTopColor: accent.solid }}>
        <TextInput
          ref={inputRef}
          multiline
          placeholder="Write something..."
          placeholderTextColor={colors.textMuted}
          value={content}
          onChangeText={setContent}
          onSelectionChange={(e) => setSelection(e.nativeEvent.selection)}
          style={[styles.editor, { color: colors.text }, textStyle]}
          textAlignVertical="top"
        />
        {image && (
          <View style={{ marginTop: 10, marginBottom: -14 }}>
            <ImageField value={image} onChange={setImage} progress={progress} onError={setError} height={170} />
          </View>
        )}
        <View style={[styles.toolbar, { borderTopColor: colors.border }]}>
          {tools.map((t) => (
            <Pressable
              key={t.key}
              onPress={t.onPress}
              style={[styles.tool, t.active && { backgroundColor: colors.primarySoft }]}
              accessibilityLabel={t.key}
              accessibilityState={{ selected: t.active }}
            >
              {t.icon ? (
                <Feather name={t.icon} size={17} color={t.active ? colors.primary : colors.textSecondary} />
              ) : (
                <AppText size={16} weight="semibold" color={t.active ? colors.primary : colors.textSecondary} style={t.style}>
                  {t.label}
                </AppText>
              )}
            </Pressable>
          ))}
        </View>
        <View style={{ marginTop: 14 }}>
          <ColorPicker value={color} onChange={setColor} />
        </View>
        {savedFlash && (
          <AppText size={12} tone="success" style={{ marginTop: 10 }}>
            ✓ Saved
          </AppText>
        )}
      </Card>

      <ImageSourceSheet
        visible={sourceSheet}
        title={image ? 'Replace image' : 'Add image'}
        onClose={() => setSourceSheet(false)}
        onPick={attach}
        onRemove={image ? () => setImage(null) : undefined}
      />
      {progress !== null && !image && (
        <AppText size={12} tone="secondary" style={{ marginTop: 8 }}>
          Uploading… {Math.round(progress * 100)}%
        </AppText>
      )}

      <AppText weight="semibold" size={16} style={{ marginTop: 22, marginBottom: 12 }}>
        Recent Notes
      </AppText>
      {loading.notes ? (
        <LoadingView label="Loading notes…" />
      ) : notes.length === 0 ? (
        <Card>
          <EmptyState icon="file-text" title="No notes yet" message="Write something above and tap ✓ to save it." />
        </Card>
      ) : (
        notes.map((n) => {
          const c = accentColor(colors, n.color);
          const active = n.id === editingId;
          return (
            <Card
              key={n.id}
              onPress={() => load(n)}
              style={[styles.noteRow, active && { borderWidth: 1.5, borderColor: colors.primary }]}
            >
              {n.imageUrl ? (
                <Image
                  source={{ uri: cldThumb(n.imageUrl, 88) ?? undefined }}
                  style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.soft }}
                  accessibilityLabel="Note image"
                />
              ) : (
                <IconTile icon={NOTE_ICONS[n.color] ?? 'note-text'} mci color={c.solid} background={c.soft} size={44} />
              )}
              <View style={{ flex: 1, marginHorizontal: 14 }}>
                <AppText weight="semibold" size={14} numberOfLines={1}>
                  {noteTitle(n.content)}
                </AppText>
                <AppText size={12} tone="muted" style={{ marginTop: 2 }}>
                  {formatShortDate(n.updatedAt)}
                  {n.imageUrl ? '  ·  📷' : ''}
                </AppText>
              </View>
              <Feather name="chevron-right" size={18} color={colors.textMuted} />
            </Card>
          );
        })
      )}
      <View style={{ height: 70 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  editor: { minHeight: 130, fontSize: 15, lineHeight: 22, padding: 0 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
    paddingTop: 10,
  },
  tool: { width: 38, height: 34, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  noteRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12, paddingVertical: 14 },
  fab: {
    position: 'absolute',
    right: 22,
    bottom: 34,
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOpacity: 0.4,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 8,
  },
});
