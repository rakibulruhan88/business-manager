import type { ConfigContext, ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
export default ({ config }: ConfigContext): ExpoConfig => {
  const projectId = process.env.EXPO_PUBLIC_EAS_PROJECT_ID;
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || './google-services.json';
  return {
    ...config, name: config.name || 'Versity', slug: config.slug || 'versity-business-management',
    android: { ...config.android, package: process.env.ANDROID_PACKAGE || 'com.versity.businessmanagement', ...(existsSync(googleServicesFile) ? { googleServicesFile } : {}) },
    extra: { ...config.extra, ...(projectId ? { eas: { ...config.extra?.eas, projectId } } : {}) },
    plugins: [...(config.plugins || []), ['expo-notifications', { defaultChannel: 'account-security', color: '#B78460' }]],
  };
};
