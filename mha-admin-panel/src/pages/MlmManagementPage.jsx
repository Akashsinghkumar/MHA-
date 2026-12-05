import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export default function MlmManagementPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/admin/mlm-overview');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load Unit & 25-Level Referral data.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const cfg = data?.config;
  const sum = data?.summary;

  return (
    <>
      <h2>Unit, Profit Sharing &amp; 25-Level Referral System</h2>
      <p className="subtitle">
        Track completed units ({inr(cfg?.unitValueInr || 5000)} = 1 Unit), {cfg?.profitSharePercent ?? 20}% profit share,
        25-level referral commissions, and sponsor benefits.
      </p>

      {error && <div className="err">{error}</div>}
      {loading && <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Loading Unit &amp; Referral overview…</p>}

      {data && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">Total Units Completed</div>
              <div className="v">{sum?.totalUnits ?? 0}</div>
            </div>
            <div className="kpi">
              <div className="l">25-Level Commissions</div>
              <div className="v">{inr(sum?.totalCommissions ?? 0)}</div>
            </div>
            <div className="kpi">
              <div className="l">Profit Sharing Distributed</div>
              <div className="v">{inr(sum?.totalProfitShared ?? 0)}</div>
            </div>
            <div className="kpi">
              <div className="l">Sponsor Benefits</div>
              <div className="v">{inr(sum?.totalSponsorBenefits ?? 0)}</div>
            </div>
          </div>

          <h3>25-Level Commission &amp; Unit Rules</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Tier / Level Range</th><th>Commission Rate</th><th>Rule Summary</th></tr>
              </thead>
              <tbody>
                {(cfg?.levelRates || []).map((lv, idx) => (
                  <tr key={idx}>
                    <td>
                      <b>
                        {lv.minLevel === lv.maxLevel
                          ? `Level ${lv.minLevel}`
                          : `Levels ${lv.minLevel} – ${lv.maxLevel}`}
                      </b>
                    </td>
                    <td><b>{lv.rate}%</b></td>
                    <td>Distributed automatically on qualifying order completion (Total 21% across 25 levels)</td>
                  </tr>
                ))}
                <tr>
                  <td><b>Sponsor Generations (1 / 2 / 3)</b></td>
                  <td><b>0.5% / 0.25% / 0.25%</b></td>
                  <td>Monthly Sponsor Benefit across 3 generations</td>
                </tr>
                <tr>
                  <td><b>Unit Threshold &amp; Profit Share</b></td>
                  <td><b>{inr(cfg?.unitValueInr || 5000)} / {cfg?.profitSharePercent ?? 20}%</b></td>
                  <td>Carry forward rolls over automatically; {cfg?.payoutDeductionPercent ?? 10}% deduction on payout</td>
                </tr>
              </tbody>
            </table>
          </div>

          <h3>Members Units &amp; Referral Network ({data.members?.length ?? 0})</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr>
                  <th>Member</th><th>Ref Code</th><th>Sponsor</th><th>Units</th>
                  <th>Carry Forward</th><th>Direct Referrals</th><th>Commissions Earned</th>
                </tr>
              </thead>
              <tbody>
                {(data.members || []).map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><br /><small style={{ color: '#64748b' }}>{m.phone}</small></td>
                    <td><code>{m.referralCode}</code></td>
                    <td>{m.referredBy ? `${m.referredBy.name} (${m.referredBy.referralCode})` : 'Direct'}</td>
                    <td><b>{m._count?.units ?? 0}</b></td>
                    <td>{inr(m.carryForward)}</td>
                    <td>{m._count?.referrals ?? 0}</td>
                    <td>{m._count?.commissionsEarned ?? 0} entries</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Recent 25-Level Commissions ({data.recentCommissions?.length ?? 0})</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead><tr><th>Date</th><th>Earner</th><th>From Member</th><th>Level</th><th>Amount</th></tr></thead>
              <tbody>
                {data.recentCommissions?.length ? data.recentCommissions.map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                    <td><b>{c.user?.name || '—'}</b> ({c.user?.referralCode || '—'})</td>
                    <td>{c.sourceUser?.name || '—'}</td>
                    <td><span className="badge">Level {c.level}</span></td>
                    <td><b>{inr(c.amount)}</b></td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No commissions recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <h3>Recent Profit Sharing Credits ({data.recentProfitShares?.length ?? 0})</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Member</th><th>Period / Type</th><th>Amount</th></tr></thead>
              <tbody>
                {data.recentProfitShares?.length ? data.recentProfitShares.map((p) => (
                  <tr key={p.id}>
                    <td>{new Date(p.createdAt).toLocaleDateString()}</td>
                    <td><b>{p.user?.name || '—'}</b> ({p.user?.referralCode || '—'})</td>
                    <td>{p.periodLabel || p.closingType || 'Monthly'}</td>
                    <td><b>{inr(p.amount)}</b></td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b' }}>No profit sharing credits yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
