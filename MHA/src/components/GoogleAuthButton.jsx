import React, { useEffect, useRef, useState } from 'react';
import { getApps, initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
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
  fallbackLabel = 'Continue with Google',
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
          <span style={{ fontWeight: 800, color: '#4285F4', fontSize: '16px' }}>G</span>
          <span>{busy ? 'Opening Google…' : fallbackLabel}</span>
        </button>
      )}
    </div>
  );
}
