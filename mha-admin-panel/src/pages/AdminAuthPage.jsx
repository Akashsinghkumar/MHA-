import React, { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, setAdminToken, setAdminUser } from '../api.js';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';

const EyeIcon = ({ open }) =>
  open ? (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-6.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );

export default function AdminAuthPage({ onAuth }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [otp, setOtp] = useState('');
  const [requiresOtp, setRequiresOtp] = useState(false);

  const [resetId, setResetId] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleGoogleAdminLogin = useCallback(async (idToken, provider = 'google') => {
    setError('');
    setInfo('');
    setLoading(true);
    const endpoint = provider === 'firebase' ? '/admin/firebase-login' : '/admin/google-login';
    try {
      const data = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({ idToken }),
      });
      setAdminToken(data.token);
      setAdminUser(data.admin);
      if (onAuth) onAuth(data.admin);
      navigate(data.admin?.mustChangePassword ? '/settings?setup=1' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [onAuth, navigate]);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    setLoading(true);
    try {
      if (mode === 'forgot') {
        if (!resetOtpSent) {
          const res = await apiFetch('/admin/forgot-password/send-otp', {
            method: 'POST',
            body: JSON.stringify({ identifier: resetId.trim() }),
          });
          setResetOtpSent(true);
          const devNote = res.devOtp ? ` (Test OTP: ${res.devOtp})` : '';
          setInfo(`${res.message}${devNote}`);
          return;
        }
        const res = await apiFetch('/admin/forgot-password/reset', {
          method: 'POST',
          body: JSON.stringify({
            identifier: resetId.trim(),
            otp: resetOtp.trim(),
            newPassword,
          }),
        });
        setMode('login');
        setUsername(resetId.trim());
        setPassword('');
        setResetOtpSent(false);
        setResetOtp('');
        setNewPassword('');
        setInfo(res.message);
        return;
      }

      const payload = requiresOtp
        ? { username: username.trim(), password, otp: otp.trim() }
        : { username: username.trim(), password };
      const data = await apiFetch('/admin/login', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (data.requiresOtp) {
        setRequiresOtp(true);
        const devNote = data.devOtp ? ` (Test OTP: ${data.devOtp})` : '';
        setInfo(`${data.message}${devNote}`);
        return;
      }

      setAdminToken(data.token);
      setAdminUser(data.admin);
      if (onAuth) onAuth(data.admin);
      navigate(data.admin?.mustChangePassword ? '/settings?setup=1' : '/dashboard');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="admin-split-wrap">
      <div className="admin-split-card">
        <aside className="admin-split-brand">
          <div>
            <img
              src="/favicon.png"
              alt="MHA Logo"
              style={{ height: '38px', width: 'auto', display: 'block', marginBottom: '6px' }}
            />
            <div className="admin-brand-sub">OPERATIONS PORTAL</div>
          </div>

          <div className="admin-brand-panel">
            <div className="admin-panel-pill">STORE WORKSPACE</div>
            <div className="admin-panel-stats">
              <div>
                <strong>Catalog</strong>
                <span>Products &amp; CMS</span>
              </div>
              <div>
                <strong>Orders</strong>
                <span>Tracking &amp; Reports</span>
              </div>
            </div>
          </div>

          <div className="admin-brand-copy">
            <h2>Manage your store.<br />Control every detail.</h2>
            <p>Products, banners, orders, users &amp; payouts in one place.</p>
          </div>

          <div className="admin-brand-badges">
            <span>📦 Inventory &amp; Orders</span>
            <span>📊 Live Store Analytics</span>
          </div>
        </aside>

        <form onSubmit={handleSubmit} className="admin-split-form">
          <div className="admin-form-top">
            <small>MHA RESTRICTED PORTAL</small>
            <span className="admin-secure-tag">🔒 Owner / Staff Only</span>
          </div>

          <h1>{mode === 'forgot' ? 'Reset Admin Password' : 'Admin Sign In'}</h1>
          <p className="admin-form-subtitle">
            {mode === 'forgot'
              ? 'Verify with the OTP sent to your registered admin email.'
              : requiresOtp
                ? 'Enter the 6-digit verification OTP sent to your admin email.'
                : 'Sign in with your authorized admin username or email.'}
          </p>

          {mode === 'login' ? (
            <>
              <label>
                Username or Email
                <input
                  className="admin-pill-input"
                  value={username}
                  disabled={requiresOtp}
                  onChange={(e) => setUsername(e.target.value)}
                  required
                  placeholder="admin or owner@gmail.com"
                />
              </label>

              <label>
                Password
                <div className="admin-pass-wrap">
                  <input
                    className="admin-pill-input"
                    type={showPass ? 'text' : 'password'}
                    value={password}
                    disabled={requiresOtp}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    placeholder="••••••••"
                  />
                  <button
                    type="button"
                    className="admin-eye-btn"
                    onClick={() => setShowPass((v) => !v)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                  >
                    <EyeIcon open={showPass} />
                  </button>
                </div>
              </label>

              {!requiresOtp && (
                <div style={{ textAlign: 'right', marginTop: '-4px' }}>
                  <button
                    type="button"
                    style={{ background: 'none', border: 'none', color: '#064896', fontWeight: 600, fontSize: '13px', cursor: 'pointer' }}
                    onClick={() => { setMode('forgot'); setResetId(username); setError(''); setInfo(''); }}
                  >
                    Forgot admin password?
                  </button>
                </div>
              )}

              {requiresOtp && (
                <label>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span>Admin Email OTP (6 digits)</span>
                    <button
                      type="button"
                      disabled={loading}
                      style={{ background: 'none', border: 'none', color: '#064896', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                      onClick={async () => {
                        setError('');
                        setInfo('');
                        setLoading(true);
                        try {
                          const data = await apiFetch('/admin/login', {
                            method: 'POST',
                            body: JSON.stringify({ username: username.trim(), password }),
                          });
                          if (data.requiresOtp) {
                            const devNote = data.devOtp ? ` (Test OTP: ${data.devOtp})` : '';
                            setInfo(`OTP resent! ${data.message}${devNote}`);
                          }
                        } catch (err) {
                          setError(err.message);
                        } finally {
                          setLoading(false);
                        }
                      }}
                    >
                      Resend OTP
                    </button>
                  </div>
                  <input
                    className="admin-pill-input"
                    value={otp}
                    onChange={(e) => setOtp(e.target.value)}
                    required
                    maxLength={6}
                    placeholder="Enter 6-digit OTP"
                  />
                </label>
              )}

              <button className="admin-submit-btn" type="submit" disabled={loading}>
                {loading ? 'Please wait…' : requiresOtp ? 'Verify OTP & Sign In →' : 'Sign In to Dashboard →'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '10px 0' }}>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Or Sign In With</span>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
              </div>

              <GoogleAuthButton
                text="continue_with"
                fallbackLabel="Sign in with Admin Gmail"
                onToken={handleGoogleAdminLogin}
                onError={(msg) => setError(msg)}
              />
            </>
          ) : (
            <>
              <label>
                Admin Username or Registered Email
                <input
                  className="admin-pill-input"
                  value={resetId}
                  disabled={resetOtpSent}
                  onChange={(e) => setResetId(e.target.value)}
                  required
                  placeholder="admin or yourname@gmail.com"
                />
              </label>

              {resetOtpSent && (
                <>
                  <label>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>6-Digit Email OTP</span>
                      <button
                        type="button"
                        disabled={loading}
                        style={{ background: 'none', border: 'none', color: '#064896', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                        onClick={async () => {
                          setError('');
                          setInfo('');
                          setLoading(true);
                          try {
                            const res = await apiFetch('/admin/forgot-password/send-otp', {
                              method: 'POST',
                              body: JSON.stringify({ identifier: resetId.trim() }),
                            });
                            const devNote = res.devOtp ? ` (Test OTP: ${res.devOtp})` : '';
                            setInfo(`OTP resent! ${res.message}${devNote}`);
                          } catch (err) {
                            setError(err.message);
                          } finally {
                            setLoading(false);
                          }
                        }}
                      >
                        Resend OTP
                      </button>
                    </div>
                    <input
                      className="admin-pill-input"
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value)}
                      required
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                    />
                  </label>
                  <label>
                    New Password (min 8 chars)
                    <input
                      className="admin-pill-input"
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      minLength={8}
                      placeholder="Enter strong new password"
                    />
                  </label>
                </>
              )}

              <button className="admin-submit-btn" type="submit" disabled={loading}>
                {loading ? 'Please wait…' : resetOtpSent ? 'Reset Password →' : 'Send Admin Reset OTP →'}
              </button>

              <p style={{ textAlign: 'center', margin: '4px 0 0', fontSize: '13px', color: '#475569' }}>
                <button
                  type="button"
                  style={{ background: 'none', border: 'none', color: '#064896', fontWeight: 700, cursor: 'pointer' }}
                  onClick={() => { setMode('login'); setResetOtpSent(false); setError(''); setInfo(''); }}
                >
                  ← Back to Admin Sign In
                </button>
              </p>
            </>
          )}

          {info && <div style={{ color: '#15803d', fontSize: '13px', fontWeight: 600 }}>{info}</div>}
          {error && <div className="admin-error-msg">{error}</div>}
        </form>
      </div>
    </div>
  );
}
