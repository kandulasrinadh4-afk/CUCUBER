import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import {
  FirestoreUserProfile,
  FirestoreUserPreferences,
  MasterclassProgress,
  MatchAlertPreference,
} from '../types';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  code: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export class FirestoreProfileError extends Error {
  public readonly code: string;
  public readonly operationType: OperationType;
  public readonly path: string | null;
  public readonly detailsJson: string;

  constructor(message: string, code: string, operationType: OperationType, path: string | null, detailsJson: string) {
    super(message);
    this.name = 'FirestoreProfileError';
    this.code = code;
    this.operationType = operationType;
    this.path = path;
    this.detailsJson = detailsJson;
  }
}

export function extractFirestoreErrorCode(error: unknown): string {
  if (error && typeof error === 'object' && 'code' in error && typeof (error as { code: unknown }).code === 'string') {
    return (error as { code: string }).code;
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    return 'permission-denied';
  }
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'unavailable';
  }
  if (lower.includes('deadline-exceeded') || lower.includes('timed out')) {
    return 'deadline-exceeded';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota exceeded')) {
    return 'resource-exhausted';
  }
  return 'unknown';
}

export function getReadableFirestoreErrorMessage(code: string, operationType: OperationType): string {
  const action =
    operationType === OperationType.GET
      ? 'load your user profile'
      : operationType === OperationType.CREATE
      ? 'create your user profile'
      : operationType === OperationType.UPDATE
      ? 'update your user profile'
      : 'access your user profile';

  switch (code) {
    case 'permission-denied':
      return `Unable to ${action} because Firestore denied access (permission-denied). Please ensure Firestore security rules are deployed for this database.`;
    case 'unavailable':
      return `Temporarily unable to ${action} because the database is unreachable (unavailable). Please check your internet connection and try again.`;
    case 'deadline-exceeded':
      return `Timed out while trying to ${action} (deadline-exceeded). Please try again.`;
    case 'resource-exhausted':
      return `Unable to ${action} right now because database quota is temporarily exceeded (resource-exhausted). Please try again later.`;
    case 'unauthenticated':
      return `Your session expired while trying to ${action}. Please sign in again.`;
    case 'failed-precondition':
      return `Unable to ${action} due to a Firestore configuration or state issue (failed-precondition).`;
    default:
      return `Unable to ${action}. Please check your connection and try again.`;
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): FirestoreProfileError {
  const code = extractFirestoreErrorCode(error);
  const rawMessage = error instanceof Error ? error.message : String(error);
  const errInfo: FirestoreErrorInfo = {
    error: rawMessage,
    code,
    operationType,
    path,
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
  };
  const detailsJson = JSON.stringify(errInfo);
  console.error('Firestore Error:', detailsJson);
  return new FirestoreProfileError(
    getReadableFirestoreErrorMessage(code, operationType),
    code,
    operationType,
    path,
    detailsJson
  );
}

// Tracks in-flight profile initialization per UID so concurrent calls from
// onAuthStateChanged and signIn/signUp share one safe check-and-create request.
const inFlightProfileEnsures = new Map<string, Promise<FirestoreUserProfile>>();

// Serializes per-match alert writes per UID to avoid lost updates on rapid toggles.
const matchAlertWriteQueues = new Map<string, Promise<unknown>>();

// Serializes global preference writes per UID to avoid lost updates on rapid toggles.
const globalPrefsWriteQueues = new Map<string, Promise<unknown>>();

export const DEFAULT_MASTERCLASS_PROGRESS: MasterclassProgress = {
  completedLessons: [],
  currentLesson: null,
  battingProgress: 0,
  bowlingProgress: 0,
  lastActiveLessonId: null,
};

export const DEFAULT_USER_PREFERENCES: FirestoreUserPreferences = {
  theme: 'light',
  language: 'en',
  defaultAlertPreset: 'balanced',
  busyModeEnabled: false,
  notificationPreferences: {
    wickets: true,
    milestones: true,
    rainDelays: true,
    inningsBreak: true,
    matchResult: true,
    hourlyDigest: true,
    sound: true,
    boundaries: false,
  },
  newsPreferences: {
    categories: ['Latest', 'For You'],
  },
  followedTeams: [],
  followedPlayers: [],
  followedTournaments: [],
  savedNews: [],
  matchAlerts: {},
};

export interface AuthUserInfo {
  uid: string;
  displayName?: string | null;
  email?: string | null;
  photoURL?: string | null;
  providerId?: string;
}

function buildInitialProfile(
  userInfo: AuthUserInfo,
  customPreferences?: Partial<FirestoreUserPreferences>
): FirestoreUserProfile {
  const { uid, displayName = null, email = null, photoURL = null, providerId = 'password' } = userInfo;
  return {
    uid,
    displayName: displayName || null,
    email: email || null,
    photoURL: photoURL || null,
    authProvider: providerId || 'password',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    onboardingCompleted: false,
    preferences: {
      ...DEFAULT_USER_PREFERENCES,
      ...customPreferences,
    },
    masterclassProgress: DEFAULT_MASTERCLASS_PROGRESS,
  };
}

/**
 * Fetch a user's profile document from Firestore by UID.
 */
export async function getUserProfile(uid: string): Promise<FirestoreUserProfile | null> {
  if (!uid) return null;
  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const snapshot = await getDoc(userRef);
    if (snapshot.exists()) {
      return snapshot.data() as FirestoreUserProfile;
    }
    return null;
  } catch (error) {
    throw handleFirestoreError(error, OperationType.GET, path);
  }
}

/**
 * Subscribes in real time to the user profile document in Firestore (`users/{uid}`).
 * Any changes made from any client, device, or browser tab are reflected immediately.
 * Returns an unsubscribe function.
 */
export function subscribeToUserProfile(
  uid: string,
  onUpdate: (profile: FirestoreUserProfile | null) => void,
  onError?: (err: FirestoreProfileError) => void
): () => void {
  if (!uid) {
    onUpdate(null);
    return () => {};
  }

  const path = `users/${uid}`;
  try {
    const userRef = doc(db, 'users', uid);
    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        if (snapshot.exists()) {
          onUpdate(snapshot.data() as FirestoreUserProfile);
        } else {
          onUpdate(null);
        }
      },
      (error) => {
        const structuredError = handleFirestoreError(error, OperationType.GET, path);
        if (onError) onError(structuredError);
      }
    );

    return unsubscribe;
  } catch (error) {
    const structuredError = handleFirestoreError(error, OperationType.GET, path);
    if (onError) onError(structuredError);
    return () => {};
  }
}

/**
 * Create a new user profile document in Firestore (`users/{uid}`) if it does not already exist.
 * Uses a transaction so concurrent tabs/requests never overwrite an existing profile.
 * Never stores passwords or secret authentication tokens in Firestore.
 */
export async function createUserProfile(
  userInfo: AuthUserInfo,
  customPreferences?: Partial<FirestoreUserPreferences>
): Promise<FirestoreUserProfile> {
  const path = `users/${userInfo.uid}`;
  const initialProfile = buildInitialProfile(userInfo, customPreferences);

  try {
    const userRef = doc(db, 'users', userInfo.uid);
    return await runTransaction(db, async (tx) => {
      const existingSnap = await tx.get(userRef);
      if (existingSnap.exists()) {
        return existingSnap.data() as FirestoreUserProfile;
      }
      tx.set(userRef, initialProfile);
      return initialProfile;
    });
  } catch (error) {
    throw handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Ensures a user profile document exists for an authenticated user.
 * Reads existing profile first and creates atomically only if missing so user data is never overwritten.
 * Deduplicates concurrent calls for the same UID.
 */
export async function ensureUserProfileExists(
  userInfo: AuthUserInfo
): Promise<FirestoreUserProfile> {
  if (!userInfo?.uid) {
    throw new FirestoreProfileError(
      'Authentication state unavailable. Please sign in again.',
      'unauthenticated',
      OperationType.GET,
      null,
      JSON.stringify({ error: 'Missing UID', code: 'unauthenticated' })
    );
  }

  const existingPromise = inFlightProfileEnsures.get(userInfo.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const promise = (async () => {
    const existingProfile = await getUserProfile(userInfo.uid);
    if (existingProfile) {
      return existingProfile;
    }
    return await createUserProfile(userInfo);
  })().finally(() => {
    inFlightProfileEnsures.delete(userInfo.uid);
  });

  inFlightProfileEnsures.set(userInfo.uid, promise);
  return promise;
}

/**
 * Update top-level fields on the user profile document in Firestore.
 */
export async function updateUserProfile(
  uid: string,
  data: Partial<Omit<FirestoreUserProfile, 'uid' | 'createdAt'>>
): Promise<void> {
  if (!uid) throw new Error('User ID required.');

  try {
    const userRef = doc(db, 'users', uid);
    await updateDoc(userRef, {
      ...data,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    console.error('Error updating user profile:', error);
    throw new Error('Failed to update user profile.');
  }
}

export type FirestoreUserPreferencesPatch = Omit<
  Partial<FirestoreUserPreferences>,
  'notificationPreferences'
> & {
  notificationPreferences?: Partial<FirestoreUserPreferences['notificationPreferences']>;
};

/**
 * Update global user preferences inside the user document in Firestore atomically.
 * - Deep-merges `notificationPreferences` so single-toggle patches never clobber sibling keys.
 * - Serializes rapid writes per UID to eliminate lost updates.
 * - Preserves existing preferences and per-match alert entries (`matchAlerts`) unless explicitly provided.
 */
export async function updateUserPreferences(
  uid: string,
  preferencesUpdate: FirestoreUserPreferencesPatch
): Promise<void> {
  if (!uid) throw new Error('User ID required.');
  const path = `users/${uid}`;
  const prevQueued = globalPrefsWriteQueues.get(uid) || Promise.resolve();

  const runWrite = prevQueued
    .catch(() => undefined)
    .then(async () => {
      try {
        const userRef = doc(db, 'users', uid);
        await runTransaction(db, async (tx) => {
          const snap = await tx.get(userRef);
          if (!snap.exists()) {
            throw new Error('User profile document missing.');
          }
          const existingData = snap.data() as FirestoreUserProfile;
          const existingPrefs = existingData.preferences || DEFAULT_USER_PREFERENCES;
          const existingNotifPrefs =
            existingPrefs.notificationPreferences || DEFAULT_USER_PREFERENCES.notificationPreferences;

          const mergedNotifPrefs: FirestoreUserPreferences['notificationPreferences'] = {
            ...existingNotifPrefs,
          };
          if (preferencesUpdate.notificationPreferences) {
            for (const [k, v] of Object.entries(preferencesUpdate.notificationPreferences)) {
              if (v !== undefined) {
                (mergedNotifPrefs as Record<string, unknown>)[k] = v;
              }
            }
          }

          const updatedPreferences: FirestoreUserPreferences = {
            ...existingPrefs,
          };
          for (const [k, v] of Object.entries(preferencesUpdate)) {
            if (k === 'notificationPreferences' || k === 'matchAlerts' || v === undefined) continue;
            (updatedPreferences as unknown as Record<string, unknown>)[k] = v;
          }
          updatedPreferences.notificationPreferences = mergedNotifPrefs;
          // Never let a global preferences write accidentally overwrite match-specific alerts
          updatedPreferences.matchAlerts =
            preferencesUpdate.matchAlerts !== undefined
              ? preferencesUpdate.matchAlerts
              : existingPrefs.matchAlerts || {};

          tx.update(userRef, {
            preferences: updatedPreferences,
            updatedAt: serverTimestamp(),
          });
        });
      } catch (error) {
        throw handleFirestoreError(error, OperationType.UPDATE, path);
      }
    });

  globalPrefsWriteQueues.set(uid, runWrite);
  try {
    await runWrite;
  } finally {
    if (globalPrefsWriteQueues.get(uid) === runWrite) {
      globalPrefsWriteQueues.delete(uid);
    }
  }
}

/**
 * Atomically updates alert preferences for a single match under `users/{uid}.preferences.matchAlerts`.
 * - Independent of global preferences and all other matches.
 * - Never overwrites saved preferences for other matches or unpatched keys of this match.
 * - Serializes rapid toggles per user to eliminate lost writes.
 */
export async function updateMatchAlertPreference(
  uid: string,
  matchId: string,
  patch: Partial<MatchAlertPreference>
): Promise<MatchAlertPreference> {
  if (!uid) {
    throw new FirestoreProfileError(
      'User must be signed in to save match alerts.',
      'unauthenticated',
      OperationType.UPDATE,
      null,
      JSON.stringify({ error: 'Missing UID', code: 'unauthenticated' })
    );
  }
  const cleanMatchId = String(matchId || '').trim();
  if (!cleanMatchId) {
    throw new Error('Match ID is required.');
  }

  const path = `users/${uid}`;
  const prevQueued = matchAlertWriteQueues.get(uid) || Promise.resolve();

  const runWrite = prevQueued
    .catch(() => undefined)
    .then(async () => {
      try {
        const userRef = doc(db, 'users', uid);
        return await runTransaction(db, async (tx) => {
          const snap = await tx.get(userRef);
          if (!snap.exists()) {
            throw new Error('User profile document missing.');
          }
          const existingProfile = snap.data() as FirestoreUserProfile;
          const existingPrefs = existingProfile.preferences || DEFAULT_USER_PREFERENCES;
          const existingMap = existingPrefs.matchAlerts || {};
          const prevEntry = existingMap[cleanMatchId];

          const mergedEntry: MatchAlertPreference = {
            matchId: cleanMatchId,
            matchStart: typeof patch.matchStart === 'boolean' ? patch.matchStart : Boolean(prevEntry?.matchStart),
            wicket: typeof patch.wicket === 'boolean' ? patch.wicket : Boolean(prevEntry?.wicket),
            fours: typeof patch.fours === 'boolean' ? patch.fours : Boolean(prevEntry?.fours),
            sixes: typeof patch.sixes === 'boolean' ? patch.sixes : Boolean(prevEntry?.sixes),
            milestones: typeof patch.milestones === 'boolean' ? patch.milestones : Boolean(prevEntry?.milestones),
            rainDelay: typeof patch.rainDelay === 'boolean' ? patch.rainDelay : Boolean(prevEntry?.rainDelay),
            playResumed: typeof patch.playResumed === 'boolean' ? patch.playResumed : Boolean(prevEntry?.playResumed),
            matchResult: typeof patch.matchResult === 'boolean' ? patch.matchResult : Boolean(prevEntry?.matchResult),
            archivedAsCompleted:
              typeof patch.archivedAsCompleted === 'boolean'
                ? patch.archivedAsCompleted
                : Boolean(prevEntry?.archivedAsCompleted),
            updatedAt: new Date().toISOString(),
          };

          const resolvedLabel = patch.matchLabel ?? prevEntry?.matchLabel;
          if (typeof resolvedLabel === 'string' && resolvedLabel.trim()) {
            mergedEntry.matchLabel = resolvedLabel;
          }
          const resolvedTournament = patch.tournament ?? prevEntry?.tournament;
          if (typeof resolvedTournament === 'string' && resolvedTournament.trim()) {
            mergedEntry.tournament = resolvedTournament;
          }

          const updatedMap: Record<string, MatchAlertPreference> = {
            ...existingMap,
            [cleanMatchId]: mergedEntry,
          };

          tx.update(userRef, {
            preferences: {
              ...existingPrefs,
              matchAlerts: updatedMap,
            },
            updatedAt: serverTimestamp(),
          });

          return mergedEntry;
        });
      } catch (error) {
        throw handleFirestoreError(error, OperationType.UPDATE, path);
      }
    });

  matchAlertWriteQueues.set(uid, runWrite);
  try {
    return await runWrite;
  } finally {
    if (matchAlertWriteQueues.get(uid) === runWrite) {
      matchAlertWriteQueues.delete(uid);
    }
  }
}

/**
 * Marks completed/terminal matches as archived inside `users/{uid}.preferences.matchAlerts`
 * without deleting historical match records or overwriting active matches.
 * No-ops if all given completed matches are already archived (saves Firestore writes).
 */
export async function deactivateCompletedMatchAlerts(
  uid: string,
  completedMatchIds: string[]
): Promise<boolean> {
  if (!uid || completedMatchIds.length === 0) return false;
  const path = `users/${uid}`;
  const idSet = new Set(completedMatchIds.map((id) => String(id).trim()).filter(Boolean));
  if (idSet.size === 0) return false;

  const prevQueued = matchAlertWriteQueues.get(uid) || Promise.resolve();
  const runWrite = prevQueued
    .catch(() => undefined)
    .then(async () => {
      try {
        const userRef = doc(db, 'users', uid);
        return await runTransaction(db, async (tx) => {
          const snap = await tx.get(userRef);
          if (!snap.exists()) return false;
          const existingProfile = snap.data() as FirestoreUserProfile;
          const existingPrefs = existingProfile.preferences || DEFAULT_USER_PREFERENCES;
          const existingMap = existingPrefs.matchAlerts || {};

          let changed = false;
          const nextMap: Record<string, MatchAlertPreference> = { ...existingMap };
          const nowIso = new Date().toISOString();

          for (const id of idSet) {
            const entry = nextMap[id];
            if (!entry || entry.archivedAsCompleted) continue;
            nextMap[id] = {
              ...entry,
              archivedAsCompleted: true,
              updatedAt: nowIso,
            };
            changed = true;
          }

          if (!changed) return false;

          tx.update(userRef, {
            preferences: {
              ...existingPrefs,
              matchAlerts: nextMap,
            },
            updatedAt: serverTimestamp(),
          });
          return true;
        });
      } catch (error) {
        console.warn('Could not archive completed match alerts:', extractFirestoreErrorCode(error), path);
        return false;
      }
    });

  matchAlertWriteQueues.set(uid, runWrite);
  try {
    return await runWrite;
  } finally {
    if (matchAlertWriteQueues.get(uid) === runWrite) {
      matchAlertWriteQueues.delete(uid);
    }
  }
}

/**
 * Get user preferences specifically from Firestore.
 */
export async function getUserPreferences(uid: string): Promise<FirestoreUserPreferences | null> {
  const profile = await getUserProfile(uid);
  return profile?.preferences || null;
}

/**
 * Updates Masterclass progress (completed lessons, active lesson, discipline percentages)
 * under the authenticated user's document in Firestore (`users/{uid}`).
 * Preserves previously completed lessons and never resets progress on refresh.
 */
export async function updateUserMasterclassProgress(
  uid: string,
  progressUpdate: Partial<MasterclassProgress>
): Promise<void> {
  if (!uid) return;

  try {
    const userRef = doc(db, 'users', uid);
    const currentProfile = await getUserProfile(uid);

    const existingProgress = currentProfile?.masterclassProgress || DEFAULT_MASTERCLASS_PROGRESS;

    const mergedProgress: MasterclassProgress = {
      completedLessons: progressUpdate.completedLessons !== undefined 
        ? progressUpdate.completedLessons 
        : existingProgress.completedLessons || [],
      currentLesson: progressUpdate.currentLesson !== undefined 
        ? progressUpdate.currentLesson 
        : existingProgress.currentLesson || null,
      battingProgress: progressUpdate.battingProgress !== undefined 
        ? progressUpdate.battingProgress 
        : existingProgress.battingProgress || 0,
      bowlingProgress: progressUpdate.bowlingProgress !== undefined 
        ? progressUpdate.bowlingProgress 
        : existingProgress.bowlingProgress || 0,
      lastActiveLessonId: progressUpdate.lastActiveLessonId !== undefined 
        ? progressUpdate.lastActiveLessonId 
        : existingProgress.lastActiveLessonId || null,
    };

    await setDoc(
      userRef,
      {
        masterclassProgress: mergedProgress,
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    console.error('Error updating Masterclass progress in Firestore:', error);
  }
}

