// ALL user-facing text of the Admin web lives here (AGENTS.md: no hard-coded text in screens).
// English only for now (W3-W4, internal tool). To add Arabic later: make a second object with the same keys
// and pick one by language in `t`. No screen has to change.
const en = {
  appName: 'GoldMate Admin',
  signInTitle: 'Admin sign in',
  email: 'Email',
  password: 'Password',
  signIn: 'Sign in',
  signingIn: 'Signing in…',
  signOut: 'Sign out',
  loading: 'Loading…',
  retry: 'Try again',
  supabaseMissing: 'Supabase keys are missing. Copy .env.example to .env and fill VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.',
  loginFailed: 'Sign in failed. Check the email and password.',
  deniedTitle: 'Access denied',
  deniedBody: 'This account is not an admin. Only admin accounts can use this panel.',
  checkFailedTitle: 'Cannot check your role',
  checkFailedBody: 'The API did not answer. Make sure services/api is running and VITE_API_URL is correct.',
  signedInAs: 'Signed in as',

  navSettings: 'Settings',
  navShops: 'Shop review',
  navRanges: 'Making-charge ranges',
  navPrices: 'Gold prices',
  comingSoonTitle: 'Coming soon',
  comingSoonBody: 'This page is built later in the plan.',

  settingsTitle: 'Settings',
  settingsIntro: 'These values are read by the API. The app never hard-codes them.',
  mockNotice: 'Mock mode: changes stay in this browser tab only and nothing is sent to the server.',
  save: 'Save',
  saving: 'Saving…',
  saved: 'Saved',
  loadSettingsFailed: 'Could not load the settings.',
  saveFailed: 'Could not save. Check the value and try again.',
  invalidValue: 'Invalid value.',

  spreadLabel: 'Default Spread',
  spreadHelp: 'Fixed amount per gram of 24K gold, in piasters (100 piasters = 1 EGP). Whole number, 0 or more.',
  spreadPreview: '= {value} EGP per gram',
  premiumLabel: 'Local market premium',
  premiumHelp: 'Percent added to the international gram price. From 0 to 50.',
  nisabLabel: 'Zakat nisab',
  nisabHelp: 'Threshold in grams of 24K gold. Greater than 0.',
  rateLabel: 'Zakat rate',
  rateHelp: 'A fraction, not a percent: 0.025 means 2.5%. Greater than 0 and at most 1.',
  ratePreview: '= {value}%',
} as const

export type StringKey = keyof typeof en

export function t(key: StringKey, values: Record<string, string | number> = {}): string {
  return Object.entries(values).reduce<string>((text, [name, value]) => text.replace(`{${name}}`, String(value)), en[key])
}
