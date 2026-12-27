import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { NotificationSettings } from '@/components/NotificationSettings';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header } from '@/components/ui/Header';
import { ErrorBanner, SuccessBanner } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { ImageSourceSheet } from '@/components/ImageSourceSheet';
import { ProgressBar } from '@/components/charts/ProgressBar';
import { useTheme } from '@/context/ThemeContext';
import { pickImage, type ImageSource } from '@/services/images';
import {
  authErrorMessage,
  changePassword,
  deleteAccount,
  removeAvatar,
  updateAvatar,
  updateName,
} from '@/services/users';
import { MAX_NAME, MIN_PASSWORD } from '@/utils/validation';

type Section = 'profile' | 'password' | 'delete';

export default function Settings() {
  const { user, profile } = useUser();
  const [name, setName] = useState(profile?.name ?? user.displayName ?? '');
  const [savingName, setSavingName] = useState(false);
  const { colors } = useTheme();
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [photoSheet, setPhotoSheet] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [changing, setChanging] = useState(false);
  const [deletePw, setDeletePw] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [status, setStatus] = useState<{ section: Section; ok: boolean; text: string } | null>(null);

  const fail = (section: Section, text: string) => setStatus({ section, ok: false, text });
  /** Results appear inside the section they belong to, so they're visible without scrolling up. */
  const statusFor = (section: Section) => {
    if (status?.section !== section) return null;
    return status.ok ? <SuccessBanner message={status.text} /> : <ErrorBanner message={status.text} />;
  };

  const run = async (section: Section, fn: () => Promise<unknown>, setBusy: (b: boolean) => void, success?: string) => {
    setStatus(null);
    setBusy(true);
    try {
      await fn();
      if (success) setStatus({ section, ok: true, text: success });
    } catch (e) {
      fail(section, authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Settings" back />
      <View style={{ marginBottom: 48 }}>
        <AppText weight="bold" size={22} accessibilityRole="header" style={{ marginBottom: 16 }}>
          Profile
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <Avatar uri={profile?.photoURL} name={profile?.name} size={72} />
          <Button
            title="Change photo"
            variant="soft"
            loading={uploading}
            style={{ marginLeft: 16, height: 48, flex: 1 }}
            onPress={() => setPhotoSheet(true)}
          />
        </View>
        {progress !== null && (
          <View style={{ marginBottom: 14 }}>
            <AppText size={12} tone="secondary" style={{ marginBottom: 6 }}>
              Uploading photo… {Math.round(progress * 100)}%
            </AppText>
            <ProgressBar ratio={progress} color={colors.panel} />
          </View>
        )}
        <ImageSourceSheet
          visible={photoSheet}
          title="Profile photo"
          onClose={() => setPhotoSheet(false)}
          onPick={(source: ImageSource) =>
            run(
              'profile',
              async () => {
                const picked = await pickImage(source, [1, 1]);
                if (!picked) return;
                try {
                  await updateAvatar(user, picked, setProgress);
                } finally {
                  setProgress(null);
                }
              },
              setUploading,
              'Photo updated',
            )
          }
          onRemove={
            profile?.photoURL
              ? () => run('profile', () => removeAvatar(user), setUploading, 'Photo removed')
              : undefined
          }
        />
        <TextField label="Name" value={name} maxLength={MAX_NAME} onChangeText={setName} />
        <TextField label="Email" value={user.email ?? ''} editable={false} />
        {statusFor('profile')}
        <Button
          title="Save profile"
          loading={savingName}
          onPress={() => {
            if (!name.trim()) return fail('profile', 'Name cannot be empty.');
            run('profile', () => updateName(user, name), setSavingName, 'Profile updated');
          }}
        />
      </View>

      <NotificationSettings />

      <View style={{ marginBottom: 48 }}>
        <AppText weight="bold" size={22} accessibilityRole="header" style={{ marginBottom: 16 }}>
          Change password
        </AppText>
        <TextField
          label="Current password"
          autoComplete="current-password"
          secure
          value={current}
          onChangeText={setCurrent}
        />
        <TextField label="New password" autoComplete="new-password" secure value={next} onChangeText={setNext} />
        {statusFor('password')}
        <Button
          title="Update password"
          loading={changing}
          onPress={() => {
            if (!current) return fail('password', 'Enter your current password.');
            if (next.length < MIN_PASSWORD)
              return fail('password', `Use at least ${MIN_PASSWORD} characters for the new password.`);
            run(
              'password',
              async () => {
                await changePassword(user, current, next);
                setCurrent('');
                setNext('');
              },
              setChanging,
              'Password updated',
            );
          }}
        />
      </View>

      <View>
        <AppText weight="bold" size={22} tone="danger" accessibilityRole="header">
          Delete account
        </AppText>
        <AppText size={15} tone="secondary" style={{ marginTop: 4, marginBottom: 18 }}>
          Permanently deletes your account, tasks, events, goals, notes and uploaded images.
        </AppText>
        <TextField label="Confirm with your password" secure value={deletePw} onChangeText={setDeletePw} />
        {statusFor('delete')}
        <Button
          title="Delete account"
          variant="danger"
          icon="trash-2"
          loading={deleting}
          onPress={() => {
            if (!deletePw) return fail('delete', 'Enter your password to confirm.');
            Alert.alert('Delete account', 'This cannot be undone. Continue?', [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => run('delete', () => deleteAccount(user, deletePw), setDeleting),
              },
            ]);
          }}
        />
      </View>
    </Screen>
  );
}
