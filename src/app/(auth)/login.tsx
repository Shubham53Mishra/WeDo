import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AuthShell } from '@/components/AuthShell';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { authErrorMessage, signIn } from '@/services/users';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!email.trim() || !password) return setError('Please enter your email and password.');
    setError(null);
    setLoading(true);
    try {
      await signIn(email, password);
      // Navigation happens automatically via the auth guard in the root layout.
    } catch (e) {
      setError(authErrorMessage(e));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome"
      highlight="Back"
      subtitle="Log in to keep your tasks and goals on track."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
          <AppText size={13} tone="secondary">
            Don't have an account?{' '}
          </AppText>
          <Pressable onPress={() => router.replace('/signup')} hitSlop={8}>
            <AppText size={13} weight="semibold" tone="primary">
              Sign Up
            </AppText>
          </Pressable>
        </View>
      }
    >
      <ErrorBanner message={error} />
      <TextField
        label="Email"
        icon="mail"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
        returnKeyType="next"
      />
      <TextField
        label="Password"
        icon="lock"
        placeholder="Your password"
        secure
        value={password}
        onChangeText={setPassword}
        autoComplete="password"
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Pressable onPress={() => router.push('/forgot-password')} style={{ alignSelf: 'flex-end', marginBottom: 20 }} hitSlop={8}>
        <AppText size={13} weight="semibold" tone="primary">
          Forgot password?
        </AppText>
      </Pressable>
      <Button title="Log In" variant="navy" iconRight="arrow-right" onPress={submit} loading={loading} />
    </AuthShell>
  );
}
