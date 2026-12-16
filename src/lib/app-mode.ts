import { headers } from "next/headers";

/**
 * The Android and iOS apps are thin shells around this website (see mobile/README.md). Their web view
 * adds this marker to its User-Agent. App-store rules (Apple 3.1.1, Google Play Payments) require digital
 * content bought inside an app to use the store's own billing, so in the apps InkLucus behaves as a
 * "reader app": people read, listen and watch what they already own, and buy on the website.
 */
export const APP_UA_MARKER = "InkLucusApp";

export const STORE_APP_NOTICE = "Purchases and wallet top-ups aren't available in the app. Anything you own on your InkLucus account is available here.";

export function isStoreAppUserAgent(ua: string | null | undefined): boolean {
  return !!ua && ua.includes(APP_UA_MARKER);
}

export async function inStoreApp(): Promise<boolean> {
  return isStoreAppUserAgent((await headers()).get("user-agent"));
}
