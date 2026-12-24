import type {
  GPassTier,
  LegacyAccount,
  PlanDefinition,
  SubscriptionPlan,
  UserProfile,
} from '../types/luna';

export const ADMIN_EMAIL = 'higarretthere@gmail.com';

export function getMyLuLabUrl(): string {
  const configured = (import.meta.env.VITE_MYLULAB_URL as string | undefined)?.trim();
  return configured || 'https://mylulab.com';
}

export const PLAN_DEFINITIONS: Record<SubscriptionPlan, PlanDefinition> = {
  free: {
    id: 'free',
    name: 'LuLab Core',
    tierLabel: 'Base Plan',
    audience: 'For everyday private browsing',
    summary: 'Ad-free web search with SafeSearch controls and single MyLuLab sign-in.',
    aiModeIncluded: false,
    dailyAiLimit: 'Not included',
    crossServiceSearch: false,
    savedCollections: false,
    studioFilters: false,
    historyExport: false,
    experimentalAccess: false,
    maxMembers: 1,
    perks: [
      'Ad-free searches with zero sponsored results or tracking ads',
      'Fast web search with SafeSearch controls',
      'Single MyLuLab sign-in and basic search history sync',
      'Respects your MyLuLab privacy toggles',
    ],
  },
  plus: {
    id: 'plus',
    name: 'Luna Lab Plus',
    tierLabel: 'Tier 2',
    audience: 'For deeper research and connected apps',
    summary: 'Adds AI Mode, cross-service search across Luna Lab apps, and saved collections.',
    aiModeIncluded: true,
    dailyAiLimit: 'Higher daily limits',
    crossServiceSearch: true,
    savedCollections: true,
    studioFilters: false,
    historyExport: false,
    experimentalAccess: false,
    maxMembers: 1,
    perks: [
      'Everything in LuLab Core (ad-free searches)',
      'AI Mode unlocked with grounded answers, summaries, and follow-ups',
      'Cross-service search across Drive, Mail, Music, Home, and Portal',
      'Saved and pinned answers organized into collections',
      'Higher daily search and AI limits',
    ],
  },
  studio: {
    id: 'studio',
    name: 'LuLab Studio',
    tierLabel: 'Creator & Workspace',
    audience: 'For builders, researchers, and teams',
    summary: 'Full AI Mode plus advanced filters, deep archive search, history export, and beta tools.',
    aiModeIncluded: true,
    dailyAiLimit: 'Extended workspace limits',
    crossServiceSearch: true,
    savedCollections: true,
    studioFilters: true,
    historyExport: true,
    experimentalAccess: true,
    maxMembers: 1,
    perks: [
      'Everything in Luna Lab Plus, including AI Mode',
      'Advanced creator and workspace filters with deep archive search',
      'Extended search history with JSON and CSV export',
      'Early access to experimental search and AI tools',
    ],
  },
  family: {
    id: 'family',
    name: 'LuLab Family',
    tierLabel: 'Up to 5 Members',
    audience: 'For households sharing one plan',
    summary: 'Everything in Luna Lab Plus for up to 5 members with separate profiles and SafeSearch.',
    aiModeIncluded: true,
    dailyAiLimit: 'Higher limits per member',
    crossServiceSearch: true,
    savedCollections: true,
    studioFilters: false,
    historyExport: false,
    experimentalAccess: false,
    maxMembers: 5,
    perks: [
      'Everything in Luna Lab Plus, including AI Mode, for up to 5 members',
      'Separate per-member search history and saved preferences',
      'Individual SafeSearch controls for each household profile',
    ],
  },
};

export const PLAN_ORDER: SubscriptionPlan[] = ['free', 'plus', 'studio', 'family'];

/**
 * Treat plusGrantedByAdmin === true with subscriptionPlan === 'free' as effective 'plus'.
 */
export function getEffectivePlan(profile: UserProfile | null): SubscriptionPlan {
  if (!profile) return 'free';
  if (profile.subscriptionPlan === 'free' && profile.plusGrantedByAdmin === true) {
    return 'plus';
  }
  return profile.subscriptionPlan || 'free';
}

export function isVerifiedAdmin(email: string | null | undefined, emailVerified: boolean): boolean {
  return Boolean(emailVerified && email && email.toLowerCase() === ADMIN_EMAIL);
}

export const GPASS_DISCOUNT_LABELS: Record<GPassTier, string | null> = {
  tier1: '5% off madebyG & Luna Lab Media products',
  tier2: '20% off madebyG & Luna Lab Media products',
  tier3: '45% off madebyG & Luna Lab Media products',
  tier4: '50% off madebyG & Luna Lab Media products',
  none: null,
};

export function hasLegacyService(accounts: LegacyAccount[], key: string): boolean {
  const target = key.toLowerCase();
  return accounts.some((acc) => {
    const planMatch = (acc.legacyPlan || '').toLowerCase() === target;
    const svcMatch = Array.isArray(acc.services)
      ? acc.services.some((s) => String(s).toLowerCase() === target)
      : false;
    return planMatch || svcMatch;
  });
}

export function getBestGPassDiscount(accounts: LegacyAccount[]): {
  tier: GPassTier;
  label: string;
} | null {
  const rank: Record<GPassTier, number> = {
    none: 0,
    tier1: 1,
    tier2: 2,
    tier3: 3,
    tier4: 4,
  };
  let best: GPassTier = 'none';
  for (const acc of accounts) {
    const tier = acc.gpassTier;
    if (tier && rank[tier] > rank[best]) {
      best = tier;
    }
  }
  const label = GPASS_DISCOUNT_LABELS[best];
  if (best === 'none' || !label) return null;
  return { tier: best, label };
}

export const REGION_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'global', label: 'Global' },
  { value: 'us', label: 'United States' },
  { value: 'ca', label: 'Canada' },
  { value: 'gb', label: 'United Kingdom' },
  { value: 'eu', label: 'Europe' },
  { value: 'jp', label: 'Japan' },
  { value: 'au', label: 'Australia' },
];

export const CONNECTED_APP_CATALOG: Array<{
  key: string;
  label: string;
  description: string;
  href: string;
}> = [
  { key: 'drive', label: 'Luna Lab Drive', description: 'Docs, files, and shared folders', href: '#drive' },
  { key: 'mail', label: 'Luna Lab Mail', description: 'Messages, threads, and attachments', href: '#mail' },
  { key: 'music', label: 'Luna Lab Music', description: 'Tracks, playlists, and pinned albums', href: '#music' },
  { key: 'home', label: 'Luna Lab Home', description: 'Household devices and routines', href: '#home' },
  { key: 'portal', label: 'Luna Lab Portal', description: 'Workspace notices and directories', href: '#portal' },
];
