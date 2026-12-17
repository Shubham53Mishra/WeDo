import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, Pressable, type TextInputInstance } from 'react-native';
import { AuthShell, AuthSwitch } from '@/components/AuthShell';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { authErrorMessage, signIn } from '@/services/users';
import { emailError } from '@/utils/validation';

export default function Login() {
  const passwordRef = useRef<TextInputInstance>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fields, setFields] = useState<{ email?: string | null; password?: string | null }>({});

  const submit = async () => {
    if (loading) return;
    const invalid = { email: emailError(email), password: password ? null : 'Enter your password.' };
    setFields(invalid);
    setError(null);
    if (invalid.email || invalid.password) return;
    Keyboard.dismiss();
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
      title="Welcome back"
      subtitle="Log in to pick up where you left off."
      footer={<AuthSwitch prompt="Don't have an account?" action="Sign up" onPress={() => router.replace('/signup')} />}
    >
      <ErrorBanner message={error} />
      <TextField
        label="Email"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        value={email}
        onChangeText={(v) => {
          setEmail(v);
          setFields((f) => ({ ...f, email: null }));
        }}
        error={fields.email}
        editable={!loading}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        placeholder="Your password"
        secure
        autoComplete="current-password"
        textContentType="password"
        value={password}
        onChangeText={(v) => {
          setPassword(v);
          setFields((f) => ({ ...f, password: null }));
        }}
        error={fields.password}
        editable={!loading}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Pressable
        onPress={() => router.push('/forgot-password')}
        style={{ alignSelf: 'flex-end', marginBottom: 24 }}
        hitSlop={12}
        accessibilityRole="link"
      >
        <AppText weight="medium" tone="primary">
          Forgot password?
        </AppText>
      </Pressable>
      <Button title="Log in" onPress={submit} loading={loading} />
    </AuthShell>
  );
}
