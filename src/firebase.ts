import { initializeApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  getDocFromServer,
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const db = getFirestore(
  app,
  firebaseConfig.firestoreDatabaseId || '(default)'
);
export const auth = getAuth(app);
export let analytics: Analytics | null = null;

if (typeof window !== 'undefined' && firebaseConfig.measurementId) {
  void isSupported()
    .then((supported) => {
      if (supported) {
        analytics = getAnalytics(app);
      }
    })
    .catch(() => {
      // Ignore analytics initialization errors in restricted environments
    });
}

export const WORKSPACE_SCOPES = [
  'https://www.googleapis.com/auth/meetings.space.created',
  'https://www.googleapis.com/auth/calendar.events',
] as const;

export const googleProvider = new GoogleAuthProvider();
for (const scope of WORKSPACE_SCOPES) {
  googleProvider.addScope(scope);
}
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const ADMIN_EMAIL = 'kangalaraju21@gmail.com';

// Memory-only Google Workspace OAuth access token cache (never stored in Web Storage)
let cachedWorkspaceAccessToken: string | null = null;
let cachedWorkspaceTokenExpiresAt = 0;

export function getWorkspaceAccessToken(): string | null {
  if (!cachedWorkspaceAccessToken) return null;
  if (Date.now() > cachedWorkspaceTokenExpiresAt) {
    cachedWorkspaceAccessToken = null;
    cachedWorkspaceTokenExpiresAt = 0;
    return null;
  }
  return cachedWorkspaceAccessToken;
}

export function clearWorkspaceAccessToken(): void {
  cachedWorkspaceAccessToken = null;
  cachedWorkspaceTokenExpiresAt = 0;
}

function storeWorkspaceTokenFromResult(
  result: Awaited<ReturnType<typeof signInWithPopup>>
): string | null {
  const credential = GoogleAuthProvider.credentialFromResult(result);
  const token = credential?.accessToken || null;
  if (token) {
    cachedWorkspaceAccessToken = token;
    cachedWorkspaceTokenExpiresAt = Date.now() + 50 * 60 * 1000;
  }
  return token;
}

onAuthStateChanged(auth, (user) => {
  if (!user) {
    clearWorkspaceAccessToken();
  }
});

export async function signInWithGoogle(loginHint?: string) {
  const cleanHint = loginHint?.trim();
  if (cleanHint) {
    const hintedProvider = new GoogleAuthProvider();
    for (const scope of WORKSPACE_SCOPES) {
      hintedProvider.addScope(scope);
    }
    hintedProvider.setCustomParameters({
      prompt: 'select_account',
      login_hint: cleanHint,
    });
    const result = await signInWithPopup(auth, hintedProvider);
    storeWorkspaceTokenFromResult(result);
    return result;
  }
  const result = await signInWithPopup(auth, googleProvider);
  storeWorkspaceTokenFromResult(result);
  return result;
}

export async function connectGoogleWorkspaceMeetCalendar(): Promise<string> {
  const workspaceProvider = new GoogleAuthProvider();
  for (const scope of WORKSPACE_SCOPES) {
    workspaceProvider.addScope(scope);
  }
  workspaceProvider.setCustomParameters({ prompt: 'consent' });
  const result = await signInWithPopup(auth, workspaceProvider);
  const token = storeWorkspaceTokenFromResult(result);
  if (!token) {
    throw new Error(
      'Google did not return a Meet/Calendar OAuth token. Please accept Google Meet and Calendar permissions in the sign-in window.'
    );
  }
  return token;
}

export async function signOutUser() {
  clearWorkspaceAccessToken();
  return signOut(auth);
}

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}
void testConnection();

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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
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
    operationType,
    path,
  };
  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}
