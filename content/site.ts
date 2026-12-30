// Site-wide configuration. Browser-safe: values come from process.env when the
// build scripts run (scripts/load-env.ts loads .env first) and fall back to
// sensible defaults in the browser bundle.
const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process;
const env = (k: string, fallback = '') => ((proc?.env?.[k] ?? fallback) + '').trim();

export const site = {
  name: 'Boredory',
  url: (env('SITE_URL', 'https://boredory.com') || 'https://boredory.com').replace(/\/$/, ''),
  tagline: 'Tiny stress-relief games for bored moments.',
  description:
    'Play 50 free stress-relief games in your browser — satisfying sims, fidget toys, classic remakes, roguelites and more. No download, no sign-up, instant fun.',
  email: env('CONTACT_EMAIL', 'hello@boredory.com'),
  author: 'Boredory Editorial Team',
  adsenseClient: env('ADSENSE_CLIENT'),
  adSlots: {
    infeed: env('ADSENSE_SLOT_INFEED'),
    game: env('ADSENSE_SLOT_GAME'),
    article: env('ADSENSE_SLOT_ARTICLE'),
  },
  gscVerification: env('GOOGLE_SITE_VERIFICATION'),
  cfBeaconToken: env('CF_BEACON_TOKEN'),
  amazonTag: env('AMAZON_TAG'),
  buildDate: new Date().toISOString().slice(0, 10),
};

export type Site = typeof site;
