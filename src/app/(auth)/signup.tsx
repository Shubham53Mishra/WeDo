import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { AuthShell } from '@/components/AuthShell';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { authErrorMessage, signUp } from '@/services/users';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!name.trim()) return setError('Please enter your name.');
    if (!email.trim()) return setError('Please enter your email.');
    if (password.length < 6) return setError('Password should be at least 6 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    setError(null);
    setLoading(true);
    try {
      await signUp(name, email, password);
    } catch (e) {
      setError(authErrorMessage(e));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your"
      highlight="Account"
      subtitle="Start organizing your life in one place."
      footer={
        <View style={{ flexDirection: 'row', justifyContent: 'center', marginTop: 20 }}>
          <AppText size={13} tone="secondary">
            Already have an account?{' '}
          </AppText>
          <Pressable onPress={() => router.replace('/login')} hitSlop={8}>
            <AppText size={13} weight="semibold" tone="primary">
              Log In
            </AppText>
          </Pressable>
        </View>
      }
    >
      <ErrorBanner message={error} />
      <TextField label="Full name" icon="user" placeholder="Ayesha Khan" value={name} onChangeText={setName} autoComplete="name" />
      <TextField
        label="Email"
        icon="mail"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
      />
      <TextField label="Password" icon="lock" placeholder="At least 6 characters" secure value={password} onChangeText={setPassword} />
      <TextField
        label="Confirm password"
        icon="lock"
        placeholder="Repeat password"
        secure
        value={confirm}
        onChangeText={setConfirm}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button title="Create Account" variant="navy" iconRight="arrow-right" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
    </AuthShell>
  );
}
