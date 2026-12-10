import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '@/components/Avatar';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/Select';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { ImageSourceSheet } from '@/components/ImageSourceSheet';
import { pickImage, type ImageSource } from '@/services/images';
import { authErrorMessage, logOut, removeAvatar, updateAvatar, updateTheme } from '@/services/users';
import type { ThemeMode } from '@/types';
import { isOverdue, dayStreak } from '@/utils/stats';
import { isSameDay } from '@/utils/date';

const themeLabels: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', system: 'System' };

export default function Profile() {
  const { colors, mode } = useTheme();
  const insets = useSafeAreaInsets();
  const { user, uid, profile } = useUser();
  const { tasks, goals } = useData();
  const [progress, setProgress] = useState<number | null>(null);
  const [photoSheet, setPhotoSheet] = useState(false);
  const uploading = progress !== null;
  const [themeSheet, setThemeSheet] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const alerts =
    tasks.filter((t) => isOverdue(t)).length +
    tasks.filter((t) => !t.completed && !isOverdue(t) && isSameDay(t.dueAt, Date.now())).length;

  const changePhoto = async (source: ImageSource) => {
    try {
      const picked = await pickImage(source, [1, 1]);
      if (!picked) return;
      setProgress(0);
      await updateAvatar(user, picked, setProgress);
    } catch (e) {
      Alert.alert('Upload failed', authErrorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  const deletePhoto = async () => {
    try {
      setProgress(0);
      await removeAvatar(user);
    } catch (e) {
      Alert.alert('Error', authErrorMessage(e));
    } finally {
      setProgress(null);
    }
  };

  const confirmLogout = () =>
    Alert.alert('Log out', 'Are you sure you want to log out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log Out',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            await logOut();
          } catch (e) {
            setLoggingOut(false);
            Alert.alert('Error', authErrorMessage(e));
          }
        },
      },
    ]);

  const stats = [
    { label: 'Tasks', value: tasks.length },
    { label: 'Goals', value: goals.length },
    { label: 'Days Streak', value: dayStreak(tasks) },
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      <View style={[styles.hero, { backgroundColor: colors.navy, paddingTop: insets.top + 16 }]}>
        <View style={styles.heroTop}>
          <Pressable onPress={() => setPhotoSheet(true)} accessibilityLabel="Change profile photo" disabled={uploading}>
            <Avatar uri={profile?.photoURL} name={profile?.name} size={76} borderColor="#FFFFFF" />
            {uploading && (
              <View style={styles.avatarOverlay}>
                <AppText size={13} weight="bold" color="#fff">
                  {Math.round((progress ?? 0) * 100)}%
                </AppText>
              </View>
            )}
            <View style={[styles.camera, { backgroundColor: colors.primary, borderColor: colors.navy }]}>
              {uploading ? <ActivityIndicator size="small" color="#fff" /> : <Feather name="camera" size={12} color="#fff" />}
            </View>
          </Pressable>
          <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityLabel="Settings">
            <Feather name="settings" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
        <AppText size={22} weight="bold" color="#FFFFFF" style={{ marginTop: 14 }} numberOfLines={1}>
          {profile?.name || user.displayName || 'Your name'}
        </AppText>
        <AppText size={13} color="#B9BED6" style={{ marginTop: 2 }}>
          {profile?.email || user.email}
        </AppText>
        <View style={[styles.stats, { backgroundColor: colors.navySoft }]}>
          {stats.map((s, i) => (
            <View
              key={s.label}
              style={[styles.stat, i > 0 && { borderLeftWidth: StyleSheet.hairlineWidth, borderLeftColor: '#4A5276' }]}
            >
              <AppText size={20} weight="bold" color="#FFFFFF">
                {s.value}
              </AppText>
              <AppText size={12} color="#B9BED6" style={{ marginTop: 2 }}>
                {s.label}
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <View style={{ paddingHorizontal: 20, marginTop: 18 }}>
        <Card style={{ paddingVertical: 2 }}>
          <ListRow icon="target" label="My Goals" onPress={() => router.push('/goals')} />
          <ListRow icon="bar-chart-2" label="Analytics" onPress={() => router.push('/analytics')} />
          <ListRow icon="file-text" label="Quick Notes" onPress={() => router.push('/note')} />
          <ListRow icon="bell" label="Notifications" badge={alerts} onPress={() => router.push('/notifications')} />
          <ListRow icon="sun" label="Appearance" value={themeLabels[mode]} onPress={() => setThemeSheet(true)} />
          <ListRow icon="help-circle" label="Help & Support" onPress={() => router.push('/help')} />
          <ListRow icon="settings" label="Settings" onPress={() => router.push('/settings')} last />
        </Card>
        <Button title="Log Out" variant="soft" icon="log-out" onPress={confirmLogout} loading={loggingOut} style={{ marginTop: 18 }} />
      </View>

      <ImageSourceSheet
        visible={photoSheet}
        title="Profile photo"
        onClose={() => setPhotoSheet(false)}
        onPick={changePhoto}
        onRemove={profile?.photoURL ? deletePhoto : undefined}
      />

      <Modal visible={themeSheet} transparent animationType="fade" onRequestClose={() => setThemeSheet(false)} statusBarTranslucent>
        <Pressable style={[StyleSheet.absoluteFill, { backgroundColor: colors.overlay }]} onPress={() => setThemeSheet(false)} />
        <View style={[styles.sheet, { backgroundColor: colors.surface, paddingBottom: insets.bottom + 20 }]}>
          <AppText size={18} weight="bold" style={{ marginBottom: 8 }}>
            Appearance
          </AppText>
          {(Object.keys(themeLabels) as ThemeMode[]).map((m) => (
            <Pressable
              key={m}
              style={styles.option}
              onPress={async () => {
                setThemeSheet(false);
                try {
                  await updateTheme(uid, m);
                } catch (e) {
                  Alert.alert('Error', authErrorMessage(e));
                }
              }}
            >
              <Feather name={m === 'light' ? 'sun' : m === 'dark' ? 'moon' : 'smartphone'} size={19} color={colors.text} />
              <AppText size={15} weight="medium" style={{ flex: 1, marginLeft: 14 }}>
                {themeLabels[m]}
              </AppText>
              {mode === m && <Feather name="check" size={19} color={colors.primary} />}
            </Pressable>
          ))}
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
  avatarOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 38,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', borderRadius: 16, marginTop: 18, paddingVertical: 14 },
  stat: { flex: 1, alignItems: 'center' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    padding: 20,
  },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
});
