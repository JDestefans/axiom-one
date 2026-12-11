const target = process.env.AXIOM_ENV || 'development';
const labels = { development: 'AXIOM ONE Dev', preview: 'AXIOM ONE Preview', production: 'AXIOM ONE' };
const suffixes = { development: '.dev', preview: '.preview', production: '' };
if (!Object.hasOwn(labels, target)) throw new Error('Invalid AXIOM_ENV');
const bundleIdentifier = 'com.axiomone.client' + suffixes[target];
const associatedDomain = process.env.AXIOM_ASSOCIATED_DOMAIN;

module.exports = {
  name: labels[target],
  slug: 'axiom-one-client',
  version: '0.1.0',
  scheme: 'axiomone' + (target === 'production' ? '' : '-' + target),
  orientation: 'portrait',
  userInterfaceStyle: 'automatic',
  icon: './assets/icon.png',
  splash: { image: './assets/mark.png', backgroundColor: '#07131a', resizeMode: 'contain' },
  web: { bundler: 'metro' },
  ios: {
    bundleIdentifier,
    buildNumber: '1',
    supportsTablet: true,
    ...(associatedDomain ? { associatedDomains: ['applinks:' + associatedDomain] } : {}),
    infoPlist: {
      NSFaceIDUsageDescription: 'Unlock AXIOM ONE on this device after signing in.',
      NSCameraUsageDescription: 'Capture a lab document or private progress photo when you choose.',
      NSPhotoLibraryUsageDescription: 'Select a lab document or private progress photo when you choose.',
      ITSAppUsesNonExemptEncryption: false,
    },
    privacyManifests: {
      NSPrivacyAccessedAPITypes: [
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryUserDefaults', NSPrivacyAccessedAPITypeReasons: ['CA92.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryFileTimestamp', NSPrivacyAccessedAPITypeReasons: ['C617.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategoryDiskSpace', NSPrivacyAccessedAPITypeReasons: ['E174.1'] },
        { NSPrivacyAccessedAPIType: 'NSPrivacyAccessedAPICategorySystemBootTime', NSPrivacyAccessedAPITypeReasons: ['35F9.1'] },
      ],
    },
  },
  android: { package: bundleIdentifier, versionCode: 1, adaptiveIcon: {
    foregroundImage: './assets/mark.png', backgroundColor: '#07131a',
  }, blockedPermissions: ['android.permission.RECORD_AUDIO'] },
  plugins: ['expo-router','expo-secure-store','expo-local-authentication','expo-notifications',
    ['expo-image-picker', { microphonePermission: false }],
  ],
  extra: {
    environment: target,
    ...(process.env.AXIOM_EAS_PROJECT_ID ? {eas:{projectId:process.env.AXIOM_EAS_PROJECT_ID}} : {}),
  },
};
