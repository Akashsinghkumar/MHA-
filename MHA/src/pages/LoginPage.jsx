import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { apiFetch, setToken } from '../api.js';
import { siteImg, useStore } from '../context/StoreContext.jsx';
import GoogleAuthButton from '../components/GoogleAuthButton.jsx';

const GmailIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#4285F4" d="M22 6.5V18a2 2 0 0 1-2 2h-2V10.5L12 15 6 10.5V20H4a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 6 4.5L12 9l6-4.5a2.5 2.5 0 0 1 4 2Z" />
    <path fill="#EA4335" d="M6 10.5V20H4a2 2 0 0 1-2-2V6.5A2.5 2.5 0 0 1 6 4.5L12 9v6L6 10.5Z" />
    <path fill="#FBBC05" d="M18 10.5V20h2a2 2 0 0 0 2-2V6.5a2.5 2.5 0 0 0-4-2L12 9v6l6-4.5Z" />
    <path fill="#34A853" d="M18 10.5V20h2a2 2 0 0 0 2-2V8.2l-4 2.3Z" />
  </svg>
);

const SmsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0f62fe" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="6" y="2" width="12" height="20" rx="2.5" />
    <line x1="12" y1="18" x2="12.01" y2="18" />
  </svg>
);

const WhatsAppIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
    <path fill="#25D366" d="M12 2a10 10 0 0 0-8.66 15l-1.3 4.75 4.88-1.28A10 10 0 1 0 12 2Z" />
    <path fill="#FFFFFF" d="M16.9 14.3c-.26-.13-1.56-.77-1.8-.86-.24-.09-.42-.13-.6.13-.17.26-.69.86-.85 1.04-.15.17-.31.2-.57.07-.26-.13-1.12-.41-2.13-1.32-.79-.7-1.32-1.57-1.47-1.83-.15-.26-.02-.4.11-.53.12-.12.26-.31.4-.46.13-.15.17-.26.26-.44.09-.17.04-.33-.02-.46-.07-.13-.6-1.45-.82-1.99-.22-.52-.44-.45-.6-.46h-.51c-.17 0-.46.07-.7.33-.24.26-.92.9-.92 2.19s.94 2.54 1.07 2.71c.13.18 1.85 2.83 4.49 3.97.63.27 1.12.43 1.5.55.63.2 1.2.17 1.66.1.51-.08 1.56-.64 1.78-1.25.22-.62.22-1.14.15-1.25-.06-.11-.24-.17-.5-.3Z" />
  </svg>
);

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

const VERIFY_METHODS = [
  { id: 'email', label: 'Gmail', icon: <GmailIcon /> },
  { id: 'phone', label: 'SMS', icon: <SmsIcon /> },
  { id: 'whatsapp', label: 'WhatsApp', icon: <WhatsAppIcon /> },
];

function cleanPhoneInput(val) {
  const digits = String(val || '').replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
}

export default function LoginPage() {
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState(() => (searchParams.get('ref') ? 'register' : 'login'));
  const [loginMode, setLoginMode] = useState('otp');
  const [loginChannel, setLoginChannel] = useState('email');
  const [showPass, setShowPass] = useState(false);

  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [referralCode, setReferralCode] = useState(() => (searchParams.get('ref') || '').toUpperCase());
  const [referralStatus, setReferralStatus] = useState(null);

  const [verifyMethod, setVerifyMethod] = useState('email');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpVerified, setOtpVerified] = useState(false);
  const [agreedTerms, setAgreedTerms] = useState(true);

  const [loginOtpSent, setLoginOtpSent] = useState(false);
  const [loginOtp, setLoginOtp] = useState('');

  const [resetChannel, setResetChannel] = useState('email');
  const [resetTarget, setResetTarget] = useState('');
  const [resetOtpSent, setResetOtpSent] = useState(false);
  const [resetOtp, setResetOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');

  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [loading, setLoading] = useState(false);
  const [pendingGoogleToken, setPendingGoogleToken] = useState('');
  const [pendingGoogleProvider, setPendingGoogleProvider] = useState('firebase');
  const [pendingGoogleProfile, setPendingGoogleProfile] = useState(null);
  const [googlePhone, setGooglePhone] = useState('');

  const { setUser, toast } = useStore();
  const navigate = useNavigate();

  const handleGoogleToken = useCallback(async (idToken, provider = 'google') => {
    setError('');
    setInfo('');
    setLoading(true);
    const endpoint = provider === 'firebase' ? '/auth/firebase' : '/auth/google';
    try {
      const cleanPhone = cleanPhoneInput(phone || googlePhone);
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          idToken,
          ...(cleanPhone.length === 10 ? { phone: cleanPhone } : {}),
          ...(referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
        }),
      });
      if (res.needsPhone) {
        setPendingGoogleToken(idToken);
        setPendingGoogleProvider(provider);
        setPendingGoogleProfile(res.googleProfile);
        setInfo(`Verified Gmail: ${res.googleProfile.email}. Enter your 10-digit mobile number to complete registration.`);
        return;
      }
      setToken(res.token);
      setUser(res.user);
      toast(`Welcome, ${res.user.name}!`);
      navigate('/member');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [phone, googlePhone, referralCode, setUser, toast, navigate]);

  async function completeGoogleSignup(e) {
    e.preventDefault();
    const clean = cleanPhoneInput(googlePhone);
    if (!/^\d{10}$/.test(clean)) {
      setError('Please enter a valid 10-digit mobile number.');
      return;
    }
    setError('');
    setLoading(true);
    const endpoint = pendingGoogleProvider === 'firebase' ? '/auth/firebase' : '/auth/google';
    try {
      const res = await apiFetch(endpoint, {
        method: 'POST',
        body: JSON.stringify({
          idToken: pendingGoogleToken,
          phone: clean,
          ...(referralCode.trim() ? { referralCode: referralCode.trim().toUpperCase() } : {}),
        }),
      });
      setToken(res.token);
      setUser(res.user);
      toast(`Welcome, ${res.user.name}!`);
      navigate('/member');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const code = referralCode.trim().toUpperCase();
    if (!code) {
      setReferralStatus(null);
      return;
    }
    if (code.length < 4) return;
    const t = setTimeout(async () => {
      try {
        const res = await apiFetch(`/auth/referral/${encodeURIComponent(code)}`);
        setReferralStatus(res);
      } catch {
        setReferralStatus(null);
      }
    }, 350);
    return () => clearTimeout(t);
  }, [referralCode]);

  function getRegisterTarget(channel) {
    return channel === 'email' ? email.trim().toLowerCase() : cleanPhoneInput(phone);
  }

  async function handleSendRegisterOtp() {
    setError('');
    setInfo('');
    const target = getRegisterTarget(verifyMethod);
    if (verifyMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError('Please enter a valid email address first.');
      return false;
    }
    if ((verifyMethod === 'phone' || verifyMethod === 'whatsapp') && !/^\d{10}$/.test(target)) {
      setError('Please enter a valid 10-digit mobile number first.');
      return false;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ channel: verifyMethod, target, purpose: 'register' }),
      });
      setOtpSent(true);
      const devNote = res.devOtp ? ` (Test OTP: ${res.devOtp})` : '';
      setInfo(`${res.message}${devNote}`);
      toast(res.message);
      return true;
    } catch (err) {
      setError(err.message || 'Could not send OTP');
      return false;
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyRegisterOtp() {
    setError('');
    setInfo('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setError('Enter the 6-digit OTP code.');
      return;
    }
    const target = getRegisterTarget(verifyMethod);
    setLoading(true);
    try {
      await apiFetch('/auth/verify-otp', {
        method: 'POST',
        body: JSON.stringify({
          channel: verifyMethod,
          target,
          code: otpCode.trim(),
          purpose: 'register',
        }),
      });
      setOtpVerified(true);
      setInfo('Verification successful! Click Create Account to finish.');
      toast('Verified!');
    } catch (err) {
      setError(err.message || 'Invalid OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendLoginOtp() {
    setError('');
    setInfo('');
    const target = loginChannel === 'email' ? identifier.trim().toLowerCase() : cleanPhoneInput(identifier);
    if (loginChannel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError('Enter a valid email address.');
      return;
    }
    if ((loginChannel === 'phone' || loginChannel === 'whatsapp') && !/^\d{10}$/.test(target)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ channel: loginChannel, target, purpose: 'login' }),
      });
      setLoginOtpSent(true);
      const devNote = res.devOtp ? ` (Test OTP: ${res.devOtp})` : '';
      setInfo(`${res.message}${devNote}`);
      toast(res.message);
    } catch (err) {
      setError(err.message || 'Could not send login OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleSendResetOtp() {
    setError('');
    setInfo('');
    const target = resetChannel === 'email' ? resetTarget.trim().toLowerCase() : cleanPhoneInput(resetTarget);
    if (resetChannel === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)) {
      setError('Enter a valid email address.');
      return;
    }
    if ((resetChannel === 'phone' || resetChannel === 'whatsapp') && !/^\d{10}$/.test(target)) {
      setError('Enter a valid 10-digit mobile number.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiFetch('/auth/send-otp', {
        method: 'POST',
        body: JSON.stringify({ channel: resetChannel, target, purpose: 'reset' }),
      });
      setResetOtpSent(true);
      const devNote = res.devOtp ? ` (Test OTP: ${res.devOtp})` : '';
      setInfo(`${res.message}${devNote}`);
      toast(res.message);
    } catch (err) {
      setError(err.message || 'Could not send reset OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setInfo('');

    if (tab === 'register') {
      const cleanPhone = cleanPhoneInput(phone);
      if (!/^\d{10}$/.test(cleanPhone)) {
        setError('Enter a valid 10-digit mobile number.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
      if (!agreedTerms) {
        setError('Please accept the Terms & Conditions and Privacy Policy.');
        return;
      }
      if (!otpVerified) {
        if (!otpSent) {
          await handleSendRegisterOtp();
        } else {
          setError('Please enter and verify the 6-digit OTP first.');
        }
        return;
      }

      setLoading(true);
      try {
        const data = await apiFetch('/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            name: name.trim(),
            phone: cleanPhone,
            email: email.trim().toLowerCase(),
            password,
            referralCode: referralCode.trim().toUpperCase() || undefined,
            verificationChannel: verifyMethod,
          }),
        });
        setToken(data.token);
        setUser(data.user);
        toast(`Welcome, ${(data.user.name || 'Member').split(' ')[0]}`);
        navigate('/member');
      } catch (err) {
        setError(err.message || 'Registration failed');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (tab === 'forgot') {
      if (!resetOtpSent) {
        await handleSendResetOtp();
        return;
      }
      if (newPassword !== confirmNewPassword) {
        setError('New passwords do not match.');
        return;
      }
      const target = resetChannel === 'email' ? resetTarget.trim().toLowerCase() : cleanPhoneInput(resetTarget);
      setLoading(true);
      try {
        const res = await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({
            channel: resetChannel,
            target,
            code: resetOtp.trim(),
            newPassword,
          }),
        });
        toast('Password updated! Please sign in.');
        setTab('login');
        setLoginMode('password');
        setIdentifier(target);
        setPassword('');
        setResetOtpSent(false);
        setResetOtp('');
        setNewPassword('');
        setConfirmNewPassword('');
        setInfo(res.message);
      } catch (err) {
        setError(err.message || 'Could not reset password');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Login flow
    if (loginMode === 'otp') {
      if (!loginOtpSent) {
        await handleSendLoginOtp();
        return;
      }
      const target = loginChannel === 'email' ? identifier.trim().toLowerCase() : cleanPhoneInput(identifier);
      setLoading(true);
      try {
        const data = await apiFetch('/auth/verify-otp', {
          method: 'POST',
          body: JSON.stringify({
            channel: loginChannel,
            target,
            code: loginOtp.trim(),
            purpose: 'login',
          }),
        });
        setToken(data.token);
        setUser(data.user);
        toast(`Welcome back, ${(data.user.name || 'Member').split(' ')[0]}`);
        navigate('/member');
      } catch (err) {
        setError(err.message || 'Invalid OTP');
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    try {
      const data = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: identifier.trim(), password }),
      });
      setToken(data.token);
      setUser(data.user);
      toast(`Welcome back, ${(data.user.name || 'Member').split(' ')[0]}`);
      navigate('/member');
    } catch (err) {
      setError(err.message || 'Invalid credentials');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="auth-split-wrap">
      <div className="auth-split-card">
        <aside className="auth-split-brand">
          <div className="auth-brand-copy">
            <h2>Simplify<br />shopping With<br />MHA Store.</h2>
            <p>
              Discover Furniture, Electronics, EV Scooters &amp; Accessories with fast delivery and secure checkout.
            </p>
          </div>

          <div className="auth-brand-visual">
            <img src={siteImg('Electronics-Appliance.webp')} alt="MHA Home & Electronics" />
          </div>
        </aside>

        <form className="auth-split-form" onSubmit={pendingGoogleProfile ? completeGoogleSignup : handleSubmit}>
          <div className="auth-form-top">
            <button type="button" className="auth-home-link" onClick={() => navigate('/')}>
              ← Back to Store
            </button>
          </div>

          <div className="auth-form-brand-center">
            <img src="/favicon.png" alt="MHA" className="auth-center-logo" />
            <h1>{tab === 'register' ? 'Create Account' : tab === 'forgot' ? 'Reset Password' : 'Welcome Back'}</h1>
            <p className="auth-form-subtitle">
              {tab === 'register'
                ? 'Start your shopping journey with MHA.'
                : tab === 'forgot'
                  ? 'Verify via Email, SMS, or WhatsApp OTP to set a new password.'
                  : 'Please login to your account'}
            </p>
          </div>

          {pendingGoogleProfile ? (
            <>
              <div className="auth-referral-box" style={{ marginBottom: '10px' }}>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#0f172a' }}>
                  Gmail Verified: {pendingGoogleProfile.email}
                </div>
                <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                  Name: {pendingGoogleProfile.name}
                </div>
              </div>
              <label>
                10-Digit Mobile Number
                <input
                  className="auth-pill-input"
                  type="tel"
                  value={googlePhone}
                  onChange={(e) => setGooglePhone(e.target.value)}
                  required
                  placeholder="+91 Mobile number"
                />
              </label>
              <div className="auth-referral-box">
                <div className="auth-referral-row">
                  <div className="auth-referral-head">
                    <span>🎁 Referral</span>
                    <small>Optional</small>
                  </div>
                  <input
                    className="auth-pill-input auth-referral-input"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter referral code"
                  />
                </div>
              </div>
              <button className="auth-submit-btn" type="submit" disabled={loading}>
                {loading ? 'Please wait…' : 'Complete Gmail Registration →'}
              </button>
              <p className="auth-switch-text">
                <button
                  type="button"
                  onClick={() => {
                    setPendingGoogleProfile(null);
                    setPendingGoogleToken('');
                    setError('');
                    setInfo('');
                  }}
                >
                  ← Cancel Google Sign-Up
                </button>
              </p>
            </>
          ) : tab === 'register' ? (
            <>
              <div className="auth-row-2">
                <label>
                  Full Name
                  <input
                    className="auth-pill-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    placeholder="Full name"
                  />
                </label>
                <label>
                  Mobile Number
                  <input
                    className="auth-pill-input"
                    type="tel"
                    value={phone}
                    disabled={otpVerified && verifyMethod !== 'email'}
                    onChange={(e) => {
                      setPhone(e.target.value);
                      if (verifyMethod !== 'email') {
                        setOtpSent(false);
                        setOtpVerified(false);
                      }
                    }}
                    required
                    placeholder="+91 Mobile number"
                  />
                </label>
              </div>

              <label>
                Email Address
                <input
                  className="auth-pill-input"
                  type="email"
                  value={email}
                  disabled={otpVerified && verifyMethod === 'email'}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (verifyMethod === 'email') {
                      setOtpSent(false);
                      setOtpVerified(false);
                    }
                  }}
                  required
                  placeholder="Enter email address"
                />
              </label>

              <div className="auth-row-2">
                <label>
                  Password
                  <input
                    className="auth-pill-input"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Min 8 chars (letters + numbers)"
                  />
                </label>
                <label>
                  Confirm Password
                  <input
                    className="auth-pill-input"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    minLength={8}
                    placeholder="Confirm password"
                  />
                </label>
              </div>

              <div className="auth-referral-box">
                <div className="auth-referral-row">
                  <div className="auth-referral-head">
                    <span>🎁 Referral</span>
                    <small>Optional</small>
                  </div>
                  <input
                    className="auth-pill-input auth-referral-input"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder="Enter referral code"
                  />
                </div>
                {referralStatus?.valid && (
                  <span className="auth-ref-ok">✓ Connected to {referralStatus.referrerName} ({referralStatus.referralCode})</span>
                )}
                {referralStatus && !referralStatus.valid && referralCode.trim().length >= 4 && (
                  <span className="auth-ref-warn">Referral code not found (leave blank if none)</span>
                )}
              </div>

              <div className="auth-verify-section">
                <div className="auth-verify-head">
                  <span>Choose verification method</span>
                  {otpVerified ? (
                    <span className="auth-verified-pill">✓ Verified</span>
                  ) : (
                    <button
                      type="button"
                      className="auth-send-otp-btn"
                      disabled={loading}
                      onClick={handleSendRegisterOtp}
                    >
                      {otpSent ? 'Resend OTP' : 'Send OTP'}
                    </button>
                  )}
                </div>

                <div className="auth-method-grid">
                  {VERIFY_METHODS.map((m) => {
                    const active = verifyMethod === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        disabled={otpVerified}
                        className={`auth-method-card ${active ? 'active' : ''}`}
                        onClick={() => {
                          setVerifyMethod(m.id);
                          setOtpSent(false);
                          setOtpCode('');
                          setError('');
                          setInfo('');
                        }}
                      >
                        <span className="auth-method-icon">{m.icon}</span>
                        <b>{m.label}</b>
                        <span className="auth-method-dot">{active ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>

                {otpSent && !otpVerified && (
                  <div className="auth-otp-inline">
                    <input
                      className="auth-pill-input"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      maxLength={6}
                      placeholder={`Enter 6-digit ${verifyMethod === 'email' ? 'Email' : verifyMethod === 'whatsapp' ? 'WhatsApp' : 'SMS'} OTP`}
                    />
                    <button
                      type="button"
                      className="auth-verify-btn"
                      disabled={loading}
                      onClick={handleVerifyRegisterOtp}
                    >
                      Verify OTP
                    </button>
                  </div>
                )}
              </div>

              <label className="auth-terms-row">
                <input
                  type="checkbox"
                  checked={agreedTerms}
                  onChange={(e) => setAgreedTerms(e.target.checked)}
                />
                <span>
                  I agree to the{' '}
                  <a href="/terms" target="_blank" rel="noreferrer" style={{ color: '#064896', fontWeight: 600 }}>Terms &amp; Conditions</a>
                  {' '}and{' '}
                  <a href="/privacy-policy" target="_blank" rel="noreferrer" style={{ color: '#064896', fontWeight: 600 }}>Privacy Policy</a>.
                </span>
              </label>

              <button className="auth-submit-btn" type="submit" disabled={loading}>
                {loading ? 'Please wait…' : otpVerified ? 'Create Account →' : otpSent ? 'Verify OTP above to Continue' : 'Send OTP & Create Account →'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '10px 0' }}>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Or Register via Gmail</span>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
              </div>

              <GoogleAuthButton
                text="signup_with"
                fallbackLabel="Register via Google / Gmail"
                onToken={handleGoogleToken}
                onError={(msg) => setError(msg)}
              />

              <p className="auth-switch-text">
                Already have an account?{' '}
                <button type="button" onClick={() => { setTab('login'); setError(''); setInfo(''); }}>
                  Sign In
                </button>
              </p>
            </>
          ) : tab === 'forgot' ? (
            <>
              <div className="auth-method-grid" style={{ marginBottom: '10px' }}>
                {VERIFY_METHODS.map((m) => {
                  const active = resetChannel === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      className={`auth-method-card ${active ? 'active' : ''}`}
                      onClick={() => { setResetChannel(m.id); setResetOtpSent(false); setError(''); setInfo(''); }}
                    >
                      <span className="auth-method-icon">{m.icon}</span>
                      <b>{m.label}</b>
                      <span className="auth-method-dot">{active ? '✓' : ''}</span>
                    </button>
                  );
                })}
              </div>

              <label>
                {resetChannel === 'email' ? 'Registered Email Address' : 'Registered 10-Digit Mobile Number'}
                <input
                  className="auth-pill-input"
                  value={resetTarget}
                  onChange={(e) => { setResetTarget(e.target.value); setResetOtpSent(false); }}
                  required
                  placeholder={resetChannel === 'email' ? 'you@gmail.com' : '+91 Mobile number'}
                />
              </label>

              {resetOtpSent && (
                <>
                  <label>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>6-Digit OTP</span>
                      <button type="button" className="auth-send-otp-btn" disabled={loading} onClick={handleSendResetOtp}>
                        Resend OTP
                      </button>
                    </div>
                    <input
                      className="auth-pill-input"
                      value={resetOtp}
                      onChange={(e) => setResetOtp(e.target.value)}
                      required
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                    />
                  </label>
                  <div className="auth-row-2">
                    <label>
                      New Password
                      <input
                        className="auth-pill-input"
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        required
                        minLength={8}
                        placeholder="Min 8 chars (A-Z + 0-9)"
                      />
                    </label>
                    <label>
                      Confirm Password
                      <input
                        className="auth-pill-input"
                        type="password"
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        required
                        minLength={8}
                        placeholder="Confirm new password"
                      />
                    </label>
                  </div>
                </>
              )}

              <button className="auth-submit-btn" type="submit" disabled={loading}>
                {loading ? 'Please wait…' : resetOtpSent ? 'Reset Password →' : 'Send Reset OTP →'}
              </button>

              <p className="auth-switch-text">
                Remembered your password?{' '}
                <button type="button" onClick={() => { setTab('login'); setError(''); setInfo(''); }}>
                  Back to Sign In
                </button>
              </p>
            </>
          ) : (
            <>
              <div className="auth-login-tabs">
                <button
                  type="button"
                  className={loginMode === 'otp' ? 'active' : ''}
                  onClick={() => { setLoginMode('otp'); setLoginOtpSent(false); setError(''); setInfo(''); }}
                >
                  Login via OTP
                </button>
                <button
                  type="button"
                  className={loginMode === 'password' ? 'active' : ''}
                  onClick={() => { setLoginMode('password'); setError(''); setInfo(''); }}
                >
                  Password Login
                </button>
              </div>

              {loginMode === 'otp' && (
                <div className="auth-method-grid" style={{ marginBottom: '12px' }}>
                  {VERIFY_METHODS.map((m) => {
                    const active = loginChannel === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        className={`auth-method-card ${active ? 'active' : ''}`}
                        onClick={() => { setLoginChannel(m.id); setLoginOtpSent(false); setError(''); setInfo(''); }}
                      >
                        <span className="auth-method-icon">{m.icon}</span>
                        <b>{m.label}</b>
                        <span className="auth-method-dot">{active ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <label>
                {loginMode === 'otp' && loginChannel !== 'email' ? '10-Digit Mobile Number' : 'Email or Mobile Number'}
                <input
                  className="auth-pill-input"
                  value={identifier}
                  onChange={(e) => {
                    const val = e.target.value;
                    setIdentifier(val);
                    setLoginOtpSent(false);
                    if (loginMode === 'otp') {
                      if (val.includes('@')) setLoginChannel('email');
                      else if (/^\+?[\d\s-]{8,}$/.test(val.trim()) && loginChannel === 'email') setLoginChannel('phone');
                    }
                  }}
                  required
                  placeholder={loginMode === 'otp' && loginChannel !== 'email' ? '+91 Mobile number' : 'you@gmail.com or 9876543210'}
                />
              </label>

              {loginMode === 'password' ? (
                <>
                  <label>
                    Password
                    <div className="auth-pass-wrap">
                      <input
                        className="auth-pill-input"
                        type={showPass ? 'text' : 'password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        required
                        placeholder="Password"
                      />
                      <button
                        type="button"
                        className="auth-eye-btn"
                        onClick={() => setShowPass((v) => !v)}
                        aria-label={showPass ? 'Hide password' : 'Show password'}
                      >
                        <EyeIcon open={showPass} />
                      </button>
                    </div>
                  </label>
                  <div style={{ textAlign: 'right', marginTop: '-4px' }}>
                    <button
                      type="button"
                      className="auth-home-link"
                      onClick={() => { setTab('forgot'); setError(''); setInfo(''); }}
                    >
                      Forgot Password?
                    </button>
                  </div>
                </>
              ) : (
                loginOtpSent && (
                  <label>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span>6-Digit OTP</span>
                      <button type="button" className="auth-send-otp-btn" disabled={loading} onClick={handleSendLoginOtp}>
                        Resend OTP
                      </button>
                    </div>
                    <input
                      className="auth-pill-input"
                      value={loginOtp}
                      onChange={(e) => setLoginOtp(e.target.value)}
                      required
                      maxLength={6}
                      placeholder="Enter 6-digit OTP"
                    />
                  </label>
                )
              )}

              <button className="auth-submit-btn" type="submit" disabled={loading}>
                {loading
                  ? 'Please wait…'
                  : loginMode === 'otp' && !loginOtpSent
                    ? `Send ${loginChannel === 'email' ? 'Email' : loginChannel === 'whatsapp' ? 'WhatsApp' : 'SMS'} OTP →`
                    : 'Sign In →'}
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', margin: '10px 0' }}>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
                <span style={{ fontSize: '12px', color: '#64748b', fontWeight: 600 }}>Or Login With</span>
                <span style={{ flex: 1, height: '1px', background: '#e2e8f0' }} />
              </div>

              <GoogleAuthButton
                text="continue_with"
                fallbackLabel="Continue with Google"
                onToken={handleGoogleToken}
                onError={(msg) => setError(msg)}
              />

              <p className="auth-switch-text">
                New to MHA?{' '}
                <button type="button" onClick={() => { setTab('register'); setError(''); setInfo(''); }}>
                  Create Account
                </button>
              </p>
            </>
          )}

          {info && <p className="auth-info-msg">{info}</p>}
          {error && <p className="auth-error-msg">{error}</p>}
        </form>
      </div>
    </section>
  );
}
