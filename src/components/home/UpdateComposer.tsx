import { Feather } from '@expo/vector-icons';
import { useState } from 'react';
import { AccessibilityInfo, Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { defaultFormat, notesApi } from '@/services/data';
import { authErrorMessage } from '@/services/users';
import { fonts, radius } from '@/theme/typography';

/** One-line way to log work from Home. Each update is an ordinary note, so it also appears in Notes. */
export function UpdateComposer({ uid, onFocus }: { uid: string; onFocus?: () => void }) {
  const { colors } = useTheme();
  const [text, setText] = useState('');
  const ready = !!text.trim();

  const save = () => {
    const content = text.trim();
    if (!content) return;
    // The note shows in the timeline straight away, so clear now and restore the words only if saving fails.
    setText('');
    notesApi
      .create(uid, { content, color: 'primary', format: defaultFormat, imageUrl: null, imagePublicId: null })
      .then(() => AccessibilityInfo.announceForAccessibility('Update saved'))
      .catch((e) => {
        setText((current) => current || content);
        Alert.alert("Couldn't save your update", authErrorMessage(e));
      });
  };

  return (
    <View style={[styles.box, { backgroundColor: colors.surfaceAlt }]}>
      <TextInput
        value={text}
        onChangeText={setText}
        onFocus={onFocus}
        onSubmitEditing={save}
        submitBehavior="blurAndSubmit"
        returnKeyType="done"
        multiline
        maxLength={2000}
        maxFontSizeMultiplier={1.3}
        placeholder="What did you work on?"
        placeholderTextColor={colors.textMuted}
        selectionColor={colors.primary}
        accessibilityLabel="What did you work on?"
        style={[styles.input, { color: colors.text }]}
      />
      <Pressable
        onPress={save}
        disabled={!ready}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Save update"
        accessibilityState={{ disabled: !ready }}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: ready ? colors.panel : 'transparent', opacity: pressed ? 0.8 : 1 },
        ]}
      >
        <Feather name={ready ? 'arrow-up' : 'plus'} size={20} color={ready ? colors.onPanel : colors.textMuted} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', alignItems: 'flex-end', borderRadius: radius.md, paddingLeft: 16, paddingRight: 6 },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 50,
    maxHeight: 120,
    paddingTop: 14,
    paddingBottom: 14,
    fontFamily: fonts.regular,
    fontSize: 16,
    lineHeight: 22,
    textAlignVertical: 'center',
  },
  button: {
    width: 38,
    height: 38,
    marginBottom: 6,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
