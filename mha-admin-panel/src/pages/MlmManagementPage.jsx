import React, { useEffect, useState } from 'react';
import { apiFetch, getAdminUser } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

const SECTION_META = {
  units: {
    title: 'Units & Profit Sharing',
    subtitle: 'Track completed units (₹5,000 = 1 Unit), carry forward amounts, and 20% profit sharing.',
  },
  referral: {
    title: 'Level Income (Referral — 25 Levels)',
    subtitle: 'Daily closing referral purchases across 25 levels (21% total commission distribution).',
  },
  sponsor: {
    title: 'Sponsor Income (Monthly — 12 Months)',
    subtitle: 'Separate monthly closing sponsor benefit (Sponsor 1: 0.50%, Sponsor 2: 0.25%, Sponsor 3: 0.25%).',
  },
  salary: {
    title: 'Salary Income (17 Ranks — 60:40 Ratio)',
    subtitle: 'Lifetime rank designation with monthly Self/Team business condition and 60:40 leg ratio.',
  },
  funds: {
    title: 'Traveling & Funds (Travel / Car / House)',
    subtitle: 'Member-wise Travelling Fund, Car Fund, and House Fund progress.',
  },
  rewards: {
    title: 'Life Reward Claims',
    subtitle: 'Lifetime milestone reward claims (Take / Skip) and approval status.',
  },
};

export default function MlmManagementPage({ section = 'units' }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [closingBusy, setClosingBusy] = useState(false);
  const [selectedRewardMember, setSelectedRewardMember] = useState(null);
  const [unitDetail, setUnitDetail] = useState(null);
  const [unitDetailLoading, setUnitDetailLoading] = useState(false);
  const [unitDetailError, setUnitDetailError] = useState('');
  const admin = getAdminUser();
  const canFinance =
    admin?.role === 'SUPER_ADMIN' ||
    (admin?.permissions || []).includes('*') ||
    (admin?.permissions || []).includes('finance');

  async function load() {
    setLoading(true);
    setError('');
    try {
      const res = await apiFetch('/admin/mlm-overview');
      setData(res);
    } catch (err) {
      setError(err.message || 'Failed to load data.');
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

  async function runFundClosing() {
    setClosingBusy(true);
    setError('');
    setMsg('');
    try {
      const res = await apiFetch('/admin/fund-closing', { method: 'POST', body: JSON.stringify({}) });
      setMsg(
        `Fund CTO closing (${res.month}): Monthly CTO ${inr(res.monthlyCto)} → ${res.creditedUsers} members credited (${inr(res.totalDistributed)})`
      );
      load();
    } catch (err) {
      setError(err.message || 'Fund CTO closing failed.');
    } finally {
      setClosingBusy(false);
    }
  }

  async function openUnitDetail(memberId) {
    setUnitDetailLoading(true);
    setUnitDetailError('');
    setUnitDetail(null);
    try {
      const res = await apiFetch(`/admin/mlm-overview/member/${memberId}`);
      setUnitDetail(res);
    } catch (err) {
      setUnitDetailError(err.message || 'Failed to load unit details.');
    } finally {
      setUnitDetailLoading(false);
    }
  }

  async function updateRewardStatus(id, status) {
    setError('');
    setMsg('');
    try {
      await apiFetch(`/admin/rewards/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setMsg(`Reward claim #${id} marked as ${status}.`);
      load();
    } catch (err) {
      setError(err.message || 'Failed to update reward claim.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  const cfg = data?.config;
  const sum = data?.summary;
  const meta = SECTION_META[section] || SECTION_META.units;

  return (
    <>
      <h2>{meta.title}</h2>
      <p className="subtitle">{meta.subtitle}</p>

      {error && <div className="err">{error}</div>}
      {msg && <p style={{ color: 'var(--teal)', fontWeight: 700 }}>{msg}</p>}
      {loading && <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Loading data…</p>}

      {data && section === 'units' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">Total Units Completed</div>
              <div className="v">{sum?.totalUnits ?? 0}</div>
            </div>
            <div className="kpi">
              <div className="l">Unit Value</div>
              <div className="v">{inr(cfg?.unitValueInr || 5000)}</div>
            </div>
            <div className="kpi">
              <div className="l">Profit Share Rate</div>
              <div className="v">{cfg?.profitSharePercent ?? 20}%</div>
            </div>
            <div className="kpi">
              <div className="l">Profit Sharing Distributed</div>
              <div className="v">{inr(sum?.totalProfitShared ?? 0)}</div>
            </div>
          </div>

          <h3>Members Units &amp; Carry Forward ({data.members?.length ?? 0})</h3>
          {unitDetailError && <div className="err">{unitDetailError}</div>}
          {unitDetailLoading && <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Loading member unit calculation…</p>}

          {unitDetail && (
            <div className="card-box" style={{ borderColor: 'var(--teal)', marginBottom: '18px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                <div>
                  <h4 style={{ margin: 0, color: 'var(--teal)' }}>
                    Units &amp; Carry Forward Detail — {unitDetail.member?.name} ({unitDetail.member?.referralCode})
                  </h4>
                  <small style={{ color: '#64748b' }}>
                    {unitDetail.member?.phone} {unitDetail.member?.email ? `· ${unitDetail.member.email}` : ''}
                  </small>
                </div>
                <button type="button" className="btn sm ghost" onClick={() => setUnitDetail(null)}>
                  Close
                </button>
              </div>

              <div style={{ padding: '10px 12px', borderRadius: '8px', background: '#f8fafc', border: '1px solid #e2e8f0', marginBottom: '12px', fontSize: '13px', lineHeight: 1.55 }}>
                <strong>Calculation Rule:</strong> Every <strong>{inr(unitDetail.unitValueInr || 5000)}</strong> of paid shopping equals <strong>1 Unit</strong>.
                On each paid order: <code>Combined = Previous Carry Forward + Order Total</code> → <code>Units = floor(Combined / {inr(unitDetail.unitValueInr || 5000)})</code> and <code>New Carry Forward = Combined % {inr(unitDetail.unitValueInr || 5000)}</code>.
                Carry forward automatically adds to the member&apos;s next paid order until it reaches {inr(unitDetail.unitValueInr || 5000)}.
              </div>

              <div className="kpis" style={{ marginBottom: '14px' }}>
                <div className="kpi">
                  <div className="l">Total Paid Shopping</div>
                  <div className="v">{inr(unitDetail.member?.totalPaidShopping ?? 0)}</div>
                </div>
                <div className="kpi">
                  <div className="l">Total Units</div>
                  <div className="v">{unitDetail.member?.totalUnits ?? 0}</div>
                </div>
                <div className="kpi">
                  <div className="l">Current Carry Forward</div>
                  <div className="v">{inr(unitDetail.member?.carryForward ?? 0)}</div>
                </div>
                <div className="kpi">
                  <div className="l">Needed for Next Unit</div>
                  <div className="v">{inr(unitDetail.member?.remainingForNextUnit ?? 5000)}</div>
                </div>
              </div>

              <h4 style={{ margin: '0 0 8px' }}>Order-by-Order Calculation ({unitDetail.orderTimeline?.length ?? 0})</h4>
              <div className="table-wrap" style={{ marginBottom: '14px' }}>
                <table>
                  <thead>
                    <tr>
                      <th>Order</th>
                      <th>Date</th>
                      <th>Order Amount</th>
                      <th>Prev Carry Forward</th>
                      <th>Combined Pool</th>
                      <th>Units Added</th>
                      <th>New Carry Forward</th>
                    </tr>
                  </thead>
                  <tbody>
                    {unitDetail.orderTimeline?.length ? unitDetail.orderTimeline.map((o) => (
                      <tr key={o.id}>
                        <td><code>{o.orderNumber}</code></td>
                        <td>{new Date(o.createdAt).toLocaleDateString()}</td>
                        <td><b>{inr(o.orderTotal)}</b></td>
                        <td>{inr(o.previousCarryForward)}</td>
                        <td>{inr(o.combinedAmount)}</td>
                        <td><b>+{o.unitsAwarded}</b></td>
                        <td><b>{inr(o.newCarryForward)}</b></td>
                      </tr>
                    )) : (
                      <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No paid orders yet for this member.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <h4 style={{ margin: '0 0 8px' }}>Units Issued ({unitDetail.units?.length ?? 0})</h4>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr><th>Unit #</th><th>Created Date</th><th>Earned</th><th>Max Cap</th><th>Status</th></tr>
                  </thead>
                  <tbody>
                    {unitDetail.units?.length ? unitDetail.units.map((u) => (
                      <tr key={u.id}>
                        <td><b>Unit #{u.unitNumber}</b></td>
                        <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                        <td>{inr(u.totalPaid)}</td>
                        <td>{inr(u.maxCap)}</td>
                        <td><span className="badge">{u.isCompleted ? 'Completed' : 'Active'}</span></td>
                      </tr>
                    )) : (
                      <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No units issued yet.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Member</th><th>Ref Code</th><th>Units</th><th>Carry Forward</th><th>Action</th></tr>
              </thead>
              <tbody>
                {(data.members || []).map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><br /><small style={{ color: '#64748b' }}>{m.phone}</small></td>
                    <td><code>{m.referralCode}</code></td>
                    <td><b>{m._count?.units ?? 0}</b></td>
                    <td>{inr(m.carryForward)}</td>
                    <td>
                      <button
                        type="button"
                        className="btn sm teal"
                        onClick={() => openUnitDetail(m.id)}
                      >
                        View Detail
                      </button>
                    </td>
                  </tr>
                ))}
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

      {data && section === 'referral' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">25-Level Commissions Total</div>
              <div className="v">{inr(sum?.totalCommissions ?? 0)}</div>
            </div>
            <div className="kpi">
              <div className="l">Commission Entries</div>
              <div className="v">{sum?.totalCommissionEntries ?? 0}</div>
            </div>
            <div className="kpi">
              <div className="l">Total Distribution</div>
              <div className="v">21% (25 Levels)</div>
            </div>
          </div>

          <h3>25-Level Commission Structure (Every-Day Closing)</h3>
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

          <h3>Member Referral Network ({data.members?.length ?? 0})</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead><tr><th>Member</th><th>Ref Code</th><th>Referred By</th><th>Direct Referrals</th><th>Commissions Earned</th></tr></thead>
              <tbody>
                {(data.members || []).map((m) => (
                  <tr key={m.id}>
                    <td><b>{m.name}</b><br /><small style={{ color: '#64748b' }}>{m.phone}</small></td>
                    <td><code>{m.referralCode}</code></td>
                    <td>{m.referredBy ? `${m.referredBy.name} (${m.referredBy.referralCode})` : 'Direct'}</td>
                    <td>{m._count?.referrals ?? 0}</td>
                    <td>{m._count?.commissionsEarned ?? 0} entries</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Recent 25-Level Commissions ({data.recentCommissions?.length ?? 0})</h3>
          <div className="table-wrap">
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
        </>
      )}

      {data && section === 'sponsor' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">Total Sponsor Income</div>
              <div className="v">{inr(sum?.totalSponsorBenefits ?? 0)}</div>
            </div>
            <div className="kpi">
              <div className="l">Benefit Duration</div>
              <div className="v">12 Months</div>
            </div>
            <div className="kpi">
              <div className="l">Closing Cycle</div>
              <div className="v">Monthly</div>
            </div>
          </div>

          <h3>Sponsor Income Tiers (Monthly Closing — 12 Months)</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Sponsor</th><th>Income %</th><th>Details</th></tr>
              </thead>
              <tbody>
                <tr><td><b>Sponsor 1</b></td><td><b>0.50%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
                <tr><td><b>Sponsor 2</b></td><td><b>0.25%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
                <tr><td><b>Sponsor 3</b></td><td><b>0.25%</b></td><td>Monthly closing, 12-month benefit tracking</td></tr>
              </tbody>
            </table>
          </div>

          <h3>Recent Sponsor Income Credits ({data.recentSponsorBenefits?.length ?? 0})</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Date</th><th>Member</th><th>Type / Month</th><th>Amount</th></tr></thead>
              <tbody>
                {data.recentSponsorBenefits?.length ? data.recentSponsorBenefits.map((b) => (
                  <tr key={b.id}>
                    <td>{new Date(b.createdAt).toLocaleDateString()}</td>
                    <td><b>{b.user?.name || '—'}</b> ({b.user?.referralCode || '—'})</td>
                    <td>{b.benefitType || b.month || 'Sponsor Benefit'}</td>
                    <td><b>{inr(b.amount)}</b></td>
                  </tr>
                )) : (
                  <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b' }}>No sponsor income credited yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {data && section === 'salary' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">Total Salary Credited</div>
              <div className="v">{inr(sum?.totalSalaryCredited ?? 0)}</div>
            </div>
            <div className="kpi">
              <div className="l">Total Rank Tiers</div>
              <div className="v">{cfg?.salaryRankTable?.length ?? 17} Ranks</div>
            </div>
            <div className="kpi">
              <div className="l">Leg Ratio Rule</div>
              <div className="v">60:40</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
            <h3 style={{ margin: 0 }}>17-Rank Salary Income Table (Lifetime Designation)</h3>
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

      {data && section === 'funds' && (
        <>
          <div className="kpis">
            <div className="kpi">
              <div className="l">Members With Fund Progress</div>
              <div className="v">{data.fundProgressList?.length ?? 0}</div>
            </div>
            <div className="kpi">
              <div className="l">Total Travelling Fund</div>
              <div className="v">{inr((data.fundProgressList || []).reduce((s, f) => s + Number(f.travellingFund || 0), 0))}</div>
            </div>
            <div className="kpi">
              <div className="l">Total Car Fund</div>
              <div className="v">{inr((data.fundProgressList || []).reduce((s, f) => s + Number(f.carFund || 0), 0))}</div>
            </div>
            <div className="kpi">
              <div className="l">Total House Fund</div>
              <div className="v">{inr((data.fundProgressList || []).reduce((s, f) => s + Number(f.houseFund || 0), 0))}</div>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
            <h3 style={{ margin: 0 }}>Travelling, Car &amp; House Fund Rules (0.25% CTO Each · 60:40 Ratio)</h3>
            {canFinance && (
              <button type="button" className="btn teal" disabled={closingBusy} onClick={runFundClosing}>
                {closingBusy ? 'Running Closing…' : 'Run Monthly CTO Fund Closing'}
              </button>
            )}
          </div>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Fund</th><th>Qualifying Business (60:40 Ratio)</th><th>Receives CTO From</th><th>Total CTO</th></tr>
              </thead>
              <tbody>
                {(cfg?.fundTiers || []).map((ft) => (
                  <tr key={ft.key}>
                    <td><b>{ft.name}</b></td>
                    <td><b>{ft.businessLabel}</b> ({inr(ft.businessRequired)})</td>
                    <td>{ft.receivesFrom}</td>
                    <td><b>{ft.cumulativeCtoPercent.toFixed(2)}%</b></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3>Member Fund Progress ({data.fundProgressList?.length ?? 0})</h3>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Member</th><th>Total Business</th><th>Travelling Fund</th><th>Car Fund</th><th>House Fund</th></tr></thead>
              <tbody>
                {data.fundProgressList?.length ? data.fundProgressList.map((f) => (
                  <tr key={f.id}>
                    <td><b>{f.user?.name || '—'}</b> ({f.user?.referralCode || '—'})</td>
                    <td>{inr(f.totalBusiness)}</td>
                    <td><b>{inr(f.travellingFund)}</b></td>
                    <td><b>{inr(f.carFund)}</b></td>
                    <td><b>{inr(f.houseFund)}</b></td>
                  </tr>
                )) : (
                  <tr><td colSpan={5} style={{ textAlign: 'center', color: '#64748b' }}>No fund progress recorded yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      {data && section === 'rewards' && (() => {
        const claims = data.rewardClaims || [];
        const groupedMap = new Map();
        for (const c of claims) {
          const uid = c.userId || c.user?.referralCode || c.id;
          if (!groupedMap.has(uid)) {
            groupedMap.set(uid, {
              userId: uid,
              user: c.user,
              claims: [],
              latest: c,
            });
          }
          groupedMap.get(uid).claims.push(c);
        }
        const memberRows = Array.from(groupedMap.values());
        const activeDetail = selectedRewardMember
          ? memberRows.find((m) => m.userId === selectedRewardMember.userId) || null
          : null;

        return (
          <>
            <div className="kpis">
              <div className="kpi">
                <div className="l">Members With Rewards</div>
                <div className="v">{memberRows.length}</div>
              </div>
              <div className="kpi">
                <div className="l">Total Claims</div>
                <div className="v">{claims.length}</div>
              </div>
              <div className="kpi">
                <div className="l">Reward Milestones</div>
                <div className="v">{cfg?.lifeTimeRewards?.length ?? 17} Tiers</div>
              </div>
              <div className="kpi">
                <div className="l">Rule</div>
                <div className="v">60:40 (Take / Skip)</div>
              </div>
            </div>

            <h3>17-Tier Life Time Rewards Plan (Take = Reset to 0 · Skip = Continue)</h3>
            <div className="table-wrap" style={{ marginBottom: '18px' }}>
              <table>
                <thead><tr><th>Team Business (60:40)</th><th>Reward</th><th>Amount</th></tr></thead>
                <tbody>
                  {(cfg?.lifeTimeRewards || []).map((rw, idx) => (
                    <tr key={idx}>
                      <td><b>{rw.tierLabel}</b></td>
                      <td><b>{rw.rewardName}</b></td>
                      <td>{inr(rw.businessRequired)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeDetail && (
              <div className="card-box" style={{ borderColor: 'var(--teal)', marginBottom: '18px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                  <h4 style={{ margin: 0, color: 'var(--teal)' }}>
                    Reward History — {activeDetail.user?.name || 'Member'} ({activeDetail.user?.referralCode || '—'})
                  </h4>
                  <button type="button" className="btn sm ghost" onClick={() => setSelectedRewardMember(null)}>
                    Close
                  </button>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Date</th><th>Tier</th><th>Reward Name</th><th>Choice</th><th>Status</th><th>Action</th></tr></thead>
                    <tbody>
                      {activeDetail.claims.map((r) => (
                        <tr key={r.id}>
                          <td>{new Date(r.createdAt).toLocaleString()}</td>
                          <td><b>{r.tierLabel}</b></td>
                          <td><b>{r.rewardName}</b></td>
                          <td>{r.action === 'Take' || r.action === 'Claim' ? `${r.action} (Reset to 0)` : r.action === 'Skip' ? 'Skip (Next Tier)' : r.action}</td>
                          <td><span className="badge">{r.status}</span></td>
                          <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                            {canFinance && r.action !== 'Skip' && r.status !== 'Delivered' && (
                              <>
                                {r.status !== 'Approved' && (
                                  <button type="button" className="btn sm teal" onClick={() => updateRewardStatus(r.id, 'Approved')}>Approve</button>
                                )}
                                <button type="button" className="btn sm" onClick={() => updateRewardStatus(r.id, 'Delivered')}>Mark Delivered</button>
                                {r.status !== 'Rejected' && (
                                  <button type="button" className="btn sm danger" onClick={() => updateRewardStatus(r.id, 'Rejected')}>Reject</button>
                                )}
                              </>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <h3>Member Life Rewards ({memberRows.length})</h3>
            <div className="table-wrap">
              <table>
                <thead><tr><th>Date</th><th>Member</th><th>Current Tier</th><th>Reward Name</th><th>Tiers Covered</th><th>Status</th><th>Action</th></tr></thead>
                <tbody>
                  {memberRows.length ? memberRows.map((m) => (
                    <tr key={m.userId}>
                      <td>{new Date(m.latest.createdAt).toLocaleDateString()}</td>
                      <td><b>{m.user?.name || '—'}</b> ({m.user?.referralCode || '—'})</td>
                      <td><b>{m.latest.tierLabel}</b></td>
                      <td><b>{m.latest.rewardName}</b></td>
                      <td>{m.claims.length} {m.claims.length === 1 ? 'tier' : 'tiers'}</td>
                      <td><span className="badge">{m.latest.status}</span></td>
                      <td>
                        <button
                          type="button"
                          className="btn sm teal"
                          onClick={() => setSelectedRewardMember(m)}
                        >
                          View ({m.claims.length})
                        </button>
                      </td>
                    </tr>
                  )) : (
                    <tr><td colSpan={7} style={{ textAlign: 'center', color: '#64748b' }}>No life reward claims recorded yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        );
      })()}
    </>
  );
}
