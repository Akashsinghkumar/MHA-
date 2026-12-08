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

  async function submitKyc(e) {
    e.preventDefault();
    if (!kycConsent) {
      toast('Please confirm the KYC declaration checkbox');
      return;
    }
    if (!/^\d{12}$/.test(aadhaarNumber.trim())) {
      toast('Please enter a valid 12-digit Aadhaar number');
      return;
    }
    if (!bankOrUpi.includes('@') && ifscCode.trim().length !== 11) {
      toast('11-character IFSC Code is required for Bank Account');
      return;
    }
    try {
      const fd = new FormData(e.target);
      fd.set('fullName', user?.name || 'Member');
      fd.set('panNumber', pan.trim().toUpperCase());
      fd.set('aadhaarNumber', aadhaarNumber.trim());
      fd.set('bankOrUpi', bankOrUpi.trim());
      if (ifscCode.trim()) fd.set('ifscCode', ifscCode.trim().toUpperCase());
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
      e.target.reset();
      toast('KYC verified & submitted for admin approval');
    } catch (err) {
      toast(err.message);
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
                            {orders.map((o) => (
                              <tr key={o.id}>
                                <td>{o.orderNumber}</td>
                                <td>{inr(o.total)}</td>
                                <td>{o.paymentMethod} ({o.paymentStatus})</td>
                                <td>{o.status}</td>
                                <td>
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
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : <p>No orders placed yet.</p>}

                    <div className="cb">
                      <h3>KYC Verification</h3>
                      <form onSubmit={submitKyc}>
                        <label>PAN Number (10 chars)
                          <input className="f" value={pan} onChange={(e) => setPan(e.target.value.toUpperCase())} maxLength={10} required placeholder="e.g. ABCDE1234F" />
                        </label>
                        <label>Aadhaar Number (12 Digits, Compulsory)
                          <input
                            className="f"
                            value={aadhaarNumber}
                            onChange={(e) => setAadhaarNumber(e.target.value.replace(/\D/g, '').slice(0, 12))}
                            minLength={12}
                            maxLength={12}
                            required
                            placeholder="Enter 12-digit Aadhaar number"
                          />
                        </label>
                        <label>Bank Account Number or UPI ID
                          <input className="f" value={bankOrUpi} onChange={(e) => setBankOrUpi(e.target.value)} required placeholder="9-18 digit Account no. or name@upi" />
                        </label>
                        <label>IFSC Code {bankOrUpi.includes('@') ? '(Optional for UPI)' : '(Required for Bank Account)'}
                          <input
                            className="f"
                            value={ifscCode}
                            onChange={(e) => setIfscCode(e.target.value.toUpperCase())}
                            maxLength={11}
                            required={!bankOrUpi.includes('@')}
                            placeholder="e.g. SBIN0001234"
                          />
                          {ifscInfo?.bank && (
                            <small style={{ color: '#15803d', fontWeight: 600, display: 'block', marginTop: '4px' }}>
                              ✓ {ifscInfo.bank}{ifscInfo.branch ? ` — ${ifscInfo.branch}` : ''}
                            </small>
                          )}
                          {ifscError && (
                            <small style={{ color: '#dc2626', fontWeight: 600, display: 'block', marginTop: '4px' }}>
                              {ifscError}
                            </small>
                          )}
                        </label>
                        <label>Upload PAN / ID Proof (JPG, PNG, PDF)
                          <input className="f" name="document" type="file" accept="image/*,.pdf" required />
                        </label>
                        <label>Upload Cancelled Cheque / Passbook (Optional)
                          <input className="f" name="bankProof" type="file" accept="image/*,.pdf" />
                        </label>
                        <label style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: '10px 0' }}>
                          <input type="checkbox" checked={kycConsent} onChange={(e) => setKycConsent(e.target.checked)} style={{ width: '16px', height: '16px' }} />
                          <span>I confirm these documents are genuine and belong to me for KYC &amp; payout verification.</span>
                        </label>
                        <button className="mb" type="submit">Submit KYC</button>
                      </form>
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
