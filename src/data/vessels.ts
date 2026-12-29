/**
 * Studio facts, and the App Store privacy policy of each app.
 *
 * INVARIANT: `/`, `/privacy` and `/support` name no app and no technology; both date faster than the site does.
 * Per-app policies (`/ballast/privacy`) are static and `noindex`, live only for App Store Connect. Retired ones (`/tare`,
 * `/knurl`, `/gram`) redirect there through `public/_redirects`.
 */

export interface UnlistedAppPrivacy {
  readonly slug: 'ballast';
  readonly name: string;
  readonly repoUrl: string;
  readonly repoLabel: string;
  readonly platform: string;
  readonly summary: string;
  readonly networkPosture: string;
  readonly appStoreLabel: 'Data Not Collected';
  readonly dataAccess: readonly string[];
  readonly networkBoundary: string;
  readonly storageModel: string;
  readonly thirdPartySdks: string;
}

export const STUDIO = {
  name: 'Bulkhead Studio',
  domain: 'https://bulkhead.studio',
  orgUrl: 'https://github.com/Bulkhead-Studio',
  securityUrl: 'https://github.com/Bulkhead-Studio/web/security/advisories',
  supportEmail: 'support@bulkhead.studio',
} as const;

export const AGENT_OS_URL = 'https://github.com/Bulkhead-Studio/agent-os';

export const UNLISTED_APP_PRIVACY: readonly UnlistedAppPrivacy[] = [
  {
    slug: 'ballast',
    name: 'Ballast',
    repoUrl: 'https://github.com/Bulkhead-Studio/ballast',
    repoLabel: 'github.com/Bulkhead-Studio/ballast',
    platform: 'iOS 26+ · watchOS · HealthKit · WorkoutKit · CoreBluetooth',
    summary:
      'Strength, running, recovery, nutrition, and smart-scale tracking with Apple Health as truth and local Ballast MCP. Bulkhead Studio is one person, not a company. It operates zero servers and collects zero personal data.',
    networkPosture: 'Zero studio backend · User-controlled optional connections only',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Apple HealthKit (workouts, sleep, recovery, dietary nutrition, body measurements, and optional medications) read and written strictly on-device at your explicit authorization.',
      'Apple Watch WorkoutKit to record outdoor runs and push structured planned workouts directly onto your paired Watch.',
      'Bluetooth (CoreBluetooth) strictly to read local weight and impedance packets from compatible nearby smart scales.',
    ],
    networkBoundary:
      'Bulkhead Studio operates zero servers, user accounts, analytics pipelines, or crash collectors, and receives zero data. Core training, nutrition, and smart-scale workflows run completely offline. Optional connections start off and remain strictly user-controlled: your private Apple iCloud container (with Mac Health mirroring off by default), local loopback Ballast MCP grants controlled from iPhone, user-configured HTTPS webhooks with Keychain credentials, or opt-in AI providers (on-device Apple models, Apple Private Cloud Compute, or self-serve Sign in with ChatGPT with zero bundled credentials).',
    storageModel:
      'Apple Health holds authorized measurements and workouts. Ballast keeps rebuildable Health mirrors and food-log widget state locally on device, stores Ballast-owned training configuration and logs in your personal Apple iCloud container under your Apple ID, and seals webhook and OAuth credentials in iOS Keychain.',
    thirdPartySdks:
      'None. Zero analytics, zero crash-reporting SDKs, zero ad frameworks, zero bundled AI credentials, and zero tracking pixels.',
  },
] as const;
