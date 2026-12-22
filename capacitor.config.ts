import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  // The registered Apple identifier differs from the Play Store package.
  appId: process.argv.includes('ios') ? 'com.replow.app' : 'com.repflow.app',
  appName: 'Repflow',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: '#173d34',
      style: 'DARK',
    },
    PushNotifications: {
      presentationOptions: ['badge', 'sound', 'alert'],
    },
  },
};

export default config;
