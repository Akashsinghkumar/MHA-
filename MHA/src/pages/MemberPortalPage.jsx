import React, { useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { apiFetch, getToken } from '../api.js';
import { inr, useStore } from '../context/StoreContext.jsx';

const SECTIONS = [
  ['/member', 'Member Area', '#1e9e5a'],
  ['/units', 'Unit & Profit Sharing', '#6b4fc9'],
  ['/referral', 'Referral Network', '#2b6cd9'],
  ['/sponsor', 'Sponsor Income', '#0d9488'],
  ['/incomes', 'Other Incomes', '#f08a1c'],
  ['/ledger', 'Financial Ledger & Settlement', '#d6457a'],
  ['/legal', 'Legal & Technical', '#376c9c'],
];

export default function MemberPortalPage({ section = 'member' }) {
  const { user, setUser, toast } = useStore();
  const navigate = useNavigate();
  const [orders, setOrders] = useState([]);
  const [units, setUnits] = useState(null);
  const [referralTree, setReferralTree] = useState(null);
  const [commissions, setCommissions] = useState([]);
  const [profitShare, setProfitShare] = useState([]);
  const [sponsorBenefits, setSponsorBenefits] = useState([]);
  const [salaryFunds, setSalaryFunds] = useState(null);
  const [ledger, setLedger] = useState(null);
  const [payouts, setPayouts] = useState([]);
  const [payoutAmt, setPayoutAmt] = useState(1000);
  const [pan, setPan] = useState('');
  const [aadhaarNumber, setAadhaarNumber] = useState('');
  const [bankOrUpi, setBankOrUpi] = useState('');
  const [ifscCode, setIfscCode] = useState('');
  const [ifscInfo, setIfscInfo] = useState(null);
  const [ifscError, setIfscError] = useState('');
  const [kycConsent, setKycConsent] = useState(false);
  const [kycStep, setKycStep] = useState(1);
  const [kycDocType, setKycDocType] = useState('PAN & Aadhaar Card');
  const [kycPayoutMode, setKycPayoutMode] = useState('bank');
  const [kycDocFile, setKycDocFile] = useState(null);
  const [kycBankProofFile, setKycBankProofFile] = useState(null);
  const [kycSubmitting, setKycSubmitting] = useState(false);

  async function loadMember() {
    if (!getToken()) return;
    try {
      const [oRes, uRes, rRes, cRes, psRes, sbRes, sfRes, lRes, pRes] = await Promise.all([
        apiFetch('/orders'),
        apiFetch('/member/units'),
        apiFetch('/member/referral-tree'),
        apiFetch('/member/commissions'),
        apiFetch('/member/profit-share'),
        apiFetch('/member/sponsor-benefits'),
        apiFetch('/member/salary-funds'),
        apiFetch('/member/ledger'),
        apiFetch('/member/payouts'),
      ]);
      setOrders(oRes.orders || []);
      setUnits(uRes);
      setReferralTree(rRes);
      setCommissions(cRes.commissions || []);
      setProfitShare(psRes.history || []);
      setSponsorBenefits(sbRes.benefits || []);
      setSalaryFunds(sfRes);
      setLedger(lRes);
      setPayouts(pRes.payouts || []);
    } catch {}
  }

  async function claimRewardTier(tierLabel, rewardName, action = 'Claimed') {
    try {
      await apiFetch('/member/rewards/claim', {
        method: 'POST',
        body: JSON.stringify({ tierLabel, rewardName, action }),
      });
      toast(`${rewardName} (${action}) submitted`);
      loadMember();
    } catch (err) {
      toast(err.message);
    }
  }

  useEffect(() => {
    loadMember();
    const timer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        loadMember();
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [user]);

  useEffect(() => {
    const clean = ifscCode.trim().toUpperCase();
    if (clean.length !== 11) {
      setIfscInfo(null);
      setIfscError('');
      return;
    }
    let active = true;
    apiFetch(`/member/verify-ifsc/${encodeURIComponent(clean)}`)
      .then((res) => {
        if (!active) return;
        setIfscInfo(res);
        setIfscError('');
      })
      .catch((err) => {
        if (!active) return;
        setIfscInfo(null);
        setIfscError(err.message || 'Invalid IFSC code');
      });
    return () => { active = false; };
  }, [ifscCode]);

  function goKycStep(targetStep) {
    if (targetStep === 2) {
      if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(pan.trim())) {
        toast('Please enter a valid 10-character PAN number (e.g. ABCDE1234F)');
        return;
      }
      if (!/^\d{12}$/.test(aadhaarNumber.trim())) {
        toast('Please enter a valid 12-digit Aadhaar number');
        return;
      }
    }
    if (targetStep === 3 && !kycDocFile) {
      toast('Please upload your PAN / ID proof document');
      return;
    }
    setKycStep(targetStep);
  }

  async function submitKyc(e) {
    e.preventDefault();
    if (!kycConsent) {
      toast('Please confirm the KYC declaration checkbox');
      return;
    }
    if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(pan.trim())) {
      toast('Please enter a valid 10-character PAN number');
      setKycStep(1);
      return;
    }
    if (!/^\d{12}$/.test(aadhaarNumber.trim())) {
      toast('Please enter a valid 12-digit Aadhaar number');
      setKycStep(1);
      return;
    }
    if (!kycDocFile) {
      toast('Please upload your PAN / ID proof document');
      setKycStep(2);
      return;
    }
    if (!bankOrUpi.trim()) {
      toast('Please enter your Bank Account Number or UPI ID');
      return;
    }
    if (kycPayoutMode === 'bank' && !bankOrUpi.includes('@') && ifscCode.trim().length !== 11) {
      toast('11-character IFSC Code is required for Bank Account');
      return;
    }
    setKycSubmitting(true);
    try {
      const fd = new FormData();
      fd.set('fullName', user?.name || 'Member');
      fd.set('panNumber', pan.trim().toUpperCase());
      fd.set('aadhaarNumber', aadhaarNumber.trim());
      fd.set('bankOrUpi', bankOrUpi.trim());
      if (ifscCode.trim()) fd.set('ifscCode', ifscCode.trim().toUpperCase());
      fd.set('document', kycDocFile);
      if (kycBankProofFile) fd.set('bankProof', kycBankProofFile);
      await apiFetch('/member/kyc', {
        method: 'POST',
        body: fd,
      });
      setUser((prev) => (prev ? { ...prev, kycStatus: 'Submitted' } : prev));
      setPan('');
      setAadhaarNumber('');
      setBankOrUpi('');
      setIfscCode('');
      setIfscInfo(null);
      setIfscError('');
      setKycDocFile(null);
      setKycBankProofFile(null);
      setKycConsent(false);
      setKycStep(1);
      toast('KYC verified & submitted for admin approval');
    } catch (err) {
      toast(err.message);
    } finally {
      setKycSubmitting(false);
    }
  }

  async function requestPayout() {
    try {
      await apiFetch('/member/payout', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(payoutAmt), bankOrUpi: user?.phone || 'UPI' }),
      });
      toast('Payout request submitted');
      loadMember();
    } catch (err) {
      toast(err.message);
    }
  }

  const activeSec = SECTIONS.find(([p]) => p === `/${section}`) || SECTIONS[0];

  if (!user || !getToken()) {
    return <Navigate to="/login" replace />;
  }

  return (
    <>
      <div id="hub">
        <div className="hubw">
          <aside className="sb" aria-label="Pages">
            <h3 style={{ background: activeSec[2] }}>{activeSec[1]}</h3>
            {SECTIONS.map(([path, label]) => (
              <button
                key={path}
                type="button"
                className={path === `/${section}` ? 'on' : ''}
                onClick={() => navigate(path)}
              >
                {label}
              </button>
            ))}
          </aside>

          <section className="ct">
            <h2 style={{ color: activeSec[2] }}>{activeSec[1]}</h2>
            {!user ? (
              <div className="pill">
                Please <button className="mb" type="button" onClick={() => navigate('/login')}>Sign In / Register</button> to view your live account data.
              </div>
            ) : (
              <>
                <div className="kp">
                  <div>Member<strong>{user.name}</strong></div>
                  <div>Referral Code<strong>{user.referralCode}</strong></div>
                  <div>KYC Status<strong>{user.kycStatus}</strong></div>
                  <div>Completed Units<strong>{units?.completedUnits ?? 0}</strong></div>
                  <div>Wallet Balance<strong>{inr(ledger?.walletBalance ?? 0)}</strong></div>
                </div>

                {section === 'member' && (
                  <>
                    <h3>My Purchases ({orders.length})</h3>
                    {orders.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Order</th><th>Amount</th><th>Payment</th><th>Status</th><th>Action</th></tr></thead>
                          <tbody>
                            {orders.map((o) => {
                              const trackMatch = String(o.statusNote || '').match(/Track:\s*(https?:\/\/[^\s|]+)/i);
                              const awbMatch = String(o.statusNote || '').match(/AWB:\s*([^|\s]+)/i);
                              return (
                              <tr key={o.id}>
                                <td>{o.orderNumber}</td>
                                <td>{inr(o.total)}</td>
                                <td>{o.paymentMethod} ({o.paymentStatus})</td>
                                <td>
                                  {o.status}
                                  {awbMatch && <div style={{ fontSize: '11px', color: 'var(--mut)' }}>AWB: {awbMatch[1]}</div>}
                                </td>
                                <td>
                                  {trackMatch && (
                                    <a
                                      href={trackMatch[1]}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="mb"
                                      style={{ display: 'inline-block', textDecoration: 'none', marginRight: '6px' }}
                                    >
                                      Track
                                    </a>
                                  )}
                                  {['Processing', 'Pending', 'Confirmed'].includes(o.status) && (
                                    <button
                                      type="button"
                                      className="mb o"
                                      onClick={async () => {
                                        if (!confirm(`Cancel order ${o.orderNumber}?`)) return;
                                        try {
                                          await apiFetch(`/orders/${o.id}/cancel`, { method: 'POST', body: JSON.stringify({ reason: 'Cancelled by customer' }) });
                                          toast('Order cancelled');
                                          loadMember();
                                        } catch (err) { toast(err.message); }
                                      }}
                                    >
                                      Cancel
                                    </button>
                                  )}
                                  {o.status === 'Delivered' && (
                                    <button
                                      type="button"
                                      className="mb o"
                                      onClick={async () => {
                                        const reason = prompt('Enter reason for return / refund:');
                                        if (!reason || reason.trim().length < 5) return;
                                        try {
                                          await apiFetch(`/orders/${o.id}/return`, { method: 'POST', body: JSON.stringify({ reason: reason.trim() }) });
                                          toast('Return request submitted');
                                          loadMember();
                                        } catch (err) { toast(err.message); }
                                      }}
                                    >
                                      Return / Refund
                                    </button>
                                  )}
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No orders placed yet.</p>}

                    <div className="kyc-card">
                      <div className="kyc-head">
                        <div className="kyc-head-title">
                          <div className="kyc-head-icon" aria-hidden="true">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                              <path d="m9 12 2 2 4-4" />
                            </svg>
                          </div>
                          <div>
                            <h3>KYC Verification</h3>
                            <p>Complete 3 quick steps to unlock instant payouts &amp; member benefits.</p>
                          </div>
                        </div>
                        <span className={`kyc-status-pill ${String(user.kycStatus || 'Pending').toLowerCase()}`}>
                          {user.kycStatus || 'Pending'}
                        </span>
                      </div>

                      <div className="kyc-body">
                        <div className="kyc-steps" role="tablist" aria-label="KYC Verification Steps">
                          {[
                            [1, 'Personal & ID'],
                            [2, 'ID Proof Upload'],
                            [3, 'Bank / UPI Details'],
                          ].map(([num, label]) => (
                            <button
                              key={num}
                              type="button"
                              role="tab"
                              aria-selected={kycStep === num}
                              className={`kyc-step-tab ${kycStep === num ? 'active' : ''} ${kycStep > num ? 'done' : ''}`}
                              onClick={() => {
                                if (num <= kycStep) setKycStep(num);
                                else goKycStep(num);
                              }}
                            >
                              <span className="kyc-step-num">{kycStep > num ? '✓' : num}</span>
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>

                        <form onSubmit={submitKyc}>
                          {kycStep === 1 && (
                            <>
                              <p style={{ margin: '0 0 14px', fontSize: '13.5px', color: 'var(--mut)' }}>
                                Step 1 of 3 — Enter your government-issued PAN &amp; Aadhaar details below.
                              </p>
                              <div className="kyc-field-grid">
                                <label className="kyc-label">
                                  Full Name
                                  <input className="kyc-input" value={user.name || ''} readOnly />
                                </label>
                                <label className="kyc-label">
                                  Phone / Email
                                  <input className="kyc-input" value={user.phone || user.email || ''} readOnly />
                                </label>
                                <label className="kyc-label">
                                  PAN Number (10 Characters)
                                  <input
                                    className="kyc-input"
                                    value={pan}
                                    onChange={(e) => setPan(e.target.value.toUpperCase())}
                                    maxLength={10}
                                    required
                                    placeholder="e.g. ABCDE1234F"
                                  />
                                </label>
                                <label className="kyc-label">
                                  Aadhaar Number (12 Digits)
                                  <input
                                    className="kyc-input"
                                    value={aadhaarNumber}
                                    onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                                    minLength={12}
                                    maxLength={12}
                                    required
                                    placeholder="Enter 12-digit Aadhaar number"
                                  />
                                </label>
                              </div>
                              <div className="kyc-actions" style={{ justifyContent: 'flex-end' }}>
                                <button type="button" className="kyc-btn-primary" onClick={() => goKycStep(2)}>
                                  Next →
                                </button>
                              </div>
                            </>
                          )}

                          {kycStep === 2 && (
                            <>
                              <p style={{ margin: '0 0 14px', fontSize: '13.5px', color: 'var(--mut)' }}>
                                Step 2 of 3 — Upload clear photos or PDFs of your ID &amp; Bank proof.
                              </p>
                              <label className="kyc-label" style={{ marginBottom: '14px' }}>
                                Document Type
                                <select
                                  className="kyc-input"
                                  value={kycDocType}
                                  onChange={(e) => setKycDocType(e.target.value)}
                                >
                                  <option value="PAN & Aadhaar Card">PAN &amp; Aadhaar Card (Recommended)</option>
                                  <option value="PAN Card">PAN Card</option>
                                  <option value="Aadhaar Card">Aadhaar Card</option>
                                </select>
                              </label>

                              <div className="kyc-upload-grid">
                                <label className={`kyc-upload-box ${kycDocFile ? 'has-file' : ''}`}>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    style={{ display: 'none' }}
                                    onChange={(e) => setKycDocFile(e.target.files?.[0] || null)}
                                  />
                                  <div className="kyc-upload-icon" aria-hidden="true">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <rect x="3" y="3" width="18" height="18" rx="3" />
                                      <circle cx="8.5" cy="8.5" r="1.5" />
                                      <path d="m21 15-5-5L5 21" />
                                    </svg>
                                  </div>
                                  <div className="kyc-upload-title">
                                    {kycDocFile ? '✓ ID Proof Selected' : 'PAN / ID Proof (Compulsory)'}
                                  </div>
                                  <div className="kyc-upload-sub">
                                    {kycDocFile ? kycDocFile.name : 'Tap to upload front side · JPG, PNG or PDF'}
                                  </div>
                                </label>

                                <label className={`kyc-upload-box ${kycBankProofFile ? 'has-file' : ''}`}>
                                  <input
                                    type="file"
                                    accept="image/*,.pdf"
                                    style={{ display: 'none' }}
                                    onChange={(e) => setKycBankProofFile(e.target.files?.[0] || null)}
                                  />
                                  <div className="kyc-upload-icon" aria-hidden="true">
                                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                                      <polyline points="14 2 14 8 20 8" />
                                      <line x1="12" y1="18" x2="12" y2="12" />
                                      <line x1="9" y1="15" x2="15" y2="15" />
                                    </svg>
                                  </div>
                                  <div className="kyc-upload-title">
                                    {kycBankProofFile ? '✓ Bank Proof Selected' : 'Cancelled Cheque / Passbook'}
                                  </div>
                                  <div className="kyc-upload-sub">
                                    {kycBankProofFile ? kycBankProofFile.name : 'Optional · Supports JPG, PNG and PDF'}
                                  </div>
                                </label>
                              </div>

                              <div className="kyc-actions">
                                <button type="button" className="kyc-btn-back" onClick={() => setKycStep(1)}>
                                  ← Back
                                </button>
                                <button type="button" className="kyc-btn-primary" onClick={() => goKycStep(3)}>
                                  Next →
                                </button>
                              </div>
                            </>
                          )}

                          {kycStep === 3 && (
                            <>
                              <p style={{ margin: '0 0 12px', fontSize: '13.5px', color: 'var(--mut)' }}>
                                Step 3 of 3 — Choose your payout method and verify bank / UPI details.
                              </p>

                              <div className="kyc-mode-pills">
                                <button
                                  type="button"
                                  className={`kyc-mode-pill ${kycPayoutMode === 'bank' ? 'active' : ''}`}
                                  onClick={() => setKycPayoutMode('bank')}
                                >
                                  <span>{kycPayoutMode === 'bank' ? '◉' : '○'}</span>
                                  <span>Bank Account</span>
                                </button>
                                <button
                                  type="button"
                                  className={`kyc-mode-pill ${kycPayoutMode === 'upi' ? 'active' : ''}`}
                                  onClick={() => setKycPayoutMode('upi')}
                                >
                                  <span>{kycPayoutMode === 'upi' ? '◉' : '○'}</span>
                                  <span>UPI ID</span>
                                </button>
                              </div>

                              <div className="kyc-field-grid">
                                <label className="kyc-label">
                                  {kycPayoutMode === 'upi' ? 'UPI ID' : 'Bank Account Number'}
                                  <input
                                    className="kyc-input"
                                    value={bankOrUpi}
                                    onChange={(e) => setBankOrUpi(e.target.value)}
                                    required
                                    placeholder={kycPayoutMode === 'upi' ? 'e.g. yourname@okicici' : 'Enter 9-18 digit Account Number'}
                                  />
                                </label>
                                <label className="kyc-label">
                                  IFSC Code {kycPayoutMode === 'upi' || bankOrUpi.includes('@') ? '(Optional for UPI)' : '(Required)'}
                                  <input
                                    className="kyc-input"
                                    value={ifscCode}
                                    onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                                    maxLength={11}
                                    required={kycPayoutMode === 'bank' && !bankOrUpi.includes('@')}
                                    placeholder="e.g. SBIN0001234"
                                  />
                                  {ifscInfo?.bank && (
                                    <small style={{ color: '#15803d', fontWeight: 700 }}>
                                      ✓ {ifscInfo.bank}{ifscInfo.branch ? ` — ${ifscInfo.branch}` : ''}
                                    </small>
                                  )}
                                  {ifscError && (
                                    <small style={{ color: '#dc2626', fontWeight: 700 }}>
                                      {ifscError}
                                    </small>
                                  )}
                                </label>
                              </div>

                              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '14px 0 4px', fontSize: '13.5px', cursor: 'pointer' }}>
                                <input
                                  type="checkbox"
                                  checked={kycConsent}
                                  onChange={(e) => setKycConsent(e.target.checked)}
                                  style={{ width: '17px', height: '17px', accentColor: 'var(--bl)' }}
                                />
                                <span>I confirm these documents are genuine and belong to me for KYC &amp; payout verification.</span>
                              </label>

                              <div className="kyc-actions">
                                <button type="button" className="kyc-btn-back" onClick={() => setKycStep(2)}>
                                  ← Back
                                </button>
                                <button type="submit" className="kyc-btn-primary" disabled={kycSubmitting}>
                                  {kycSubmitting ? 'Submitting…' : 'Submit KYC'}
                                </button>
                              </div>
                            </>
                          )}
                        </form>
                      </div>
                    </div>
                  </>
                )}

                {section === 'units' && (
                  <>
                    <div className="kp">
                      <div>Total Purchase<strong>{inr(units?.totalPurchase ?? 0)}</strong></div>
                      <div>Completed Units<strong>{units?.completedUnits ?? 0}</strong></div>
                      <div>Carry Forward<strong>{inr(units?.carryForward ?? 0)}</strong></div>
                    </div>

                    <h3>Completed Units ({units?.units?.length ?? 0})</h3>
                    {units?.units?.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Unit #</th><th>Threshold</th><th>Status</th><th>Completed On</th></tr></thead>
                          <tbody>
                            {units.units.map((u) => (
                              <tr key={u.id}>
                                <td>#{u.unitNumber}</td>
                                <td>{inr(u.maxCap || u.thresholdAmount || 5000)}</td>
                                <td>{u.status || 'Active'}</td>
                                <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>Complete ₹5,000 in qualifying purchases to unlock your first Unit (20% Profit Sharing).</p>}

                    <h3>Profit Sharing History ({profitShare.length})</h3>
                    {profitShare.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Period</th><th>Pool Share</th><th>Amount</th></tr></thead>
                          <tbody>
                            {profitShare.map((ps) => (
                              <tr key={ps.id}>
                                <td>{new Date(ps.createdAt).toLocaleDateString()}</td>
                                <td>{ps.periodLabel || ps.closingType || 'Monthly'}</td>
                                <td>{ps.unitsCount ? `${ps.unitsCount} units` : '—'}</td>
                                <td>{inr(ps.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No profit sharing payouts credited yet.</p>}
                  </>
                )}

                {section === 'referral' && (
                  <>
                    <div className="cb">
                      <h3>Your Referral Link</h3>
                      <p style={{ wordBreak: 'break-all' }}>
                        Share this link with friends:{' '}
                        <strong>{`${window.location.origin}/login?ref=${encodeURIComponent(referralTree?.referralCode || user.referralCode || '')}`}</strong>
                      </p>
                      <button
                        type="button"
                        className="mb"
                        onClick={() => {
                          const link = `${window.location.origin}/login?ref=${encodeURIComponent(referralTree?.referralCode || user.referralCode || '')}`;
                          navigator.clipboard?.writeText(link);
                          toast('Referral link copied');
                        }}
                      >
                        Copy Referral Link
                      </button>
                    </div>

                    <h3>Direct Referrals ({referralTree?.directReferrals?.length ?? 0})</h3>
                    {referralTree?.directReferrals?.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Name</th><th>Phone</th><th>Code</th><th>Joined</th></tr></thead>
                          <tbody>
                            {referralTree.directReferrals.map((r) => (
                              <tr key={r.id}>
                                <td>{r.name}</td>
                                <td>{r.phone}</td>
                                <td>{r.referralCode}</td>
                                <td>{new Date(r.createdAt).toLocaleDateString()}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No direct referrals yet.</p>}

                    <h3>Level Summary</h3>
                    {referralTree?.levelSummary?.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Level</th><th>Entries</th><th>Total Earned</th></tr></thead>
                          <tbody>
                            {referralTree.levelSummary.map((lv) => (
                              <tr key={lv.level}>
                                <td>Level {lv.level}</td>
                                <td>{lv._count?.id ?? 0}</td>
                                <td>{inr(lv._sum?.amount ?? 0)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No level commissions earned yet.</p>}

                    <h3>Commission History ({commissions.length})</h3>
                    {commissions.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>From</th><th>Level</th><th>Amount</th></tr></thead>
                          <tbody>
                            {commissions.map((c) => (
                              <tr key={c.id}>
                                <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                                <td>{c.sourceUser?.name || c.sourceUser?.referralCode || '—'}</td>
                                <td>L{c.level}</td>
                                <td>{inr(c.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No commissions recorded yet.</p>}
                  </>
                )}

                {section === 'sponsor' && (
                  <>
                    <h3>Sponsor Income ({sponsorBenefits.length})</h3>
                    {sponsorBenefits.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Description</th><th>Amount</th></tr></thead>
                          <tbody>
                            {sponsorBenefits.map((b) => (
                              <tr key={b.id}>
                                <td>{new Date(b.createdAt).toLocaleDateString()}</td>
                                <td>{b.benefitType || b.description || 'Sponsor Income'}</td>
                                <td>{inr(b.amount)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No sponsor income credited yet.</p>}
                  </>
                )}

                {section === 'incomes' && (
                  <>
                    <h3>Salary Income &amp; Rank Tracker ({salaryFunds?.salaryStatus?.month || 'Current Month'})</h3>
                    {salaryFunds?.salaryStatus ? (
                      <div className="kp">
                        <div>
                          Lifetime Rank
                          <strong>{salaryFunds.salaryStatus.lifetimeRank || 'Unranked'}</strong>
                        </div>
                        <div>
                          Monthly Salary
                          <strong>{inr(salaryFunds.salaryStatus.salaryAmount || 0)}</strong>
                        </div>
                        <div>
                          Monthly Self
                          <strong>
                            {inr(salaryFunds.salaryStatus.monthlySelf)} / {inr(salaryFunds.salaryStatus.requiredMonthlySelf)}
                          </strong>
                        </div>
                        <div>
                          Monthly Team
                          <strong>
                            {inr(salaryFunds.salaryStatus.monthlyTeam)} / {inr(salaryFunds.salaryStatus.requiredMonthlyTeam)}
                          </strong>
                        </div>
                        <div>
                          60:40 Ratio Check
                          <strong>
                            {salaryFunds.salaryStatus.lifetimeRatioQualified ? 'Qualified' : 'Not Qualified'}
                            {salaryFunds.salaryStatus.lifetimeTeamBusiness > 0 ? ` (${salaryFunds.salaryStatus.lifetimeRatioPercent}% top leg)` : ''}
                          </strong>
                        </div>
                        <div>
                          Salary Status
                          <strong>
                            {salaryFunds.salaryStatus.alreadyCreditedThisMonth
                              ? 'Credited'
                              : salaryFunds.salaryStatus.salaryQualified
                                ? 'Qualified'
                                : 'Not Qualified'}
                          </strong>
                        </div>
                      </div>
                    ) : null}

                    {salaryFunds?.salaryStatus?.nextRank && (
                      <div className="cb">
                        <p style={{ margin: 0 }}>
                          <strong>Next Rank Target:</strong> {salaryFunds.salaryStatus.nextRank.designation} ({salaryFunds.salaryStatus.nextRank.rankBusinessLabel} team business with 60:40 ratio → {inr(salaryFunds.salaryStatus.nextRank.salary)}/month).
                          {' '}Current Lifetime Team Business: <strong>{inr(salaryFunds.salaryStatus.lifetimeTeamBusiness)}</strong>.
                        </p>
                      </div>
                    )}

                    <h3>Salary Credit History ({salaryFunds?.salaryRanks?.length ?? 0})</h3>
                    {salaryFunds?.salaryRanks?.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Month</th><th>Designation</th><th>Self / Team</th><th>60:40</th><th>Salary</th><th>Status</th></tr></thead>
                          <tbody>
                            {salaryFunds.salaryRanks.map((sr) => (
                              <tr key={sr.id}>
                                <td>{sr.month}</td>
                                <td>{sr.designation}</td>
                                <td>{inr(sr.monthlySelf)} / {inr(sr.monthlyTeam)}</td>
                                <td>{sr.ratioQualified ? 'Qualified' : 'Not Qualified'}</td>
                                <td>{inr(sr.salaryAmount)}</td>
                                <td>{sr.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No salary credits recorded yet.</p>}

                    <h3>Travelling, Car &amp; House Funds (60:40 Ratio · Cumulative)</h3>
                    {salaryFunds?.fundStatus && (
                      <>
                        <div className="kp">
                          <div>
                            Travelling Fund (75L)
                            <strong>{salaryFunds.fundStatus.travellingQualified ? 'Qualified (0.25%)' : `${salaryFunds.fundStatus.tiers?.[0]?.progressPercent ?? 0}%`}</strong>
                          </div>
                          <div>
                            Car Fund (1 Cr)
                            <strong>{salaryFunds.fundStatus.carQualified ? 'Qualified (0.50%)' : `${salaryFunds.fundStatus.tiers?.[1]?.progressPercent ?? 0}%`}</strong>
                          </div>
                          <div>
                            House Fund (1.25 Cr)
                            <strong>{salaryFunds.fundStatus.houseQualified ? 'Qualified (0.75%)' : `${salaryFunds.fundStatus.tiers?.[2]?.progressPercent ?? 0}%`}</strong>
                          </div>
                          <div>
                            60:40 Ratio
                            <strong>{salaryFunds.fundStatus.ratioQualified ? 'Qualified' : 'Not Qualified'}</strong>
                          </div>
                        </div>
                        <div className="cb">
                          <p style={{ margin: 0 }}>
                            <strong>Team Business Progress:</strong> {inr(salaryFunds.fundStatus.lifetimeTeamBusiness)} | Active Fund CTO Share: <strong>{salaryFunds.fundStatus.activeCtoPercent.toFixed(2)}%</strong>
                          </p>
                        </div>
                      </>
                    )}
                    <div className="kp">
                      <div>Travelling Fund Earned<strong>{inr(salaryFunds?.fundProgress?.travellingFund ?? 0)}</strong></div>
                      <div>Car Fund Earned<strong>{inr(salaryFunds?.fundProgress?.carFund ?? 0)}</strong></div>
                      <div>House Fund Earned<strong>{inr(salaryFunds?.fundProgress?.houseFund ?? 0)}</strong></div>
                    </div>

                    <h3>Life Time Rewards (60:40 Basis)</h3>
                    {salaryFunds?.rewardStatus && (
                      <div className="cb">
                        <p style={{ margin: '0 0 8px' }}>
                          <strong>Current Reward Business:</strong> {inr(salaryFunds.rewardStatus.currentRewardBusiness)}
                          {' '}({salaryFunds.rewardStatus.ratioQualified ? '60:40 Qualified' : '60:40 Not Qualified'})
                          {salaryFunds.rewardStatus.resetAt ? ` · Counted since ${new Date(salaryFunds.rewardStatus.resetAt).toLocaleDateString()}` : ''}
                        </p>
                        {salaryFunds.rewardStatus.nextMilestone ? (
                          <>
                            <p style={{ margin: '0 0 10px' }}>
                              <strong>Next Milestone:</strong> {salaryFunds.rewardStatus.nextMilestone.tierLabel} → <strong>{salaryFunds.rewardStatus.nextMilestone.rewardName}</strong>
                              {' '}({salaryFunds.rewardStatus.nextMilestone.progressPercent}% reached)
                            </p>
                            {salaryFunds.rewardStatus.nextMilestone.eligible ? (
                              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  className="mb"
                                  onClick={() => claimRewardTier(
                                    salaryFunds.rewardStatus.nextMilestone.tierLabel,
                                    salaryFunds.rewardStatus.nextMilestone.rewardName,
                                    'Claim'
                                  )}
                                >
                                  Claim {salaryFunds.rewardStatus.nextMilestone.rewardName} (Reset to 0)
                                </button>
                                <button
                                  type="button"
                                  className="mb o"
                                  onClick={() => claimRewardTier(
                                    salaryFunds.rewardStatus.nextMilestone.tierLabel,
                                    salaryFunds.rewardStatus.nextMilestone.rewardName,
                                    'Skip'
                                  )}
                                >
                                  Skip (Eligible for Next Tier)
                                </button>
                              </div>
                            ) : (
                              <p style={{ margin: 0, fontSize: '13px', opacity: 0.8 }}>
                                Complete {salaryFunds.rewardStatus.nextMilestone.tierLabel} team business with 60:40 ratio to Claim (reset to 0) or Skip (move to next tier).
                              </p>
                            )}
                          </>
                        ) : (
                          <p style={{ margin: 0 }}>All 17 Life Time Reward tiers completed!</p>
                        )}
                      </div>
                    )}

                    {salaryFunds?.rewardClaims?.length > 0 && (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Milestone</th><th>Reward</th><th>Choice</th><th>Status</th></tr></thead>
                          <tbody>
                            {salaryFunds.rewardClaims.map((rc) => (
                              <tr key={rc.id}>
                                <td>{new Date(rc.createdAt).toLocaleDateString()}</td>
                                <td>{rc.tierLabel}</td>
                                <td>{rc.rewardName}</td>
                                <td>{rc.action}</td>
                                <td>{rc.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}

                {section === 'ledger' && (
                  <>
                    <h3>Financial Ledger ({ledger?.entries?.length ?? 0})</h3>
                    {ledger?.entries?.length ? (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Amount</th><th>Status</th></tr></thead>
                          <tbody>
                            {ledger.entries.map((e) => (
                              <tr key={e.id}>
                                <td>{new Date(e.createdAt).toLocaleDateString()}</td>
                                <td>{e.type}</td>
                                <td>{e.category || e.description || '—'}</td>
                                <td>{inr(e.amount)}</td>
                                <td>{e.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No ledger transactions yet.</p>}
                  </>
                )}

                {section === 'legal' && (
                  <div className="cb">
                    <h3>Legal, Compliance &amp; Technical Terms</h3>
                    <p><strong>1. Unit &amp; Carry Forward Rule:</strong> Qualifying purchases accumulate towards ₹5,000 units (20% Profit Sharing). Excess amounts carry forward automatically.</p>
                    <p><strong>2. KYC &amp; PAN Requirement:</strong> Valid PAN and Bank/UPI details are mandatory before payout approval.</p>
                    <p><strong>3. Payout Deductions:</strong> A standard 10% administrative/TDS deduction applies on payout requests; 90% net amount is settled via NEFT/UPI.</p>
                    <p><strong>4. Order Cancellation &amp; Reversal:</strong> Cancelled or returned orders automatically reverse associated unit progress and pending commissions.</p>
                  </div>
                )}

                {(section === 'member' || section === 'ledger') && (
                  <>
                    <div className="cb">
                      <h3>Request Payout</h3>
                      <label>Amount (₹)<input className="f" type="number" value={payoutAmt} onChange={(e) => setPayoutAmt(e.target.value)} /></label>
                      <p>10% deduction: {inr(payoutAmt * 0.1)} | Net NEFT: {inr(payoutAmt * 0.9)}</p>
                      <button className="mb" type="button" onClick={requestPayout}>Request payout</button>
                    </div>

                    {payouts.length > 0 && (
                      <div className="tw">
                        <table>
                          <thead><tr><th>Date</th><th>Requested</th><th>Net</th><th>Status</th></tr></thead>
                          <tbody>
                            {payouts.map((p) => (
                              <tr key={p.id}>
                                <td>{new Date(p.requestedAt).toLocaleDateString()}</td>
                                <td>{inr(p.requestedAmount)}</td>
                                <td>{inr(p.netAmount)}</td>
                                <td>{p.status}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
