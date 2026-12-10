import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { draftUri, type DraftImage } from '@/services/imageDraft';
import { pickImage, type ImageSource } from '@/services/images';
import { radius } from '@/theme/typography';
import { ProgressBar } from './charts/ProgressRing';
import { ImageSourceSheet } from './ImageSourceSheet';
import { AppText } from './ui/AppText';

interface Props {
  label?: string;
  value: DraftImage;
  onChange: (v: DraftImage) => void;
  /** 0..1 while uploading, null otherwise. */
  progress?: number | null;
  onError?: (message: string) => void;
  height?: number;
  aspect?: [number, number];
}

/** Image attachment with camera/gallery picking, preview, upload progress, replace and remove. */
export function ImageField({ label, value, onChange, progress = null, onError, height = 180, aspect }: Props) {
  const { colors } = useTheme();
  const [sheet, setSheet] = useState(false);
  const [loading, setLoading] = useState(true);
  const uri = draftUri(value);
  const uploading = progress !== null;

  const pick = async (source: ImageSource) => {
    try {
      const picked = await pickImage(source, aspect);
      if (picked) onChange({ kind: 'local', picked });
    } catch (e) {
      onError?.((e as Error).message);
    }
  };

  return (
    <View style={{ marginBottom: 14 }}>
      {label && (
        <AppText size={13} weight="medium" tone="secondary" style={{ marginBottom: 6 }}>
          {label}
        </AppText>
      )}
      {uri ? (
        <View>
          <Image
            source={{ uri }}
            style={[styles.preview, { height, backgroundColor: colors.surfaceAlt }]}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => setLoading(false)}
            resizeMode="cover"
          />
          {loading && <ActivityIndicator style={StyleSheet.absoluteFill} color={colors.primary} />}
          {uploading ? (
            <View style={[styles.uploadOverlay, { backgroundColor: 'rgba(17,20,40,0.55)' }]}>
              <AppText size={13} weight="semibold" color="#fff" style={{ marginBottom: 8 }}>
                Uploading… {Math.round((progress ?? 0) * 100)}%
              </AppText>
              <View style={{ width: '70%' }}>
                <ProgressBar ratio={progress ?? 0} color="#FFFFFF" height={6} />
              </View>
            </View>
          ) : (
            <View style={styles.actions}>
              <Pressable onPress={() => setSheet(true)} style={styles.chip} accessibilityLabel="Replace image">
                <Feather name="refresh-cw" size={13} color="#fff" />
                <AppText size={12} weight="semibold" color="#fff" style={{ marginLeft: 6 }}>
                  Replace
                </AppText>
              </Pressable>
              <Pressable onPress={() => onChange(null)} style={styles.chip} accessibilityLabel="Remove image">
                <Feather name="trash-2" size={13} color="#fff" />
              </Pressable>
            </View>
          )}
          {value?.kind === 'local' && !uploading && (
            <View style={[styles.pendingTag, { backgroundColor: colors.primary }]}>
              <AppText size={11} weight="semibold" color="#fff">
                Uploads when you save
              </AppText>
            </View>
          )}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {(
            [
              { source: 'camera', icon: 'camera', text: 'Camera' },
              { source: 'library', icon: 'image', text: 'Gallery' },
            ] as const
          ).map((b) => (
            <Pressable
              key={b.source}
              onPress={() => pick(b.source)}
              style={({ pressed }) => [
                styles.addBtn,
                { borderColor: colors.border, backgroundColor: pressed ? colors.primaryTint : colors.surface },
              ]}
              accessibilityRole="button"
              accessibilityLabel={`Add image from ${b.text}`}
            >
              <Feather name={b.icon} size={18} color={colors.primary} />
              <AppText size={13} weight="semibold" tone="primary" style={{ marginLeft: 8 }}>
                {b.text}
              </AppText>
            </Pressable>
          ))}
        </View>
      )}
      <ImageSourceSheet
        visible={sheet}
        title="Replace image"
        onClose={() => setSheet(false)}
        onPick={pick}
        onRemove={() => onChange(null)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { width: '100%', borderRadius: radius.md },
  uploadOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: { position: 'absolute', top: 10, right: 10, flexDirection: 'row', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(17,20,40,0.6)',
    paddingHorizontal: 10,
    height: 30,
    borderRadius: 15,
  },
  pendingTag: { position: 'absolute', left: 10, bottom: 10, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 },
  addBtn: {
    flex: 1,
    height: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
