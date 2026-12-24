import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth, googleProvider, testConnection } from '../lib/firebase';
import {
  DEFAULT_SEARCH_SETTINGS,
  ensureUserProfile,
  loadConnectedServicesMap,
  loadLegacyAccounts,
  loadPrivateInfo,
  loadSearchSettings,
  saveSearchSettings,
  switchAccountToPlus,
  touchSearchServiceDoc,
  updateUserThemePreference,
} from '../lib/searchData';
import {
  getBestGPassDiscount,
  getEffectivePlan,
  hasLegacyService,
  isVerifiedAdmin,
  PLAN_DEFINITIONS,
} from '../lib/plans';
import type {
  LegacyAccount,
  PlanDefinition,
  SearchSettings,
  ServiceConnection,
  SubscriptionPlan,
  ThemePreference,
  UserPrivateInfo,
  UserProfile,
} from '../types/luna';

interface MyLuLabContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  privateInfo: UserPrivateInfo | null;
  searchService: ServiceConnection | null;
  connectedServices: Record<string, ServiceConnection>;
  settings: SearchSettings;
  legacyAccounts: LegacyAccount[];
  effectivePlan: SubscriptionPlan;
  planInfo: PlanDefinition;
  isAdmin: boolean;
  searchHistorySyncAllowed: boolean;
  crossServiceAllowed: boolean;
  hasLegacyNeedsUpdate: boolean;
  hasLegacyGPremium: boolean;
  hasLegacyGLabs: boolean;
  gpassDiscount: { tier: string; label: string } | null;
  resolvedTheme: 'light' | 'dark';
  accountLoading: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInGoogle: () => Promise<void>;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAccount: () => Promise<void>;
  updateSettings: (next: Partial<SearchSettings>) => Promise<void>;
  setAccountTheme: (theme: ThemePreference) => Promise<void>;
  activateEligiblePlus: () => Promise<void>;
}

const MyLuLabContext = createContext<MyLuLabContextValue | null>(null);

function resolveSystemTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export function MyLuLabProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [privateInfo, setPrivateInfo] = useState<UserPrivateInfo | null>(null);
  const [connectedServices, setConnectedServices] = useState<Record<string, ServiceConnection>>({});
  const [settings, setSettings] = useState<SearchSettings>(DEFAULT_SEARCH_SETTINGS('guest'));
  const [legacyAccounts, setLegacyAccounts] = useState<LegacyAccount[]>([]);
  const [accountLoading, setAccountLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [systemDark, setSystemDark] = useState<boolean>(() => resolveSystemTheme() === 'dark');

  useEffect(() => {
    void testConnection();
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const hydrateAccount = useCallback(async (firebaseUser: User) => {
    setAccountLoading(true);
    try {
      // Ensure users/{uid} exists before reading or writing any subcollection documents
      const loadedProfile = await ensureUserProfile(firebaseUser);
      setProfile(loadedProfile);

      const [privInfo, svcMap, searchSettings, legacy] = await Promise.all([
        loadPrivateInfo(firebaseUser.uid),
        loadConnectedServicesMap(firebaseUser.uid),
        loadSearchSettings(firebaseUser.uid),
        loadLegacyAccounts(firebaseUser.uid),
      ]);

      setPrivateInfo(privInfo);
      setConnectedServices(svcMap);
      setSettings(searchSettings);
      setLegacyAccounts(legacy);

      // Only touch services/search timestamp when the user is approved (or verified admin)
      const admin = isVerifiedAdmin(firebaseUser.email, firebaseUser.emailVerified);
      if (loadedProfile.approvalStatus === 'approved' || admin) {
        try {
          const updatedSearchSvc = await touchSearchServiceDoc(firebaseUser.uid);
          setConnectedServices((prev) => ({ ...prev, search: updatedSearchSvc }));
        } catch {
          // Do not block initial render if service doc update is denied
        }
      }
    } catch (error) {
      console.error('Failed to hydrate MyLuLab account:', error);
    } finally {
      setAccountLoading(false);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void hydrateAccount(firebaseUser);
      } else {
        setProfile(null);
        setPrivateInfo(null);
        setConnectedServices({});
        setLegacyAccounts([]);
        setSettings(DEFAULT_SEARCH_SETTINGS('guest'));
        setAccountLoading(false);
      }
    });
    return unsubscribe;
  }, [hydrateAccount]);

  const effectiveThemeChoice: ThemePreference = useMemo(() => {
    if (settings.themeOverride && settings.themeOverride !== 'sync') {
      return settings.themeOverride;
    }
    return profile?.theme || 'system';
  }, [settings.themeOverride, profile?.theme]);

  const resolvedTheme: 'light' | 'dark' = useMemo(() => {
    if (effectiveThemeChoice === 'dark') return 'dark';
    if (effectiveThemeChoice === 'light') return 'light';
    return systemDark ? 'dark' : 'light';
  }, [effectiveThemeChoice, systemDark]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    }
  }, [resolvedTheme]);

  const refreshAccount = useCallback(async () => {
    if (!user) return;
    await hydrateAccount(user);
  }, [user, hydrateAccount]);

  const mapAuthError = (err: unknown): string => {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/popup-closed-by-user') return 'Sign-in window was closed before completing.';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
      return 'Incorrect email or password. Please try again.';
    }
    if (code === 'auth/email-already-in-use') {
      return 'An account with this email already exists. Switch to Sign In instead.';
    }
    if (code === 'auth/weak-password') {
      return 'Password must be at least 6 characters long.';
    }
    if (code === 'auth/unauthorized-domain') {
      return 'This domain is not authorized for sign-in yet. Add it under Firebase Authentication → Authorized domains.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'Email/Password sign-in is not enabled yet in Firebase Authentication Console.';
    }
    return 'Unable to sign in right now. Please try again.';
  };

  const signInGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(mapAuthError(err));
    }
  }, []);

  const signInEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(mapAuthError(err));
    }
  }, []);

  const signUpEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await createUserWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setAuthError(mapAuthError(err));
    }
  }, []);

  const signOut = useCallback(async () => {
    await firebaseSignOut(auth);
  }, []);

  const updateSettings = useCallback(
    async (next: Partial<SearchSettings>) => {
      if (!user) return;
      const saved = await saveSearchSettings(user.uid, next);
      setSettings(saved);
    },
    [user]
  );

  const setAccountTheme = useCallback(
    async (theme: ThemePreference) => {
      if (!user || !profile) return;
      setProfile({ ...profile, theme });
      await updateUserThemePreference(user.uid, theme);
    },
    [user, profile]
  );

  const activateEligiblePlus = useCallback(async () => {
    if (!user || !profile) return;
    if (profile.canSwitchToPlus !== true && profile.plusGrantedByAdmin !== true) {
      return;
    }
    await switchAccountToPlus(user.uid);
    setProfile({ ...profile, subscriptionPlan: 'plus' });
  }, [user, profile]);

  const effectivePlan = getEffectivePlan(profile);
  const planInfo = PLAN_DEFINITIONS[effectivePlan];
  const isAdmin = isVerifiedAdmin(user?.email, Boolean(user?.emailVerified));
  const searchService = connectedServices.search ?? null;
  const searchHistorySyncAllowed =
    privateInfo?.searchHistorySync === true && searchService?.syncData === true;
  const crossServiceAllowed =
    planInfo.crossServiceSearch && privateInfo?.crossServiceRecs !== false;
  const hasLegacyNeedsUpdate = legacyAccounts.some((a) => a.migrationStatus === 'needs-update');
  const hasLegacyGPremium = hasLegacyService(legacyAccounts, 'gnet-gpremium');
  const hasLegacyGLabs = hasLegacyService(legacyAccounts, 'gnet-glabs');
  const gpassDiscount = getBestGPassDiscount(legacyAccounts);

  const value: MyLuLabContextValue = {
    authReady,
    user,
    profile,
    privateInfo,
    searchService,
    connectedServices,
    settings,
    legacyAccounts,
    effectivePlan,
    planInfo,
    isAdmin,
    searchHistorySyncAllowed,
    crossServiceAllowed,
    hasLegacyNeedsUpdate,
    hasLegacyGPremium,
    hasLegacyGLabs,
    gpassDiscount,
    resolvedTheme,
    accountLoading,
    authError,
    clearAuthError: () => setAuthError(null),
    signInGoogle,
    signInEmail,
    signUpEmail,
    signOut,
    refreshAccount,
    updateSettings,
    setAccountTheme,
    activateEligiblePlus,
  };

  return <MyLuLabContext.Provider value={value}>{children}</MyLuLabContext.Provider>;
}

export function useMyLuLab(): MyLuLabContextValue {
  const ctx = useContext(MyLuLabContext);
  if (!ctx) throw new Error('useMyLuLab must be used inside MyLuLabProvider');
  return ctx;
}
