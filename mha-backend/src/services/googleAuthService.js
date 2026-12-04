import env from '../config/env.js';
import { AppError } from '../middleware/errorHandler.js';

/**
 * Verifies a Google Identity Services ID token against Google's tokeninfo endpoint.
 */
export async function verifyGoogleIdToken(idToken) {
  const token = String(idToken || '').trim();
  if (!token) {
    throw new AppError('Google ID token is required', 400);
  }

  let res;
  try {
    res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(token)}`);
  } catch {
    throw new AppError('Unable to reach Google authentication service', 502);
  }

  if (!res.ok) {
    throw new AppError('Invalid or expired Google Sign-In token', 401);
  }

  const data = await res.json();
  const isVerified = data.email_verified === true || data.email_verified === 'true';
  if (!data.email || !isVerified) {
    throw new AppError('Your Google account email is not verified', 401);
  }

  if (env.googleClientId && data.aud !== env.googleClientId) {
    throw new AppError('Google token audience mismatch', 401);
  }

  return {
    email: String(data.email).trim().toLowerCase(),
    name: String(data.name || data.email.split('@')[0]).trim(),
    picture: data.picture || '',
    sub: data.sub || '',
  };
}
