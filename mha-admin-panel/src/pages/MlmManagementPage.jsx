import React, { useEffect, useState } from 'react';
import { apiFetch, getAdminUser } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export default function MlmManagementPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [closingBusy, setClosingBusy] = useState(false);
  const admin = getAdminUser();
  const canFinance = admin?.role === 'SUPER_ADMIN' || (admin?.permissions || []).includes('*') || (admin?.permissions || []).includes('finance');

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

  async function runSalaryClosing() {
    setClosingBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await apiFetch('/admin/salary-closing', { method: 'POST', body: JSON.stringify({}) });
      setMsg(`Salary closing (${res.month}): ${res.creditedCount} members credited (${inr(res.totalCredited)})`);
      load();
    } catch (err) {
      setError(err.message || 'Salary closing failed.');
    } finally {
      setClosingBusy(false);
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
      {msg && <p style={{ color: 'var(--teal)', fontWeight: 700 }}>{msg}</p>}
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
            <div className="kpi">
              <div className="l">Salary Credited</div>
              <div className="v">{inr(sum?.totalSalaryCredited ?? 0)}</div>
            </div>
          </div>

          <h3>1. Level Income (Referral — Every-Day Closing, 25 Levels = 21%)</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Level</th><th>Income %</th><th>Example on ₹10,000 Purchase</th></tr>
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
                    <td>{inr(10000 * (lv.rate / 100))} each</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>2. Sponsor Income (Monthly Closing — 12 Months Benefit)</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Sponsor Tier</th><th>Income %</th><th>Rule Summary</th></tr>
              </thead>
              <tbody>
                <tr><td><b>Sponsor 1</b></td><td><b>0.50%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
                <tr><td><b>Sponsor 2</b></td><td><b>0.25%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
                <tr><td><b>Sponsor 3</b></td><td><b>0.25%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
                <tr>
                  <td><b>Unit &amp; Profit Share</b></td>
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
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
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

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
            <h3 style={{ margin: 0 }}>3. Salary Income: 17-Rank Table (60:40 Team Ratio)</h3>
            {canFinance && (
              <button type="button" className="btn teal" disabled={closingBusy} onClick={runSalaryClosing}>
                {closingBusy ? 'Running Closing…' : 'Run Monthly Salary Closing'}
              </button>
            )}
          </div>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Rank Business</th><th>Designation</th><th>Monthly Salary</th><th>Monthly Self</th><th>Monthly Team</th></tr>
              </thead>
              <tbody>
                {(cfg?.salaryRankTable || []).map((sr, idx) => (
                  <tr key={idx}>
                    <td><b>{sr.rankBusinessLabel}</b></td>
                    <td><b>{sr.designation}</b></td>
                    <td><b>{inr(sr.salary)}</b></td>
                    <td>{inr(sr.monthlySelf)}</td>
                    <td>{inr(sr.monthlyTeam)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Recent Salary Income Credits ({data.recentSalaryRanks?.length ?? 0})</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Month</th><th>Member</th><th>Designation</th><th>Self / Team</th><th>60:40 Ratio</th><th>Salary</th><th>Status</th></tr></thead>
              <tbody>
                {data.recentSalaryRanks?.length ? data.recentSalaryRanks.map((sr) => (
                  <tr key={sr.id}>
                    <td>{sr.month}</td>
                    <td><b>{sr.user?.name || '—'}</b> ({sr.user?.referralCode || '—'})</td>
                    <td><b>{sr.designation}</b></td>
                    <td>{inr(sr.monthlySelf)} / {inr(sr.monthlyTeam)}</td>
                    <td>{sr.ratioQualified ? 'Qualified' : 'Not Qualified'}</td>
                    <td><b>{inr(sr.salaryAmount)}</b></td>
                    <td><span className="badge">{sr.status}</span></td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No salary credits processed yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
