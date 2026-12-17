import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { Keyboard, type TextInputInstance } from 'react-native';
import { AuthShell, AuthSwitch } from '@/components/AuthShell';
import { Button } from '@/components/ui/Button';
import { ErrorBanner } from '@/components/ui/States';
import { TextField } from '@/components/ui/TextField';
import { authErrorMessage, signUp } from '@/services/users';
import { confirmError, emailError, MAX_NAME, MIN_PASSWORD, nameError, newPasswordError } from '@/utils/validation';

type Field = 'name' | 'email' | 'password' | 'confirm';

export default function SignUp() {
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);
  const [values, setValues] = useState<Record<Field, string>>({ name: '', email: '', password: '', confirm: '' });
  const [fields, setFields] = useState<Partial<Record<Field, string | null>>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (key: Field) => (v: string) => {
    setValues((s) => ({ ...s, [key]: v }));
    setFields((f) => ({ ...f, [key]: null }));
  };

  const submit = async () => {
    if (loading) return;
    const { name, email, password, confirm } = values;
    const invalid = {
      name: nameError(name),
      email: emailError(email),
      password: newPasswordError(password),
      confirm: confirmError(password, confirm),
    };
    setFields(invalid);
    setError(null);
    if (Object.values(invalid).some(Boolean)) return;
    Keyboard.dismiss();
    setLoading(true);
    try {
      await signUp(name, email, password);
      // Navigation happens automatically via the auth guard in the root layout.
    } catch (e) {
      setError(authErrorMessage(e));
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Tasks, calendar, goals and notes in one place."
      footer={<AuthSwitch prompt="Already have an account?" action="Log in" onPress={() => router.replace('/login')} />}
    >
      <ErrorBanner message={error} />
      <TextField
        label="Full name"
        placeholder="Your name"
        autoCapitalize="words"
        autoComplete="name"
        textContentType="name"
        maxLength={MAX_NAME}
        value={values.name}
        onChangeText={set('name')}
        error={fields.name}
        editable={!loading}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => emailRef.current?.focus()}
      />
      <TextField
        ref={emailRef}
        label="Email"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        textContentType="username"
        value={values.email}
        onChangeText={set('email')}
        error={fields.email}
        editable={!loading}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextField
        ref={passwordRef}
        label="Password"
        placeholder={`At least ${MIN_PASSWORD} characters`}
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        value={values.password}
        onChangeText={set('password')}
        error={fields.password}
        editable={!loading}
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => confirmRef.current?.focus()}
      />
      <TextField
        ref={confirmRef}
        label="Confirm password"
        placeholder="Repeat your password"
        secure
        autoComplete="new-password"
        textContentType="newPassword"
        value={values.confirm}
        onChangeText={set('confirm')}
        error={fields.confirm}
        editable={!loading}
        returnKeyType="go"
        onSubmitEditing={submit}
      />
      <Button title="Create account" onPress={submit} loading={loading} style={{ marginTop: 8 }} />
    </AuthShell>
  );
}
