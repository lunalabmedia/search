export type SubscriptionPlan = 'free' | 'plus' | 'studio' | 'family';
export type ApprovalStatus = 'pending' | 'approved' | 'rejected';
export type ThemePreference = 'light' | 'dark' | 'system';
export type ThemeOverride = 'sync' | 'light' | 'dark' | 'system';
export type SafeSearchLevel = 'strict' | 'moderate' | 'off';
export type SearchMode = 'web' | 'ai';
export type SearchRegion = 'global' | 'us' | 'ca' | 'gb' | 'eu' | 'jp' | 'au';
export type GPassTier = 'tier1' | 'tier2' | 'tier3' | 'tier4' | 'none';
export type MigrationStatus = 'needs-update' | 'migrated' | 'active';

export interface UserProfile {
  ownerId: string;
  accountEmail: string;
  displayName?: string;
  handle?: string;
  avatarUrl?: string;
  theme: ThemePreference;
  subscriptionPlan: SubscriptionPlan;
  approvalStatus: ApprovalStatus;
  plusGrantedByAdmin?: boolean;
  canSwitchToPlus?: boolean;
  accessCardUsed?: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserPrivateInfo {
  ownerId: string;
  searchHistorySync?: boolean;
  crossServiceRecs?: boolean;
  updatedAt?: unknown;
}

export interface ServiceConnection {
  ownerId: string;
  serviceKey: string;
  enabled: boolean;
  syncData: boolean;
  notifications?: boolean;
  lastUsedLabel?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SearchSettings {
  ownerId: string;
  safeSearch: SafeSearchLevel;
  defaultMode: SearchMode;
  region: SearchRegion;
  themeOverride: ThemeOverride;
  betaCompactLayout?: boolean;
  betaInstantPreviews?: boolean;
  betaDeepArchive?: boolean;
  activeFamilyMember?: string;
  familyMembers?: string[];
  updatedAt?: unknown;
}

export interface SearchHistoryEntry {
  id: string;
  ownerId: string;
  query: string;
  mode: SearchMode;
  memberLabel?: string;
  region?: string;
  createdAt?: unknown;
}

export interface SavedAnswer {
  id: string;
  ownerId: string;
  title: string;
  query: string;
  mode: SearchMode;
  summary: string;
  collection: string;
  sourceUrl?: string;
  sourceDomain?: string;
  createdAt?: unknown;
}

export interface LegacyAccount {
  id: string;
  linkedUid: string;
  legacyPlan?: string;
  gpassTier?: GPassTier;
  migrationStatus?: MigrationStatus;
  services?: string[];
}

export interface WebSearchResult {
  title: string;
  url: string;
  domain: string;
  snippet: string;
  category?: string;
  publishedLabel?: string;
}

export interface AiSource {
  url: string;
  title: string;
  domain: string;
}

export interface AiTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  sources?: AiSource[];
  followUps?: string[];
  query?: string;
  createdAt: string;
}

export interface SearchFilters {
  contentType: 'all' | 'docs' | 'code' | 'research' | 'news';
  timeRange: 'any' | 'day' | 'week' | 'month' | 'year';
  siteFilter: string;
  deepArchive: boolean;
}

export interface PlanDefinition {
  id: SubscriptionPlan;
  name: string;
  tierLabel: string;
  audience: string;
  summary: string;
  aiModeIncluded: boolean;
  dailyAiLimit: string;
  crossServiceSearch: boolean;
  savedCollections: boolean;
  studioFilters: boolean;
  historyExport: boolean;
  experimentalAccess: boolean;
  maxMembers: number;
  perks: string[];
}

export type AppView = 'search' | 'saved' | 'history' | 'plans' | 'settings';
