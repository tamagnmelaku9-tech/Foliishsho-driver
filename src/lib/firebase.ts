import firebaseConfig from '../../firebase-applet-config.json';
import type { FirebaseApp } from 'firebase/app';
import type { Auth, GoogleAuthProvider, User } from 'firebase/auth';
import type { Firestore } from 'firebase/firestore';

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

export interface FirebaseClientBundle {
  app: FirebaseApp;
  db: Firestore;
  auth: Auth;
  googleProvider: GoogleAuthProvider;
  fbAuth: typeof import('firebase/auth');
  fs: typeof import('firebase/firestore');
}

export const ADMIN_EMAIL = 'tamagnmelaku9@gmail.com';
export const ADMIN_EMAILS = [
  'tamagnmelaku9@gmail.com',
  'anteneh.yimmam@gmail.com',
] as const;

export function isCoordinatorEmail(email?: string | null): boolean {
  if (!email) return false;
  const normalized = email.trim().toLowerCase();
  return (ADMIN_EMAILS as readonly string[]).includes(normalized);
}

export const FIREBASE_PROJECT_ID = firebaseConfig.projectId || '';

let cachedPromise: Promise<FirebaseClientBundle | null> | null = null;
let cachedBundle: FirebaseClientBundle | null = null;

export function getCachedFirebaseClient(): FirebaseClientBundle | null {
  return cachedBundle;
}

function isInAppWebView(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent.toLowerCase();
  return /telegram|whatsapp|fban|fbav|instagram|line|micromessenger|wv\)/.test(ua);
}

function isDbOrStorageAuthError(error: unknown): boolean {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code).toLowerCase()
      : '';
  const msg = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  return (
    code === 'auth/internal-error' ||
    code === 'auth/web-storage-unsupported' ||
    msg.includes('db_timeout') ||
    msg.includes('indexeddb') ||
    msg.includes('backing store') ||
    msg.includes('idbdatabase') ||
    msg.includes('timeout')
  );
}

/**
 * Lazily imports and initializes Firebase after the UI has already painted.
 * Uses localStorage-backed Auth persistence (skipping IndexedDB) to eliminate
 * DB_TIMEOUT (auth/internal-error) on Android WebViews, Chrome Custom Tabs,
 * Telegram/WhatsApp browsers, and low-memory devices at 1M+ driver scale.
 */
export function loadFirebaseClient(): Promise<FirebaseClientBundle | null> {
  if (cachedBundle) return Promise.resolve(cachedBundle);
  if (cachedPromise) return cachedPromise;

  cachedPromise = (async () => {
    try {
      if (!firebaseConfig || !firebaseConfig.projectId || !firebaseConfig.apiKey) {
        console.warn('Firebase config missing; continuing in local mode.');
        return null;
      }

      const [fbApp, fbAuth, fs] = await Promise.all([
        import('firebase/app'),
        import('firebase/auth'),
        import('firebase/firestore'),
      ]);

      const existingApps = fbApp.getApps();
      const app =
        existingApps.length > 0 ? existingApps[0] : fbApp.initializeApp(firebaseConfig);

      // Initialize Auth WITHOUT IndexedDB so it never stalls with DB_TIMEOUT
      let auth: Auth;
      try {
        auth = fbAuth.initializeAuth(app, {
          persistence: [
            fbAuth.browserLocalPersistence,
            fbAuth.browserSessionPersistence,
            fbAuth.inMemoryPersistence,
          ],
          popupRedirectResolver: fbAuth.browserPopupRedirectResolver,
        });
      } catch {
        // Already initialized in this window — ensure persistence moves off IndexedDB
        auth = fbAuth.getAuth(app);
        try {
          await fbAuth.setPersistence(auth, fbAuth.browserLocalPersistence);
        } catch {
          try {
            await fbAuth.setPersistence(auth, fbAuth.browserSessionPersistence);
          } catch {
            try {
              await fbAuth.setPersistence(auth, fbAuth.inMemoryPersistence);
            } catch {
              // Keep existing persistence if browser forbids changing it
            }
          }
        }
      }

      // Initialize Firestore with safe local cache (skip IndexedDB inside restricted WebViews)
      let db: Firestore;
      if (isInAppWebView()) {
        try {
          db = fs.initializeFirestore(
            app,
            { localCache: fs.memoryLocalCache() },
            firebaseConfig.firestoreDatabaseId,
          );
        } catch {
          db = fs.getFirestore(app, firebaseConfig.firestoreDatabaseId);
        }
      } else {
        try {
          db = fs.initializeFirestore(
            app,
            {
              localCache: fs.persistentLocalCache({
                tabManager: fs.persistentMultipleTabManager(),
              }),
            },
            firebaseConfig.firestoreDatabaseId,
          );
        } catch {
          try {
            db = fs.initializeFirestore(
              app,
              {
                localCache: fs.persistentLocalCache({
                  tabManager: fs.persistentSingleTabManager({}),
                }),
              },
              firebaseConfig.firestoreDatabaseId,
            );
          } catch {
            try {
              db = fs.initializeFirestore(
                app,
                { localCache: fs.memoryLocalCache() },
                firebaseConfig.firestoreDatabaseId,
              );
            } catch {
              db = fs.getFirestore(app, firebaseConfig.firestoreDatabaseId);
            }
          }
        }
      }

      // Complete any pending redirect sign-in non-blockingly
      void fbAuth.getRedirectResult(auth).catch(() => {});

      const googleProvider = new fbAuth.GoogleAuthProvider();
      googleProvider.addScope('email');
      googleProvider.addScope('profile');
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      cachedBundle = { app, db, auth, googleProvider, fbAuth, fs };
      return cachedBundle;
    } catch (err) {
      console.warn(
        'Firebase could not initialize; continuing with local fallback:',
        err instanceof Error ? err.message : String(err),
      );
      cachedPromise = null;
      return null;
    }
  })();

  return cachedPromise;
}

async function retryAuthWithSafePersistence<T>(
  bundle: FirebaseClientBundle,
  fn: () => Promise<T>,
): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    if (!isDbOrStorageAuthError(err)) {
      throw err;
    }
    // Automatically downgrade persistence (localStorage -> sessionStorage -> memory) and retry once
    const fallbacks = [
      bundle.fbAuth.browserLocalPersistence,
      bundle.fbAuth.browserSessionPersistence,
      bundle.fbAuth.inMemoryPersistence,
    ];
    for (const persistence of fallbacks) {
      try {
        await bundle.fbAuth.setPersistence(bundle.auth, persistence);
        return await fn();
      } catch (retryErr) {
        if (!isDbOrStorageAuthError(retryErr)) {
          throw retryErr;
        }
      }
    }
    throw err;
  }
}

export function formatAuthError(error: unknown): string {
  const code =
    error && typeof error === 'object' && 'code' in error
      ? String((error as { code: unknown }).code)
      : '';
  const hostname =
    typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/unauthorized-domain':
      return `Domain "${hostname}" is not authorized in Firebase Auth. Add "${hostname}" in Firebase Console → Authentication → Settings → Authorized domains (project: ${FIREBASE_PROJECT_ID}).`;
    case 'auth/popup-blocked':
      return 'Your browser blocked the Google sign-in popup. Allow popups for this site or sign in with Email & Password below.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Sign-in window was closed before completing. Please try again.';
    case 'auth/operation-not-allowed':
      return `Email/Password sign-in is not enabled yet. Enable it in Firebase Console → Authentication → Sign-in method (project: ${FIREBASE_PROJECT_ID}), or use Continue with Google.`;
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Double-check your credentials or create an account.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Switch to Sign In instead.';
    case 'auth/weak-password':
      return 'Choose a stronger password with at least 6 characters.';
    case 'auth/invalid-email':
      return 'Enter a valid email address.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a minute and try again.';
    case 'auth/network-request-failed':
      return 'Network error while contacting Firebase Auth. Check your internet connection.';
    case 'auth/web-storage-unsupported':
      return 'This browser blocked storage needed for sign-in. Tap the menu (⋮) and choose "Open in Chrome" or disable strict private mode.';
    case 'auth/internal-error':
      return 'Connection or browser storage timed out. Please tap Sign In again, or open the link in Chrome / Safari.';
    default: {
      if (isDbOrStorageAuthError(error)) {
        return 'Browser storage timed out. Please tap Sign In again, or open the link in Chrome / Safari.';
      }
      if (error instanceof Error && error.message) {
        return error.message;
      }
      return 'Unable to sign in right now. Please try again.';
    }
  }
}

export function buildFirestoreErrorInfo(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): FirestoreErrorInfo {
  const currentUser = cachedBundle?.auth.currentUser;
  return {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): never {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(
    errInfo.error && errInfo.error.length < 160 && !errInfo.error.includes('Missing or insufficient')
      ? errInfo.error
      : 'Unable to complete this action right now. Please sign in again and retry.',
  );
}

export function logFirestoreWarning(
  error: unknown,
  operationType: OperationType,
  path: string | null,
): void {
  const errInfo = buildFirestoreErrorInfo(error, operationType, path);
  console.warn('Firestore Warning (continuing locally):', JSON.stringify(errInfo));
}

export function timestampToIso(value: unknown): string {
  if (typeof value === 'string') return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate: () => Date }).toDate === 'function'
  ) {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return new Date().toISOString();
    }
  }
  return new Date().toISOString();
}

/**
 * Triggers Google Sign-In directly using the already-loaded bundle so mobile
 * browsers keep the synchronous click gesture and do not block the popup.
 */
export function signInWithGoogle(): Promise<User> {
  const runPopup = (bundle: FirebaseClientBundle): Promise<User> =>
    bundle.fbAuth
      .signInWithPopup(bundle.auth, bundle.googleProvider)
      .then((result) => result.user)
      .catch(async (err: unknown) => {
        if (isDbOrStorageAuthError(err)) {
          return retryAuthWithSafePersistence(bundle, () =>
            bundle.fbAuth
              .signInWithPopup(bundle.auth, bundle.googleProvider)
              .then((result) => result.user),
          );
        }
        const code =
          err && typeof err === 'object' && 'code' in err
            ? String((err as { code: unknown }).code)
            : '';
        // If mobile WebView/browser blocked the popup, gracefully try redirect sign-in
        if (code === 'auth/popup-blocked') {
          await bundle.fbAuth.signInWithRedirect(bundle.auth, bundle.googleProvider);
          throw err;
        }
        throw err;
      });

  if (cachedBundle) {
    return runPopup(cachedBundle);
  }
  return loadFirebaseClient().then((bundle) => {
    if (!bundle) {
      throw new Error('Firebase Auth could not load in this browser session.');
    }
    return runPopup(bundle);
  });
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
): Promise<User> {
  const bundle = cachedBundle ?? (await loadFirebaseClient());
  if (!bundle) {
    throw new Error('Firebase Auth could not load in this browser session.');
  }
  const result = await retryAuthWithSafePersistence(bundle, () =>
    bundle.fbAuth.signInWithEmailAndPassword(bundle.auth, email.trim(), password),
  );
  return result.user;
}

export async function signUpWithEmailPassword(
  fullName: string,
  email: string,
  password: string,
): Promise<User> {
  const bundle = cachedBundle ?? (await loadFirebaseClient());
  if (!bundle) {
    throw new Error('Firebase Auth could not load in this browser session.');
  }
  const result = await retryAuthWithSafePersistence(bundle, () =>
    bundle.fbAuth.createUserWithEmailAndPassword(bundle.auth, email.trim(), password),
  );
  if (fullName.trim()) {
    try {
      await bundle.fbAuth.updateProfile(result.user, { displayName: fullName.trim() });
    } catch {
      // Non-fatal profile name update
    }
  }
  try {
    await bundle.fbAuth.sendEmailVerification(result.user);
  } catch {
    // Verification email can be resent from Profile
  }
  return result.user;
}

export async function sendPasswordReset(email: string): Promise<void> {
  const bundle = cachedBundle ?? (await loadFirebaseClient());
  if (!bundle) {
    throw new Error('Firebase Auth could not load in this browser session.');
  }
  await retryAuthWithSafePersistence(bundle, () =>
    bundle.fbAuth.sendPasswordResetEmail(bundle.auth, email.trim()),
  );
}

export async function resendVerificationEmail(): Promise<void> {
  const bundle = cachedBundle ?? (await loadFirebaseClient());
  if (!bundle || !bundle.auth.currentUser) {
    throw new Error('Sign in first to resend your verification email.');
  }
  await bundle.fbAuth.sendEmailVerification(bundle.auth.currentUser);
}

export async function refreshCurrentUser(): Promise<User | null> {
  const bundle = cachedBundle ?? (await loadFirebaseClient());
  if (!bundle || !bundle.auth.currentUser) return null;
  await bundle.auth.currentUser.reload();
  await bundle.auth.currentUser.getIdToken(true);
  return bundle.auth.currentUser;
}

export async function signOutDriver(): Promise<void> {
  if (!cachedBundle) return;
  await cachedBundle.fbAuth.signOut(cachedBundle.auth);
}
