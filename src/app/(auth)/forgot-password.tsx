import { router } from 'expo-router';
import { useState } from 'react';
import { Keyboard } from 'react-native';
import { AuthShell } from '@/components/AuthShell';
import { Button } from '@/components/ui/Button';
import { ErrorBanner, SuccessBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { authErrorMessage, resetPassword } from '@/services/users';
import { emailError } from '@/utils/validation';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [invalid, setInvalid] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    if (loading) return;
    const problem = emailError(email);
    setInvalid(problem);
    setError(null);
    if (problem) return;
    Keyboard.dismiss();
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
    <AuthShell title="Reset password" subtitle="We'll email you a link to set a new password.">
      {sent ? (
        <>
          <SuccessBanner
            message={`Check your inbox. If an account exists for ${email.trim()}, a reset link is on its way.`}
          />
          <Button title="Back to log in" onPress={() => router.back()} style={{ marginTop: 8 }} />
        </>
      ) : (
        <>
          <ErrorBanner message={error} />
          <TextField
            label="Email"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              setInvalid(null);
            }}
            error={invalid}
            editable={!loading}
            returnKeyType="send"
            onSubmitEditing={submit}
          />
          <Button title="Send reset link" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
        </>
      )}
    </AuthShell>
  );
}
