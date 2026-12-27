import type { ConfigContext, ExpoConfig } from 'expo/config';

/**
 * app.json, plus what push notifications need. google-services.json (Firebase's public Android
 * config, not a secret key) is git-ignored: locally it's read from the project folder, and in an
 * EAS build from the GOOGLE_SERVICES_JSON file variable.
 */
export default ({ config }: ConfigContext): ExpoConfig => ({
  ...(config as ExpoConfig),
  android: {
    ...config.android,
    // Reminders at the exact minute: USE_EXACT_ALARM from Android 13, SCHEDULE_EXACT_ALARM on Android 12.
    permissions: [
      ...(config.android?.permissions ?? []),
      'android.permission.USE_EXACT_ALARM',
      'android.permission.SCHEDULE_EXACT_ALARM',
    ],
    googleServicesFile: process.env.GOOGLE_SERVICES_JSON ?? './google-services.json',
  },
  plugins: [
    ...(config.plugins ?? []),
    // FCM messages without a channel land in the reminder channel; it has the default importance and sound.
    ['expo-notifications', { defaultChannel: 'daily-reminders' }],
    './plugins/with-time-change',
  ],
});
