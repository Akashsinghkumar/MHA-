import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiFetch, getAdminUser } from '../api.js';
import { hasAdminPermission } from '../permissions.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export default function DashboardPage() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const admin = getAdminUser();
  const canViewKyc = hasAdminPermission(admin, ['users', 'kyc']);

  useEffect(() => {
    apiFetch('/admin/dashboard')
      .then((d) => setData(d))
      .catch((e) => setError(e.message));
  }, []);

  if (error) return <div className="err">{error}</div>;
  if (!data?.stats) return <p>Loading dashboard…</p>;

  const { stats, pendingKycDocs = [], pendingKycUsers = [] } = data;

  return (
    <>
      <h2>Dashboard &amp; Reports</h2>
      <p className="subtitle">Live figures directly from MHA Backend Database.</p>
      <div className="kpis">
        <div className="kpi"><span>Total Members</span><strong>{stats.totalMembers}</strong></div>
        <div className="kpi"><span>Orders Today</span><strong>{stats.ordersToday}</strong></div>
        <div className="kpi"><span>Total Orders</span><strong>{stats.totalOrders}</strong></div>
        <div className="kpi"><span>Total Revenue</span><strong>{inr(stats.totalRevenue)}</strong></div>
        <div
          className="kpi"
          style={canViewKyc ? { cursor: 'pointer' } : undefined}
          onClick={() => canViewKyc && navigate('/users')}
        >
          <span>Pending KYC ({stats.pendingKycDocsCount ?? 0} submitted)</span>
          <strong>{stats.pendingKyc}</strong>
        </div>
        <div className="kpi"><span>Pending Payouts</span><strong>{stats.pendingPayouts}</strong></div>
        <div className="kpi"><span>Low Stock Items</span><strong>{stats.lowStockProducts}</strong></div>
      </div>

      {canViewKyc && (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
            <h3 style={{ margin: 0 }}>Pending KYC Overview ({pendingKycUsers.length})</h3>
            <button type="button" className="btn sm teal" onClick={() => navigate('/users')}>
              Go to KYC Approval →
            </button>
          </div>

          {pendingKycDocs.length > 0 && (
            <div className="table-wrap" style={{ marginBottom: '16px' }}>
              <table>
                <thead>
                  <tr><th>Submitted</th><th>Member</th><th>PAN / Aadhaar</th><th>Bank / IFSC</th><th>Status</th><th>Action</th></tr>
                </thead>
                <tbody>
                  {pendingKycDocs.map((k) => (
                    <tr key={k.id}>
                      <td>{new Date(k.submittedAt).toLocaleDateString()}</td>
                      <td><b>{k.user?.name || k.fullName}</b><br /><small style={{ color: 'var(--mut)' }}>{k.user?.phone || '—'}</small></td>
                      <td>{k.panNumber}<br /><small style={{ color: 'var(--mut)' }}>Aadhaar: ****{k.aadhaarLast4 || '—'}</small></td>
                      <td>{k.bankOrUpi}<br /><small style={{ color: 'var(--mut)' }}>IFSC: {k.ifscCode || '—'}</small></td>
                      <td><span className="badge">{k.status}</span></td>
                      <td>
                        <button type="button" className="btn sm teal" onClick={() => navigate('/users')}>
                          Review
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="table-wrap">
            <table>
              <thead>
                <tr><th>ID</th><th>Member Name</th><th>Phone</th><th>Email</th><th>KYC Status</th><th>Joined</th></tr>
              </thead>
              <tbody>
                {pendingKycUsers.length ? pendingKycUsers.map((u) => (
                  <tr key={u.id}>
                    <td>#{u.id}</td>
                    <td><b>{u.name}</b></td>
                    <td>{u.phone}</td>
                    <td>{u.email || '—'}</td>
                    <td><span className="badge">{u.kycStatus}</span></td>
                    <td>{new Date(u.createdAt).toLocaleDateString()}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>All members have completed KYC verification.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
