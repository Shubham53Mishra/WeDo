import { Feather } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import {
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputProps,
} from 'react-native';
import { useTheme } from '@/context/ThemeContext';
import { fonts, radius } from '@/theme/typography';
import { AppText } from './AppText';

interface Props extends TextInputProps {
  label?: string;
  icon?: keyof typeof Feather.glyphMap;
  error?: string | null;
  secure?: boolean;
}

export const TextField = forwardRef<TextInputInstance, Props>(function TextField(
  { label, icon, error, secure, style, multiline, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 14 }}>
      {label && (
        <AppText size={13} weight="medium" tone="secondary" style={{ marginBottom: 6 }}>
          {label}
        </AppText>
      )}
      <View
        style={[
          styles.box,
          {
            backgroundColor: colors.surface,
            borderColor: error ? colors.danger : focused ? colors.primary : colors.border,
            minHeight: multiline ? 96 : 52,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}
      >
        {icon && (
          <Feather
            name={icon}
            size={18}
            color={focused ? colors.primary : colors.textMuted}
            style={{ marginRight: 10, marginTop: multiline ? 14 : 0 }}
          />
        )}
        <TextInput
          {...rest}
          ref={ref}
          placeholderTextColor={colors.textMuted}
          secureTextEntry={secure && hidden}
          multiline={multiline}
          onFocus={(e) => {
            setFocused(true);
            rest.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            rest.onBlur?.(e);
          }}
          style={[
            styles.input,
            { color: colors.text, fontFamily: fonts.regular, paddingTop: multiline ? 14 : 0 },
            multiline && { textAlignVertical: 'top', minHeight: 90 },
            style,
          ]}
        />
        {secure && (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10} accessibilityLabel="Toggle password visibility">
            <Feather name={hidden ? 'eye-off' : 'eye'} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {!!error && (
        <AppText size={12} tone="danger" style={{ marginTop: 4 }}>
          {error}
        </AppText>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 14,
  },
  input: { flex: 1, fontSize: 15, paddingVertical: 12 },
});
