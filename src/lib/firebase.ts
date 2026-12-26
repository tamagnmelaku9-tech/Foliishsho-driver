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

let cachedPromise: Promise<FirebaseClientBundle | null> | null = null;
let cachedBundle: FirebaseClientBundle | null = null;

/**
 * Lazily imports and initializes Firebase after the UI has already painted.
 * Never blocks initial render and safely returns null if Firebase fails,
 * times out, or is blocked inside a restricted browser/iframe context.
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
      const db = fs.getFirestore(app, firebaseConfig.firestoreDatabaseId);
      const auth = fbAuth.getAuth(app);
      const googleProvider = new fbAuth.GoogleAuthProvider();
      googleProvider.setCustomParameters({ prompt: 'select_account' });

      // Non-blocking connectivity check with 4s timeout
      const timeout = new Promise<'timeout'>((resolve) =>
        setTimeout(() => resolve('timeout'), 4000),
      );
      const probe = fs
        .getDocFromServer(fs.doc(db, 'test', 'connection'))
        .then(() => 'ok' as const)
        .catch((err: unknown) => {
          if (
            err instanceof Error &&
            err.message.toLowerCase().includes('the client is offline')
          ) {
            console.warn('Firestore client is offline; using local station data.');
            return 'offline' as const;
          }
          // Permission denied on test/connection still confirms live server reachability.
          return 'ok' as const;
        });

      void Promise.race([probe, timeout]);

      cachedBundle = { app, db, auth, googleProvider, fbAuth, fs };
      return cachedBundle;
    } catch (err) {
      console.warn(
        'Firebase could not initialize; continuing with local fallback:',
        err instanceof Error ? err.message : String(err),
      );
      return null;
    }
  })();

  return cachedPromise;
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
  throw new Error(JSON.stringify(errInfo));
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

export async function signInWithGoogle(): Promise<User> {
  const bundle = await loadFirebaseClient();
  if (!bundle) {
    throw new Error('Cloud sign-in is unavailable in this browser session.');
  }
  const result = await bundle.fbAuth.signInWithPopup(bundle.auth, bundle.googleProvider);
  return result.user;
}

export async function signOutDriver(): Promise<void> {
  if (!cachedBundle) return;
  await cachedBundle.fbAuth.signOut(cachedBundle.auth);
}
