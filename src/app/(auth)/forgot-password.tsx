import { useState } from 'react';
import { View } from 'react-native';
import { AuthShell } from '@/components/AuthShell';
import { IconTile } from '@/components/IconTile';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { useTheme } from '@/context/ThemeContext';
import { authErrorMessage, resetPassword } from '@/services/users';

export default function ForgotPassword() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (!email.trim()) return setError('Please enter your email.');
    setError(null);
    setLoading(true);
    try {
      await resetPassword(email);
      setSent(true);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell title="Reset" highlight="Password" subtitle="We'll email you a link to set a new password.">
      {sent ? (
        <View style={{ alignItems: 'center', padding: 20, backgroundColor: colors.surface, borderRadius: 18 }}>
          <IconTile icon="mail" color={colors.success} background={colors.successSoft} size={52} round />
          <AppText weight="semibold" size={16} style={{ marginTop: 12 }}>
            Check your inbox
          </AppText>
          <AppText tone="secondary" align="center" style={{ marginTop: 4 }}>
            If an account exists for {email.trim()}, a reset link is on its way.
          </AppText>
        </View>
      ) : (
        <>
          <ErrorBanner message={error} />
          <TextField
            label="Email"
            icon="mail"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
            onSubmitEditing={submit}
          />
          <Button title="Send Reset Link" variant="navy" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
        </>
      )}
    </AuthShell>
  );
}
