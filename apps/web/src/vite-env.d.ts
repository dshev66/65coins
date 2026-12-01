/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

interface ImportMetaEnv {
  readonly VITE_APP_NAME: string;
  readonly VITE_API_BASE_URL: string;
  readonly VITE_DEFAULT_LOCALE: "ru" | "en";
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

/** Semver from apps/web/package.json, inlined at build time. */
declare const __APP_VERSION__: string;
/** ISO-8601 timestamp of the Vite production/dev build. */
declare const __APP_RELEASED_AT__: string;
