import { useState } from 'react';
import { Alert, View } from 'react-native';
import { Avatar } from '@/components/Avatar';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Header } from '@/components/ui/Header';
import { ErrorBanner } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { ImageSourceSheet } from '@/components/ImageSourceSheet';
import { ProgressBar } from '@/components/charts/ProgressRing';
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
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>, setBusy: (b: boolean) => void, success?: string) => {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      await fn();
      if (success) setNotice(success);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Header title="Settings" back />
      <ErrorBanner message={error} />
      {notice && (
        <AppText tone="success" weight="medium" style={{ marginBottom: 12 }}>
          ✓ {notice}
        </AppText>
      )}

      <Card style={{ marginBottom: 16 }}>
        <AppText weight="semibold" size={15} style={{ marginBottom: 14 }}>
          Profile
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
          <Avatar uri={profile?.photoURL} name={profile?.name} size={60} />
          <Button
            title="Change photo"
            variant="soft"
            icon="camera"
            loading={uploading}
            style={{ marginLeft: 16, height: 42, flex: 1 }}
            onPress={() => setPhotoSheet(true)}
          />
        </View>
        {progress !== null && (
          <View style={{ marginBottom: 14 }}>
            <AppText size={12} tone="secondary" style={{ marginBottom: 6 }}>
              Uploading photo… {Math.round(progress * 100)}%
            </AppText>
            <ProgressBar ratio={progress} color={colors.primary} />
          </View>
        )}
        <ImageSourceSheet
          visible={photoSheet}
          title="Profile photo"
          onClose={() => setPhotoSheet(false)}
          onPick={(source: ImageSource) =>
            run(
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
          onRemove={profile?.photoURL ? () => run(() => removeAvatar(user), setUploading, 'Photo removed') : undefined}
        />
        <TextField label="Name" icon="user" value={name} onChangeText={setName} />
        <TextField label="Email" icon="mail" value={user.email ?? ''} editable={false} />
        <Button
          title="Save Profile"
          loading={savingName}
          onPress={() => {
            if (!name.trim()) return setError('Name cannot be empty.');
            run(() => updateName(user, name), setSavingName, 'Profile updated');
          }}
        />
      </Card>

      <Card style={{ marginBottom: 16 }}>
        <AppText weight="semibold" size={15} style={{ marginBottom: 14 }}>
          Change password
        </AppText>
        <TextField label="Current password" icon="lock" secure value={current} onChangeText={setCurrent} />
        <TextField label="New password" icon="lock" secure value={next} onChangeText={setNext} />
        <Button
          title="Update Password"
          variant="navy"
          loading={changing}
          onPress={() => {
            if (next.length < 6) return setError('New password should be at least 6 characters.');
            run(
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
      </Card>

      <Card>
        <AppText weight="semibold" size={15} tone="danger">
          Delete account
        </AppText>
        <AppText size={12.5} tone="secondary" style={{ marginTop: 4, marginBottom: 14 }}>
          Permanently deletes your account, tasks, events, goals, notes and uploaded images.
        </AppText>
        <TextField label="Confirm with your password" icon="lock" secure value={deletePw} onChangeText={setDeletePw} />
        <Button
          title="Delete Account"
          variant="danger"
          icon="trash-2"
          loading={deleting}
          onPress={() =>
            Alert.alert('Delete account', 'This cannot be undone. Continue?', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => run(() => deleteAccount(user, deletePw), setDeleting) },
            ])
          }
        />
      </Card>
    </Screen>
  );
}
