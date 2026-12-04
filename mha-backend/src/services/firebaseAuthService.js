import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import env from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

function getFirebaseAdminApp() {
  const existing = getApps();
  if (existing.length > 0) return existing[0];

  if (!env.firebaseProjectId) {
    throw new AppError(
      'Firebase Auth is not configured on the server. Set FIREBASE_PROJECT_ID (and service account keys) in backend env.',
      503
    );
  }

  if (env.firebaseClientEmail && env.firebasePrivateKey) {
    return initializeApp({
      credential: cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
      projectId: env.firebaseProjectId,
    });
  }

  return initializeApp({ projectId: env.firebaseProjectId });
}

export function getPublicFirebaseConfig() {
  const enabled = Boolean(env.firebaseApiKey && env.firebaseAuthDomain && env.firebaseProjectId);
  return {
    enabled,
    config: enabled
      ? {
          apiKey: env.firebaseApiKey,
          authDomain: env.firebaseAuthDomain,
          projectId: env.firebaseProjectId,
          ...(env.firebaseAppId ? { appId: env.firebaseAppId } : {}),
        }
      : null,
  };
}

export async function verifyFirebaseIdToken(idToken) {
  const token = String(idToken || '').trim();
  if (!token) {
    throw new AppError('Firebase ID token is required', 400);
  }

  const app = getFirebaseAdminApp();
  let decoded;
  try {
    decoded = await getAuth(app).verifyIdToken(token);
  } catch {
    throw new AppError('Invalid or expired Firebase authentication token', 401);
  }

  const email = decoded.email ? String(decoded.email).trim().toLowerCase() : '';
  const phoneDigits = decoded.phone_number
    ? String(decoded.phone_number).replace(/\D/g, '').slice(-10)
    : '';

  if (email && decoded.email_verified === false) {
    throw new AppError('Your Google/Email account is not verified', 401);
  }

  return {
    uid: decoded.uid,
    email,
    emailVerified: Boolean(decoded.email_verified),
    name: String(decoded.name || (email ? email.split('@')[0] : 'MHA Member')).trim(),
    picture: decoded.picture || '',
    phone: phoneDigits.length === 10 ? phoneDigits : '',
    provider: decoded.firebase?.sign_in_provider || 'firebase',
  };
}
