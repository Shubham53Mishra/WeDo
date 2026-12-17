import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { missingFirebaseKeys } from '@/lib/firebase';
import { lightPalette as c } from '@/theme/colors';
import { IconTile } from './IconTile';
import { AppText } from './ui/AppText';

/** Shown instead of the app when the Firebase environment variables are missing. */
export function ConfigMissing() {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: c.background }}
      contentContainerStyle={{ padding: 24, paddingTop: insets.top + 40 }}
    >
      <IconTile icon="alert-triangle" color={c.orange} background={c.orangeSoft} size={56} />
      <AppText size={24} weight="bold" style={{ marginTop: 20 }}>
        Firebase isn&apos;t configured
      </AppText>
      <AppText tone="secondary" style={{ marginTop: 8 }}>
        Copy .env.example to .env in the project root, fill in your Firebase web app config, then restart Expo with
        &quot;npx expo start --clear&quot;.
      </AppText>
      <View style={{ marginTop: 20, padding: 16, borderRadius: 16, backgroundColor: c.surfaceAlt }}>
        <AppText weight="semibold" style={{ marginBottom: 8 }}>
          Missing values
        </AppText>
        {missingFirebaseKeys.map((k) => (
          <AppText key={k} size={13} tone="danger">
            • {k}
          </AppText>
        ))}
      </View>
    </ScrollView>
  );
}
