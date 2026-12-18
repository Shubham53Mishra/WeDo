import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/Header';
import { Screen } from '@/components/ui/Screen';
import { ListRow } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { useUser } from '@/context/AuthContext';
import { useData } from '@/context/DataContext';
import { useTheme } from '@/context/ThemeContext';
import { ImageSourceSheet } from '@/components/ImageSourceSheet';
import { pickImage, type ImageSource } from '@/services/images';
import { forgetDevice } from '@/services/push';
import { authErrorMessage, logOut, removeAvatar, updateAvatar, updateTheme } from '@/services/users';
import type { ThemeMode } from '@/types';
import { useNow } from '@/hooks/useNow';
import { isOverdue, dayStreak } from '@/utils/stats';
import { isSameDay } from '@/utils/date';

const themeLabels: Record<ThemeMode, string> = { light: 'Light', dark: 'Dark', system: 'System' };

export default function Profile() {
  const { colors, mode } = useTheme();
  const { user, uid, profile } = useUser();
  const { tasks, goals } = useData();
  const [progress, setProgress] = useState<number | null>(null);
  const [photoSheet, setPhotoSheet] = useState(false);
  const uploading = progress !== null;
  const [themeSheet, setThemeSheet] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const now = useNow();
  const alerts =
    tasks.filter((t) => isOverdue(t)).length +
    tasks.filter((t) => !t.completed && !isOverdue(t) && isSameDay(t.dueAt, now)).length;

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
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          setLoggingOut(true);
          try {
            // This phone stops getting this account's reminder pushes (best effort; never blocks logging out).
            await forgetDevice().catch(() => undefined);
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
    { label: 'Day streak', value: dayStreak(tasks) },
  ];

  return (
    <Screen withTabBar>
      <View style={styles.top}>
        <Pressable
          onPress={() => setPhotoSheet(true)}
          accessibilityRole="button"
          accessibilityLabel="Change profile photo"
          disabled={uploading}
        >
          <Avatar uri={profile?.photoURL} name={profile?.name || user.displayName} size={88} />
          {uploading && (
            <View style={styles.avatarOverlay}>
              <AppText size={15} weight="semibold" color="#FFFFFF">
                {Math.round((progress ?? 0) * 100)}%
              </AppText>
            </View>
          )}
          <View style={[styles.camera, { backgroundColor: colors.panel, borderColor: colors.background }]}>
            <Feather name="camera" size={14} color={colors.onPanel} />
          </View>
        </Pressable>
        <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      </View>
      <AppText size={36} weight="bold" numberOfLines={2} accessibilityRole="header" style={{ letterSpacing: -1.2 }}>
        {profile?.name || user.displayName || 'Your name'}
      </AppText>
      <AppText size={16} tone="secondary" numberOfLines={1} style={{ marginTop: 2 }}>
        {profile?.email || user.email}
      </AppText>

      <View style={styles.stats}>
        {stats.map((s) => (
          <View key={s.label} style={{ flex: 1 }}>
            <AppText size={28} weight="bold" maxFontSizeMultiplier={1.1}>
              {s.value}
            </AppText>
            <AppText size={14} tone="secondary" numberOfLines={1} maxFontSizeMultiplier={1.1}>
              {s.label}
            </AppText>
          </View>
        ))}
      </View>

      <ListRow icon="target" label="Goals" onPress={() => router.push('/goals')} />
      <ListRow icon="briefcase" label="Projects" onPress={() => router.push('/projects')} />
      <ListRow icon="bar-chart-2" label="Analytics" onPress={() => router.push('/analytics')} />
      <ListRow icon="edit-3" label="Notes" onPress={() => router.push('/note')} />
      <ListRow icon="bell" label="Notifications" badge={alerts} onPress={() => router.push('/notifications')} />
      <ListRow icon="sun" label="Appearance" value={themeLabels[mode]} onPress={() => setThemeSheet(true)} />
      <ListRow icon="help-circle" label="Help and support" onPress={() => router.push('/help')} />
      <ListRow icon="settings" label="Settings" onPress={() => router.push('/settings')} />
      <Button
        title="Log out"
        variant="soft"
        icon="log-out"
        onPress={confirmLogout}
        loading={loggingOut}
        style={{ marginTop: 20 }}
      />

      <ImageSourceSheet
        visible={photoSheet}
        title="Profile photo"
        onClose={() => setPhotoSheet(false)}
        onPick={changePhoto}
        onRemove={profile?.photoURL ? deletePhoto : undefined}
      />

      <Sheet visible={themeSheet} title="Appearance" onClose={() => setThemeSheet(false)}>
        {(Object.keys(themeLabels) as ThemeMode[]).map((m) => (
          <Pressable
            key={m}
            style={styles.option}
            accessibilityRole="radio"
            accessibilityState={{ selected: mode === m }}
            onPress={async () => {
              setThemeSheet(false);
              try {
                await updateTheme(uid, m);
              } catch (e) {
                Alert.alert('Error', authErrorMessage(e));
              }
            }}
          >
            <Feather
              name={m === 'light' ? 'sun' : m === 'dark' ? 'moon' : 'smartphone'}
              size={18}
              color={colors.text}
            />
            <AppText size={17} weight="medium" style={{ flex: 1, marginLeft: 14 }}>
              {themeLabels[m]}
            </AppText>
            {mode === m && <Feather name="check" size={20} color={colors.text} />}
          </Pressable>
        ))}
      </Sheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 12, marginBottom: 18 },
  avatarOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 44,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  camera: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stats: { flexDirection: 'row', marginTop: 24, marginBottom: 20 },
  option: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14 },
});
