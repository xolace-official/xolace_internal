import type { ConfigContext, ExpoConfig } from "expo/config";

/**
 * app.json, plus Firebase's settings file for Android pushes. The repo is public, so the file isn't
 * in it: EAS hands it to each build as a file variable (GOOGLE_SERVICES_JSON). Without it, as in
 * Expo Go, everything works except pushes on Android.
 */
export default function appConfig({ config }: ConfigContext): ExpoConfig {
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON;
  return {
    ...config,
    name: config.name ?? "Cadence",
    slug: config.slug ?? "cadence",
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
  };
}
