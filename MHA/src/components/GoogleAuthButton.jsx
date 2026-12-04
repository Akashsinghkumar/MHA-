import React, { useEffect, useRef, useState } from 'react';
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

export default function GoogleAuthButton({
  onToken,
  onError,
  text = 'continue_with',
  fallbackLabel = 'Continue with Google',
}) {
  const btnRef = useRef(null);
  const [clientId, setClientId] = useState(() => import.meta.env.VITE_GOOGLE_CLIENT_ID || '');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    if (clientId) return;
    apiFetch('/auth/google-config')
      .then((res) => {
        if (active && res?.clientId) setClientId(res.clientId);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [clientId]);

  useEffect(() => {
    if (!clientId || !btnRef.current) return;
    let cancelled = false;
    loadGoogleGis()
      .then(() => {
        if (cancelled || !btnRef.current || !window.google?.accounts?.id) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          callback: (response) => {
            if (response?.credential) {
              onToken(response.credential);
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
  }, [clientId, text, onToken, onError]);

  if (clientId && ready) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', width: '100%' }}>
        <div ref={btnRef} />
      </div>
    );
  }

  return (
    <div style={{ width: '100%' }}>
      {clientId ? <div ref={btnRef} style={{ display: 'flex', justifyContent: 'center' }} /> : null}
      {!ready && (
        <button
          type="button"
          onClick={() => {
            if (onError) {
              onError(
                clientId
                  ? 'Google Sign-In script is still loading. Please try again in a second.'
                  : 'Google Sign-In is not configured yet. Add GOOGLE_CLIENT_ID in backend environment variables.'
              );
            }
          }}
          style={{
            width: '100%',
            height: '44px',
            borderRadius: '999px',
            border: '1px solid #cbd5e1',
            background: '#ffffff',
            color: '#1e293b',
            fontWeight: 600,
            fontSize: '14px',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
          }}
        >
          <span style={{ fontWeight: 800, color: '#4285F4', fontSize: '16px' }}>G</span>
          <span>{fallbackLabel}</span>
        </button>
      )}
    </div>
  );
}
