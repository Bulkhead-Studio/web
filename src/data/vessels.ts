/**
 * Studio domains and unlisted App Store Connect privacy manifests for bulkhead.studio.
 *
 * INVARIANT: Homepage (`/`), `/privacy`, and `/support` intentionally expose zero individual
 * project details — only the studio thesis and five craft domains. Per-app privacy routes
 * (`/tare/privacy`, `/knurl/privacy`, `/gram/privacy`, `/messanen/privacy`) remain live,
 * static, and unlisted (`noindex`) solely for App Store Connect compliance.
 */

export interface DomainPlate {
  readonly index: string;
  readonly azimuth: string;
  readonly deg: number;
  readonly tag: string;
  readonly title: string;
  readonly detail: string;
  readonly accent: 'emerald' | 'brass';
}

export interface UnlistedAppPrivacy {
  readonly code: string;
  readonly slug: 'tare' | 'knurl' | 'gram' | 'messanen';
  readonly name: string;
  readonly platform: string;
  readonly role: string;
  readonly networkPosture: string;
  readonly appStoreLabel: 'Data Not Collected';
  readonly dataAccess: readonly string[];
  readonly networkBoundary: string;
  readonly storageModel: string;
  readonly thirdPartySdks: string;
}

export const STUDIO = {
  name: 'Bulkhead Studio',
  tagline: 'One-man agentic software factory.',
  domain: 'https://bulkhead.studio',
  orgUrl: 'https://github.com/Bulkhead-Studio',
  securityUrl: 'https://github.com/Bulkhead-Studio/web/security/advisories',
  supportEmail: 'support@bulkhead.studio',
  license: 'MIT',
} as const;

export const DOMAINS: readonly DomainPlate[] = [
  {
    index: '01',
    azimuth: '000°',
    deg: 0,
    tag: 'APPLE',
    title: 'iOS, watchOS & macOS',
    detail: 'Native Swift instruments, OS extensions, and 0%-idle hardware handoffs.',
    accent: 'emerald',
  },
  {
    index: '02',
    azimuth: '072°',
    deg: 72,
    tag: 'BIOMETRICS',
    title: 'Health & Biometrics',
    detail: 'On-device Apple HealthKit kernels and local sensor pipelines.',
    accent: 'emerald',
  },
  {
    index: '03',
    azimuth: '144°',
    deg: 144,
    tag: 'INFERENCE',
    title: 'Local AI & Inference',
    detail: 'Private on-device intelligence, local runtimes, and open MCP bridges.',
    accent: 'brass',
  },
  {
    index: '04',
    azimuth: '216°',
    deg: 216,
    tag: 'PHYSICAL',
    title: 'Smart Home & Hardware',
    detail: 'Deterministic local-LAN automation, voice hubs, and embedded devices.',
    accent: 'brass',
  },
  {
    index: '05',
    azimuth: '288°',
    deg: 288,
    tag: 'SUBSTRATE',
    title: 'Local-First Tools & Infra',
    detail: 'Zero-telemetry utilities, native CLIs, and autonomous agent harnesses.',
    accent: 'emerald',
  },
] as const;

export const UNLISTED_APP_PRIVACY: readonly UnlistedAppPrivacy[] = [
  {
    code: 'BH-01',
    slug: 'tare',
    name: 'Tare',
    platform: 'iOS · CoreBluetooth · HealthKit',
    role: 'BLE smart scales to Apple Health Body Measurements',
    networkPosture: 'Zero network',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Bluetooth (CoreBluetooth) strictly to read local weight and impedance packets from nearby smart scales.',
      'Apple HealthKit Body Measurements (read & write) strictly on-device at your explicit authorization.',
    ],
    networkBoundary:
      'Tare makes zero outbound network requests. No Bulkhead Studio servers exist, and no scale or health readings ever leave your device through Tare.',
    storageModel:
      'Apple HealthKit is the durable store. Local app preferences remain on your device inside standard iOS sandboxing.',
    thirdPartySdks: 'None. Zero analytics, zero crash-reporting SDKs, zero ad frameworks, zero tracking pixels.',
  },
  {
    code: 'BH-02',
    slug: 'knurl',
    name: 'Knurl',
    platform: 'iOS · watchOS · HealthKit · WorkoutKit',
    role: 'HealthKit delta sync, Watch WorkoutKit scheduling, and Keychain webhooks',
    networkPosture: 'User webhooks & private iCloud only',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Apple HealthKit workout, sleep, activity, and recovery metrics authorized by you for delta sync and Watch scheduling.',
      'Apple Watch WorkoutKit to push structured planned workouts directly onto your paired Watch.',
    ],
    networkBoundary:
      'Bulkhead Studio operates zero servers and receives zero data. Network traffic occurs only to your own private Apple iCloud container or endpoints you explicitly configure and authenticate via iOS Keychain.',
    storageModel:
      'Health data lives in Apple HealthKit; optional sync envelopes live in your personal Apple iCloud container under your Apple ID; webhook credentials are sealed in iOS Keychain.',
    thirdPartySdks: 'None. Zero analytics, zero telemetry beacons, zero third-party cloud relays.',
  },
  {
    code: 'BH-03',
    slug: 'gram',
    name: 'Gram',
    platform: 'iOS · HealthKit Dietary*',
    role: 'On-device macro and point nutrition logging to Apple Health',
    networkPosture: 'Zero network',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Apple HealthKit Dietary* nutrition types (calories, protein, carbohydrates, fat, fiber, and related intake metrics) authorized by you.',
    ],
    networkBoundary:
      'Gram makes zero network requests. Entries are written directly to local Apple HealthKit and never transmitted to Bulkhead Studio or any third party.',
    storageModel:
      'Apple HealthKit holds your nutrition samples; custom presets and points stay strictly on-device in the iOS app container.',
    thirdPartySdks: 'None. Zero analytics, zero ad SDKs, zero account walls.',
  },
  {
    code: 'BH-04',
    slug: 'messanen',
    name: 'Messanen',
    platform: 'iOS · ILMessageFilterExtension',
    role: 'On-device SMS and RCS spam filtering',
    networkPosture: 'Zero network in extension',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Unknown-sender SMS/RCS metadata passed by iOS to ILMessageFilterExtension solely to classify Allow, Junk, Transaction, or Promotion locally.',
    ],
    networkBoundary:
      'The ILMessageFilterExtension has zero network access and cannot contact any server. Message text and sender identifiers never leave your iPhone.',
    storageModel:
      'Filter rules and classifier weights live entirely on-device inside the signed app group container.',
    thirdPartySdks: 'None. Zero cloud lookup APIs, zero telemetry, zero message logging.',
  },
] as const;
