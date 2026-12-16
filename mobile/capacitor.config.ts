import type { CapacitorConfig } from "@capacitor/cli";

/**
 * InkLucus for Android and iOS: a native shell that loads the live website, so every update deployed to
 * the server reaches the apps instantly (no app-store resubmission for content or feature changes).
 * Set INKLUCUS_URL to point a test build at another server, e.g. http://10.0.2.2:3000 for a local dev server.
 */
const url = process.env.INKLUCUS_URL ?? "https://inklucus.com";

const config: CapacitorConfig = {
  appId: "com.inklucus.app",
  appName: "InkLucus",
  webDir: "www",
  // The website recognises the app by this marker and hides purchasing (app-store billing rules).
  appendUserAgent: "InkLucusApp",
  backgroundColor: "#0c0a09",
  server: {
    url,
    cleartext: url.startsWith("http://"),
    // Shown (from www/) when the site can't be reached, e.g. no data connection on first launch.
    errorPath: "offline.html",
  },
  android: {
    allowMixedContent: false,
  },
  ios: {
    contentInset: "automatic",
    // Lets the website's offline service worker run inside the iOS web view (needs WKAppBoundDomains, see README).
    limitsNavigationsToAppBoundDomains: true,
  },
  plugins: {
    SplashScreen: { launchShowDuration: 1200, backgroundColor: "#0c0a09", showSpinner: false },
  },
};

export default config;
