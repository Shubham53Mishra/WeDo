import { Feather } from '@expo/vector-icons';
import { forwardRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputInstance, type TextInputProps } from 'react-native';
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
  { label, icon, error, secure, style, multiline, editable = true, ...rest },
  ref,
) {
  const { colors } = useTheme();
  const [hidden, setHidden] = useState(true);
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ marginBottom: 18 }}>
      {label && (
        <AppText size={14} weight="semibold" style={{ marginBottom: 8 }}>
          {label}
        </AppText>
      )}
      <View
        style={[
          styles.box,
          {
            backgroundColor: editable ? colors.surfaceAlt : 'transparent',
            borderColor: error
              ? colors.danger
              : focused
                ? colors.primary
                : editable
                  ? colors.surfaceAlt
                  : colors.border,
            alignItems: multiline ? 'flex-start' : 'center',
          },
        ]}
      >
        {icon && (
          <Feather
            name={icon}
            size={18}
            color={focused ? colors.text : colors.textMuted}
            style={{ marginRight: 10, marginTop: multiline ? 16 : 0 }}
          />
        )}
        <TextInput
          accessibilityLabel={label ?? rest.placeholder}
          maxFontSizeMultiplier={1.4}
          {...(secure && { autoCapitalize: 'none', autoCorrect: false })}
          {...rest}
          ref={ref}
          editable={editable}
          placeholderTextColor={colors.textMuted}
          selectionColor={colors.primary}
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
            { color: editable ? colors.text : colors.textSecondary },
            multiline && styles.multiline,
            style,
          ]}
        />
        {secure && (
          <Pressable
            onPress={() => setHidden((h) => !h)}
            hitSlop={12}
            accessibilityRole="button"
            accessibilityLabel={hidden ? 'Show password' : 'Hide password'}
            style={{ marginLeft: 10 }}
          >
            <Feather name={hidden ? 'eye' : 'eye-off'} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {!!error && (
        <AppText size={13} tone="danger" style={{ marginTop: 6 }} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    minHeight: 56,
    borderWidth: 1.5,
    borderRadius: radius.md,
    paddingHorizontal: 16,
  },
  input: { flex: 1, minWidth: 0, minHeight: 53, fontFamily: fonts.regular, fontSize: 16, paddingVertical: 0 },
  multiline: { minHeight: 104, paddingTop: 14, paddingBottom: 14, lineHeight: 22, textAlignVertical: 'top' },
});
