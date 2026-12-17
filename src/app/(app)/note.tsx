import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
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
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/ui/AppText';
import { Header, IconButton, SectionTitle } from '@/components/ui/Header';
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
import { fonts, radius } from '@/theme/typography';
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
  const insets = useSafeAreaInsets();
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

  // Opened from a link: load that note once, as soon as notes have arrived.
  const [openedId, setOpenedId] = useState<string>();
  if (params.id && params.id !== openedId && !loading.notes) {
    setOpenedId(params.id);
    const n = notes.find((x) => x.id === params.id);
    if (n) load(n);
  }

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

  const tools: {
    key: string;
    icon?: keyof typeof Feather.glyphMap;
    label?: string;
    active: boolean;
    style?: TextStyle;
  }[] = [
    { key: 'bold', label: 'B', active: format.bold, style: { fontFamily: fonts.bold } },
    {
      key: 'italic',
      label: 'I',
      active: format.italic,
      style: { fontStyle: 'italic' },
    },
    {
      key: 'underline',
      label: 'U',
      active: format.underline,
      style: { textDecorationLine: 'underline' },
    },
    {
      key: 'strike',
      label: 'S',
      active: format.strike,
      style: { textDecorationLine: 'line-through' },
    },
    { key: 'bullet', icon: 'list', active: false },
    { key: 'number', label: '1.', active: false },
    { key: 'image', icon: 'image', active: !!image },
  ];

  // Runs only when a toolbar button is tapped, never while the screen is drawn.
  const runTool = (key: string) => {
    if (key === 'bold' || key === 'italic' || key === 'underline' || key === 'strike') toggle(key);
    else if (key === 'bullet' || key === 'number') toggleList(key);
    else if (key === 'image') setSourceSheet(true);
  };

  return (
    <Screen
      footer={
        <Pressable
          onPress={() => {
            load(null);
            inputRef.current?.focus();
          }}
          style={({ pressed }) => [
            styles.fab,
            { backgroundColor: colors.panel, bottom: insets.bottom + 20, opacity: pressed ? 0.8 : 1 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="New note"
        >
          <Feather name="plus" size={26} color={colors.onPanel} />
        </Pressable>
      }
    >
      <Header
        title="Notes"
        back
        right={
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            {editing && <IconButton icon="trash-2" label="Delete note" onPress={remove} />}
            {saving ? (
              <ActivityIndicator color={colors.text} style={{ width: 40 }} />
            ) : (
              <IconButton
                icon="check"
                label="Save note"
                onPress={save}
                color={savedFlash ? colors.success : undefined}
              />
            )}
          </View>
        }
      />
      <ErrorBanner message={error} />

      <View style={[styles.paper, { backgroundColor: accent.soft }]}>
        <TextInput
          ref={inputRef}
          multiline
          placeholder="Write something"
          placeholderTextColor={colors.textSecondary}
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
        <View style={[styles.toolbar, { borderTopColor: accent.solid }]}>
          {tools.map((t) => (
            <Pressable
              key={t.key}
              onPress={() => runTool(t.key)}
              style={[styles.tool, t.active && { backgroundColor: colors.background }]}
              accessibilityLabel={t.key}
              accessibilityState={{ selected: t.active }}
            >
              {t.icon ? (
                <Feather name={t.icon} size={17} color={colors.text} />
              ) : (
                <AppText size={16} weight="semibold" color={colors.text} style={t.style}>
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
          <AppText size={13} weight="medium" tone="success" style={{ marginTop: 12 }} accessibilityLiveRegion="polite">
            Saved
          </AppText>
        )}
      </View>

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

      <SectionTitle title="Your notes" />
      {loading.notes ? (
        <LoadingView label="Loading notes…" />
      ) : notes.length === 0 ? (
        <EmptyState
          icon="file-text"
          title="No notes yet"
          message="Write something above and tap the check mark to save it."
        />
      ) : (
        <View style={styles.grid}>
          {notes.map((n) => {
            const c = accentColor(colors, n.color);
            const active = n.id === editingId;
            return (
              <Pressable
                key={n.id}
                onPress={() => load(n)}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.tile,
                  { backgroundColor: c.soft, borderColor: active ? c.solid : c.soft, opacity: pressed ? 0.7 : 1 },
                ]}
              >
                {n.imageUrl ? (
                  <Image
                    source={{ uri: cldThumb(n.imageUrl, 320, 160) ?? undefined }}
                    style={styles.tileImage}
                    accessibilityLabel="Note image"
                  />
                ) : (
                  <MaterialCommunityIcons
                    name={(NOTE_ICONS[n.color] ?? 'note-text') as keyof typeof MaterialCommunityIcons.glyphMap}
                    size={22}
                    color={c.solid}
                  />
                )}
                <AppText weight="semibold" size={17} numberOfLines={3} style={{ flexGrow: 1, marginTop: 10 }}>
                  {noteTitle(n.content)}
                </AppText>
                <AppText size={13} tone="secondary" style={{ marginTop: 10 }}>
                  {formatShortDate(n.updatedAt)}
                </AppText>
              </Pressable>
            );
          })}
        </View>
      )}
      <View style={{ height: 70 }} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  editor: { minHeight: 150, fontSize: 18, lineHeight: 27, padding: 0 },
  toolbar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginTop: 12,
    paddingTop: 10,
  },
  tool: { flex: 1, height: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  paper: { borderRadius: radius.xl, padding: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 4 },
  tile: {
    flexGrow: 1,
    flexBasis: 130,
    maxWidth: '48.2%',
    minHeight: 148,
    borderRadius: radius.lg,
    borderWidth: 2,
    padding: 14,
  },
  tileImage: { width: '100%', height: 72, borderRadius: 10 },
  fab: {
    position: 'absolute',
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
