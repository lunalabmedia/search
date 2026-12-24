import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import { isVerifiedAdmin } from './plans';
import type {
  LegacyAccount,
  SavedAnswer,
  SearchHistoryEntry,
  SearchMode,
  SearchSettings,
  ServiceConnection,
  ThemePreference,
  UserPrivateInfo,
  UserProfile,
} from '../types/luna';

export const DEFAULT_SEARCH_SETTINGS = (uid: string): SearchSettings => ({
  ownerId: uid,
  safeSearch: 'moderate',
  defaultMode: 'web',
  region: 'global',
  themeOverride: 'sync',
  betaCompactLayout: false,
  betaInstantPreviews: false,
  betaDeepArchive: false,
  activeFamilyMember: 'Primary',
  familyMembers: ['Primary'],
});

/**
 * Ensures the parent users/{uid} document exists before writing any subcollection documents.
 */
export async function ensureUserProfile(user: User): Promise<UserProfile> {
  const path = `users/${user.uid}`;
  try {
    const userRef = doc(db, 'users', user.uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }

    const admin = isVerifiedAdmin(user.email, user.emailVerified);
    const newProfile: UserProfile = {
      ownerId: user.uid,
      accountEmail: (user.email || '').slice(0, 320),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Luna Member').slice(0, 120),
      handle: (user.email?.split('@')[0] || 'member').replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 64),
      avatarUrl: (user.photoURL || '').slice(0, 1000),
      theme: 'system',
      subscriptionPlan: 'free',
      approvalStatus: admin ? 'approved' : 'pending',
      plusGrantedByAdmin: admin,
      canSwitchToPlus: admin,
      accessCardUsed: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    return newProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadPrivateInfo(uid: string): Promise<UserPrivateInfo | null> {
  const path = `users/${uid}/private/info`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'private', 'info'));
    if (snap.exists()) {
      return snap.data() as UserPrivateInfo;
    }
    return null;
  } catch (error) {
    console.warn('Could not read private/info:', error);
    return null;
  }
}

export async function loadServiceConnection(
  uid: string,
  serviceKey: string
): Promise<ServiceConnection | null> {
  const path = `users/${uid}/services/${serviceKey}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'services', serviceKey));
    if (snap.exists()) {
      return snap.data() as ServiceConnection;
    }
    return null;
  } catch (error) {
    console.warn(`Could not read ${path}:`, error);
    return null;
  }
}

export async function loadConnectedServicesMap(
  uid: string
): Promise<Record<string, ServiceConnection>> {
  const keys = ['search', 'drive', 'mail', 'music', 'home', 'portal'];
  const entries = await Promise.all(
    keys.map(async (key) => {
      const conn = await loadServiceConnection(uid, key);
      return [key, conn] as const;
    })
  );
  const map: Record<string, ServiceConnection> = {};
  for (const [key, conn] of entries) {
    if (conn) {
      map[key] = conn;
    }
  }
  return map;
}

export async function touchSearchServiceDoc(uid: string): Promise<ServiceConnection> {
  const path = `users/${uid}/services/search`;
  try {
    const ref = doc(db, 'users', uid, 'services', 'search');
    const snap = await getDoc(ref);
    const label = `Used on ${new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`;
    if (snap.exists()) {
      const existing = snap.data() as ServiceConnection;
      await updateDoc(ref, {
        lastUsedLabel: label,
        updatedAt: serverTimestamp(),
      });
      return { ...existing, lastUsedLabel: label };
    }
    const initial: ServiceConnection = {
      ownerId: uid,
      serviceKey: 'search',
      enabled: true,
      syncData: true,
      notifications: false,
      lastUsedLabel: label,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, initial);
    return initial;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function loadSearchSettings(uid: string): Promise<SearchSettings> {
  const path = `users/${uid}/settings/search`;
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'settings', 'search'));
    if (snap.exists()) {
      return {
        ...DEFAULT_SEARCH_SETTINGS(uid),
        ...(snap.data() as Partial<SearchSettings>),
        ownerId: uid,
      };
    }
    return DEFAULT_SEARCH_SETTINGS(uid);
  } catch (error) {
    console.warn(`Could not read ${path}:`, error);
    return DEFAULT_SEARCH_SETTINGS(uid);
  }
}

export async function saveSearchSettings(
  uid: string,
  next: Partial<SearchSettings>
): Promise<SearchSettings> {
  const path = `users/${uid}/settings/search`;
  try {
    const current = await loadSearchSettings(uid);
    const merged: SearchSettings = {
      ownerId: uid,
      safeSearch: next.safeSearch ?? current.safeSearch,
      defaultMode: next.defaultMode ?? current.defaultMode,
      region: next.region ?? current.region,
      themeOverride: next.themeOverride ?? current.themeOverride,
      betaCompactLayout: next.betaCompactLayout ?? current.betaCompactLayout ?? false,
      betaInstantPreviews: next.betaInstantPreviews ?? current.betaInstantPreviews ?? false,
      betaDeepArchive: next.betaDeepArchive ?? current.betaDeepArchive ?? false,
      activeFamilyMember: (next.activeFamilyMember ?? current.activeFamilyMember ?? 'Primary').slice(0, 64),
      familyMembers: (next.familyMembers ?? current.familyMembers ?? ['Primary'])
        .map((m) => String(m).trim().slice(0, 64))
        .filter(Boolean)
        .slice(0, 5),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'users', uid, 'settings', 'search'), merged);
    return merged;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserThemePreference(
  uid: string,
  theme: ThemePreference
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      theme,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function loadLegacyAccounts(uid: string): Promise<LegacyAccount[]> {
  const path = 'legacyAccounts';
  try {
    const q = query(collection(db, path), where('linkedUid', '==', uid), limit(10));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<LegacyAccount, 'id'>),
    }));
  } catch (error) {
    console.warn('Could not read legacyAccounts:', error);
    return [];
  }
}

export async function loadSearchHistory(uid: string): Promise<SearchHistoryEntry[]> {
  const path = `users/${uid}/searchHistory`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SearchHistoryEntry, 'id'>),
    }));
  } catch (error) {
    // Fallback query without orderBy if composite index isn't created yet
    try {
      const qFallback = query(collection(db, path), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SearchHistoryEntry, 'id'>),
        }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function recordSearchHistory(params: {
  uid: string;
  queryText: string;
  mode: SearchMode;
  memberLabel?: string;
  region?: string;
  searchHistorySync: boolean;
  serviceSyncData: boolean;
}): Promise<boolean> {
  // Strictly honor both MyLuLab privacy toggle and Connected Services syncData toggle
  if (!params.searchHistorySync || !params.serviceSyncData) {
    return false;
  }
  const cleanQuery = params.queryText.trim().slice(0, 500);
  if (!cleanQuery) return false;

  const path = `users/${params.uid}/searchHistory`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: params.uid,
      query: cleanQuery,
      mode: params.mode,
      createdAt: serverTimestamp(),
    };
    if (params.memberLabel) {
      payload.memberLabel = params.memberLabel.slice(0, 64);
    }
    if (params.region) {
      payload.region = params.region.slice(0, 16);
    }
    await addDoc(collection(db, path), payload);
    return true;
  } catch (error) {
    // Do not break user search if privacy toggle changed on server
    console.warn('Search history not synced:', error);
    return false;
  }
}

export async function deleteSearchHistoryEntry(uid: string, entryId: string): Promise<void> {
  const path = `users/${uid}/searchHistory/${entryId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'searchHistory', entryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function clearSearchHistory(uid: string, entryIds: string[]): Promise<void> {
  const path = `users/${uid}/searchHistory`;
  try {
    const batch = writeBatch(db);
    for (const id of entryIds.slice(0, 100)) {
      batch.delete(doc(db, 'users', uid, 'searchHistory', id));
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function loadSavedAnswers(uid: string): Promise<SavedAnswer[]> {
  const path = `users/${uid}/savedAnswers`;
  try {
    const q = query(
      collection(db, path),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({
      id: d.id,
      ...(d.data() as Omit<SavedAnswer, 'id'>),
    }));
  } catch {
    try {
      const qFallback = query(collection(db, path), where('ownerId', '==', uid), limit(50));
      const snap = await getDocs(qFallback);
      return snap.docs
        .map((d) => ({
          id: d.id,
          ...(d.data() as Omit<SavedAnswer, 'id'>),
        }))
        .sort((a, b) => toMillis(b.createdAt) - toMillis(a.createdAt));
    } catch (innerErr) {
      handleFirestoreError(innerErr, OperationType.LIST, path);
    }
  }
}

export async function saveAnswerPin(params: {
  uid: string;
  title: string;
  query: string;
  mode: SearchMode;
  summary: string;
  collection: string;
  sourceUrl?: string;
  sourceDomain?: string;
}): Promise<SavedAnswer> {
  const path = `users/${params.uid}/savedAnswers`;
  try {
    const payload: Record<string, unknown> = {
      ownerId: params.uid,
      title: params.title.trim().slice(0, 200) || 'Saved Answer',
      query: params.query.trim().slice(0, 500),
      mode: params.mode,
      summary: params.summary.trim().slice(0, 8000),
      collection: params.collection.trim().slice(0, 60) || 'General',
      createdAt: serverTimestamp(),
    };
    if (params.sourceUrl) {
      payload.sourceUrl = params.sourceUrl.trim().slice(0, 1000);
    }
    if (params.sourceDomain) {
      payload.sourceDomain = params.sourceDomain.trim().slice(0, 120);
    }
    const ref = await addDoc(collection(db, path), payload);
    return {
      id: ref.id,
      ownerId: params.uid,
      title: payload.title as string,
      query: payload.query as string,
      mode: params.mode,
      summary: payload.summary as string,
      collection: payload.collection as string,
      sourceUrl: payload.sourceUrl as string | undefined,
      sourceDomain: payload.sourceDomain as string | undefined,
      createdAt: new Date(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSavedAnswer(uid: string, answerId: string): Promise<void> {
  const path = `users/${uid}/savedAnswers/${answerId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedAnswers', answerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export function switchAccountToPlus(uid: string): Promise<void> {
  const path = `users/${uid}`;
  return updateDoc(doc(db, 'users', uid), {
    subscriptionPlan: 'plus',
    updatedAt: serverTimestamp(),
  }).catch((error) => {
    handleFirestoreError(error, OperationType.UPDATE, path);
  });
}

export function toMillis(value: unknown): number {
  if (!value) return 0;
  if (typeof value === 'object' && value !== null && 'toMillis' in value && typeof (value as { toMillis: () => number }).toMillis === 'function') {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'string' || typeof value === 'number') {
    const t = new Date(value).getTime();
    return Number.isNaN(t) ? 0 : t;
  }
  return 0;
}

export function formatRelativeDate(value: unknown): string {
  const ms = toMillis(value);
  if (!ms) return 'Just now';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
