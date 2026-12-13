/**
 * Studio craft domains and unlisted App Store Connect privacy manifests for bulkhead.studio.
 *
 * INVARIANT: Homepage (`/`), `/privacy`, and `/support` intentionally expose zero individual
 * project details — only the studio thesis and five full-spectrum craft domains. Active per-app
 * privacy routes (`/ballast/privacy`, `/messanen/privacy`) remain live, static, and unlisted
 * (`noindex`) solely for App Store Connect compliance; retired routes (`/tare/privacy`,
 * `/knurl/privacy`, `/gram/privacy`) 301-redirect to `/ballast/privacy` via `public/_redirects`.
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
  readonly slug: 'ballast' | 'messanen';
  readonly name: string;
  readonly repoUrl: string;
  readonly repoLabel: string;
  readonly platform: string;
  readonly role: string;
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
    tag: 'CUDA / AI',
    title: 'GPU Inference & Local AI',
    detail: 'Custom C++20, CUDA & PTX inference engines, local-first AI runtimes, and zero-cloud serving.',
    accent: 'brass',
  },
  {
    index: '02',
    azimuth: '072°',
    deg: 72,
    tag: 'AGENTS / MCP',
    title: 'Agent Harnesses & MCP',
    detail: 'Policy-governed agent runtimes and self-hosted MCP workspaces engineered in Rust, Go, and Swift.',
    accent: 'emerald',
  },
  {
    index: '03',
    azimuth: '144°',
    deg: 144,
    tag: 'SIMULATION',
    title: 'GPU Physics & Simulation',
    detail: 'Real-time 3D GPU aerodynamics, deterministic numerical solvers, and custom compute pipelines.',
    accent: 'brass',
  },
  {
    index: '04',
    azimuth: '216°',
    deg: 216,
    tag: 'RUST / HW',
    title: 'Rust Hardware & Appliances',
    detail: 'Pure-Rust voice hubs, local-LAN smart-home appliances, and deterministic embedded controllers.',
    accent: 'emerald',
  },
  {
    index: '05',
    azimuth: '288°',
    deg: 288,
    tag: 'SWIFT / OS',
    title: 'Native Apple Instruments',
    detail: 'Swift iOS, watchOS & macOS instruments, HealthKit & BLE sensor kernels, and 0%-idle extensions.',
    accent: 'emerald',
  },
] as const;

export const UNLISTED_APP_PRIVACY: readonly UnlistedAppPrivacy[] = [
  {
    code: 'BH-01',
    slug: 'ballast',
    name: 'Ballast',
    repoUrl: 'https://github.com/Bulkhead-Studio/ballast',
    repoLabel: 'github.com/Bulkhead-Studio/ballast',
    platform: 'iOS 26+ · watchOS · HealthKit · WorkoutKit · CoreBluetooth',
    role: 'Strength, running, recovery, nutrition, and smart-scale tracking with Apple Health as truth and local Ballast MCP',
    summary:
      'Strength, running, recovery, nutrition, and smart-scale tracking with Apple Health as truth and local Ballast MCP. Bulkhead Studio operates zero servers and collects zero personal data.',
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
  {
    code: 'BH-02',
    slug: 'messanen',
    name: 'Messanen',
    repoUrl: 'https://github.com/Bulkhead-Studio/messanen',
    repoLabel: 'github.com/Bulkhead-Studio/messanen',
    platform: 'iOS 26+ · ILMessageFilterExtension · Control Center · On-Device Apple Intelligence',
    role: 'Zero-network on-device SMS and RCS spam gate with on-device Apple Intelligence rule tuning',
    summary:
      'Zero-network on-device SMS and RCS spam gate with on-device Apple Intelligence rule tuning. Zero outbound network requests across the app and extensions; zero personal data collected.',
    networkPosture: '100% zero network across app and extensions',
    appStoreLabel: 'Data Not Collected',
    dataAccess: [
      'Unknown-sender SMS/RCS metadata passed by iOS to ILMessageFilterExtension strictly on-device to classify Allow or Spam locally (<2 ms).',
      'Explicit user-triggered sender or pasted message input in the host app or Control Center to teach filter rules; Messanen never reads the clipboard silently.',
    ],
    networkBoundary:
      'Messanen is a 100% zero-network application across the host app, MessanenCore, ILMessageFilterExtension, and Control Center extensions (no URLSession, Network, or AuthenticationServices code). Optional rule tuning runs exclusively on Apple on-device FoundationModels; message text and sender identifiers never leave your iPhone.',
    storageModel:
      'Compiled policy packs and classifier weights live strictly on-device inside the signed local App Group container, opened read-only by the message filter extension.',
    thirdPartySdks: 'None. Zero cloud lookup APIs, zero analytics, zero telemetry, and zero message logging.',
  },
] as const;
