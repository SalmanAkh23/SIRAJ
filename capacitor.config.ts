import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.siraj.app",
  appName: "SIRAJ",
  webDir: "www",
  server: {
    androidScheme: "https",
  },
  plugins: {
    SplashScreen: {
      launchAutoHide: true,
      launchShowDuration: 0,
      backgroundColor: "#F8F7F2",
      androidSplashResourceName: "splash",
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#F8F7F2",
    },
  },
};

export default config;
