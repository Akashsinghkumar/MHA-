import React, { useEffect, useRef, useState } from 'react';
import { getApps, initializeApp } from 'firebase/app';
import { getAuth, getRedirectResult, GoogleAuthProvider, signInWithPopup, signInWithRedirect } from 'firebase/auth';
import { apiFetch } from '../api.js';

let gisPromise = null;
function loadGoogleGis() {
  if (typeof window === 'undefined') return Promise.reject(new Error('No window'));
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gisPromise) return gisPromise;
  gisPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Failed to load Google Sign-In')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Failed to load Google Sign-In'));
    document.head.appendChild(script);
  });
  return gisPromise;
}

function getEnvFirebaseConfig() {
  const apiKey = import.meta.env.VITE_FIREBASE_API_KEY || '';
  const authDomain = import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '';
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || '';
  const appId = import.meta.env.VITE_FIREBASE_APP_ID || '';
  if (apiKey && authDomain && projectId) {
    return { apiKey, authDomain, projectId, ...(appId ? { appId } : {}) };
  }
  return null;
}

export default function GoogleAuthButton({
  onToken,
  onError,
  text = 'continue_with',
  fallbackLabel = 'Sign in with Google',
}) {
  const btnRef = useRef(null);
  const [firebaseConfig, setFirebaseConfig] = useState(getEnvFirebaseConfig);
  const [clientId, setClientId] = useState(() => import.meta.env.VITE_GOOGLE_CLIENT_ID || '');
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    if (!firebaseConfig) {
      apiFetch('/auth/firebase-config')
        .then((res) => {
          if (active && res?.enabled && res?.config) {
            setFirebaseConfig(res.config);
          }
        })
        .catch(() => {});
    }
    if (!clientId) {
      apiFetch('/auth/google-config')
        .then((res) => {
          if (active && res?.clientId) setClientId(res.clientId);
        })
        .catch(() => {});
    }
    return () => {
      active = false;
    };
  }, [firebaseConfig, clientId]);

  useEffect(() => {
    if (firebaseConfig || !clientId || !btnRef.current) return;
    let cancelled = false;
    loadGoogleGis()
      .then(() => {
        if (cancelled || !btnRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response?.credential) {
              onToken(response.credential, 'google');
            } else if (onError) {
              onError('Google Sign-In did not return a credential.');
            }
          },
        });
        btnRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(btnRef.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text,
          width: Math.min(340, btnRef.current.parentElement?.offsetWidth || 320),
        });
        setReady(true);
      })
      .catch(() => {
        if (!cancelled) setReady(false);
      });
    return () => {
      cancelled = true;
    };
  }, [firebaseConfig, clientId, text, onToken, onError]);

  useEffect(() => {
    if (!firebaseConfig) return;
    let active = true;
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const auth = getAuth(app);
    getRedirectResult(auth)
      .then(async (result) => {
        if (!active || !result?.user) return;
        const idToken = await result.user.getIdToken();
        onToken(idToken, 'firebase');
      })
      .catch((err) => {
        if (active && onError && err?.code && err.code !== 'auth/popup-closed-by-user') {
          onError(err.message || 'Firebase Google Sign-In failed.');
        }
      });
    return () => {
      active = false;
    };
  }, [firebaseConfig, onToken, onError]);

  async function handleFirebasePopup() {
    if (!firebaseConfig) {
      if (onError) {
        onError(
          clientId
            ? 'Google Sign-In script is still loading. Please try again in a second.'
            : 'Firebase / Google Sign-In is not configured yet. Add FIREBASE_API_KEY, FIREBASE_AUTH_DOMAIN & FIREBASE_PROJECT_ID in backend env.'
        );
      }
      return;
    }

    setBusy(true);
    try {
      const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
      const auth = getAuth(app);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const result = await signInWithPopup(auth, provider);
      const idToken = await result.user.getIdToken();
      onToken(idToken, 'firebase');
    } catch (err) {
      if (err?.code === 'auth/popup-closed-by-user') return;
      if (
        err?.code === 'auth/popup-blocked' ||
        err?.code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
          const auth = getAuth(app);
          const provider = new GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          await signInWithRedirect(auth, provider);
          return;
        } catch (redirectErr) {
          if (onError) onError(redirectErr?.message || 'Firebase Google Sign-In redirect failed.');
          return;
        }
      }
      if (onError) onError(err?.message || 'Firebase Google Sign-In failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!firebaseConfig && clientId && ready) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
        <div ref={btnRef} />
      </div>
    );
  }

  return (
    <div style={{ width: '100%' }}>
      {!firebaseConfig && clientId ? <div ref={btnRef} style={{ display: 'flex', justifyContent: 'center' }} /> : null}
      {(firebaseConfig || !ready) && (
        <button
          type="button"
          disabled={busy}
          onClick={handleFirebasePopup}
          style={{
            width: '100%',
            height: '44px',
            borderRadius: '999px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#1e293b',
            fontWeight: 600,
            fontSize: '14px',
            cursor: busy ? 'wait' : 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
          }}
        >
          <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
          </svg>
          <span>{busy ? 'Opening Google…' : fallbackLabel}</span>
        </button>
      )}
    </div>
  );
}
