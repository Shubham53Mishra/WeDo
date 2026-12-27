import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/ui/AppText';
import { Button } from '@/components/ui/Button';
import { Header, SectionTitle } from '@/components/ui/Header';
import { ErrorBanner, SuccessBanner } from '@/components/ui/States';
import { Screen } from '@/components/ui/Screen';
import { TextField } from '@/components/ui/TextField';
import { useUser } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { feedbackApi } from '@/services/data';
import { authErrorMessage } from '@/services/users';

const FAQ = [
  {
    q: 'How do I add a task?',
    a: 'Tap the + button in the middle of the tab bar and choose "Task", or use "Add task" on Home.',
  },
  {
    q: 'How is my productivity score calculated?',
    a: 'It is the share of tasks due this week that you have completed. The arrow compares it with the previous week.',
  },
  {
    q: 'How does the day streak work?',
    a: 'Your streak counts consecutive days on which you completed at least one task.',
  },
  {
    q: 'Is my data synced?',
    a: 'Yes. Everything is stored in your Firebase account and syncs in real time across devices where you are logged in.',
  },
  {
    q: 'Why did a reminder not arrive?',
    a: 'Check that notifications are on for WeDo, in Settings here and in the phone. After "Force stop" in the phone settings nothing arrives until you open WeDo again, and a reminder is missed if the phone is switched off at that moment. On some phones battery saving also stops reminders: in the phone settings, set WeDo to "Unrestricted" or allow it to start by itself.',
  },
  {
    q: 'How do I change my photo or password?',
    a: 'Open Profile, then Settings. You can also tap your photo on the Profile screen to change it.',
  },
];

export default function Help() {
  const { colors } = useTheme();
  const { uid } = useUser();
  const [open, setOpen] = useState<number | null>(0);
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const send = async () => {
    if (!message.trim()) return setError('Please write a message.');
    setError(null);
    setSending(true);
    try {
      await feedbackApi.send(uid, message);
      setMessage('');
      setSent(true);
    } catch (e) {
      setError(authErrorMessage(e));
    } finally {
      setSending(false);
    }
  };

  return (
    <Screen>
      <Header title="Help and support" back />
      <View>
        {FAQ.map((f, i) => (
          <Pressable
            key={f.q}
            onPress={() => setOpen(open === i ? null : i)}
            accessibilityRole="button"
            accessibilityState={{ expanded: open === i }}
            style={[styles.item, i < FAQ.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.border }]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <AppText weight="semibold" size={17} style={{ flex: 1, marginRight: 12 }}>
                {f.q}
              </AppText>
              <Feather name={open === i ? 'minus' : 'plus'} size={20} color={colors.text} />
            </View>
            {open === i && (
              <AppText size={16} tone="secondary" style={{ marginTop: 8, marginRight: 32 }}>
                {f.a}
              </AppText>
            )}
          </Pressable>
        ))}
      </View>

      <SectionTitle title="Send us feedback" />
      <View>
        <ErrorBanner message={error} />
        <SuccessBanner message={sent ? 'Thanks. Your message was sent.' : null} />
        <TextField
          placeholder="Tell us what's on your mind…"
          value={message}
          onChangeText={(v) => {
            setMessage(v);
            setSent(false);
          }}
          multiline
          maxLength={5000}
        />
        <Button title="Send" onPress={send} loading={sending} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  item: { paddingVertical: 18 },
});
