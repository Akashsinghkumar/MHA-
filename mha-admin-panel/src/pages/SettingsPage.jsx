import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiFetch, getAdminUser, setAdminUser } from '../api.js';
import { hasAdminPermission } from '../permissions.js';

const PERMISSION_OPTIONS = [
  ['products', 'Products'],
  ['categories', 'Categories'],
  ['orders', 'Orders'],
  ['users', 'Members / Users'],
  ['kyc', 'KYC Approval'],
  ['offers', 'Offers'],
  ['gallery', 'Gallery'],
  ['support', 'Support'],
  ['finance', 'Payouts & Closing'],
  ['settings', 'Store Settings'],
  ['logs', 'Activity Logs'],
];

const ROLE_DEFAULT_PERMS = {
  SUPER_ADMIN: ['*'],
  MANAGER: ['products', 'categories', 'orders', 'users', 'kyc', 'offers', 'gallery', 'support', 'logs'],
  SUPPORT_STAFF: ['orders', 'users', 'kyc', 'support'],
  FINANCE: ['orders', 'users', 'kyc', 'finance', 'logs'],
};

function maskEmail(email) {
  const str = String(email || '');
  const [local, domain] = str.split('@');
  if (!domain) return '••••••••';
  return `${local.slice(0, 2)}••••••@${domain}`;
}

function EyeToggleIcon({ open }) {
  return open ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-6.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

export default function SettingsPage() {
  const [searchParams] = useSearchParams();
  const isDefaultSetup = searchParams.get('setup') === '1';
  const currentAdmin = getAdminUser();
  const isSuperAdmin = currentAdmin?.role === 'SUPER_ADMIN';
  const canSettings = hasAdminPermission(currentAdmin, ['settings']);
  const canLogs = hasAdminPermission(currentAdmin, ['logs']);

  const [profileForm, setProfileForm] = useState({
    username: currentAdmin?.username || '',
    email: currentAdmin?.email || '',
  });
  const [profileMsg, setProfileMsg] = useState('');
  const [profileErr, setProfileErr] = useState('');

  const [settings, setSettings] = useState({});
  const [logs, setLogs] = useState([]);
  const [activeSessions, setActiveSessions] = useState([]);
  const [todaySummary, setTodaySummary] = useState({ totalToday: 0, roleCounts: {} });
  const [logRoleFilter, setLogRoleFilter] = useState('ALL');
  const [logAdminFilter, setLogAdminFilter] = useState('');
  const [logPeriod, setLogPeriod] = useState('today');
  const [logDate, setLogDate] = useState('');
  const [msg, setMsg] = useState('');
  const [loadErr, setLoadErr] = useState('');
  const [loading, setLoading] = useState(true);

  const [staffList, setStaffList] = useState([]);
  const [editingStaff, setEditingStaff] = useState(null);
  const [revealedStaffIds, setRevealedStaffIds] = useState({});
  const [staffDetail, setStaffDetail] = useState(null);
  const [staffDetailLoading, setStaffDetailLoading] = useState(false);
  const [staffDetailErr, setStaffDetailErr] = useState('');
  const [staffForm, setStaffForm] = useState({
    username: '',
    email: '',
    role: 'MANAGER',
    password: '',
    permissions: ROLE_DEFAULT_PERMS.MANAGER,
  });
  const [staffMsg, setStaffMsg] = useState('');
  const [staffErr, setStaffErr] = useState('');

  const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  async function load(
    roleOverride = logRoleFilter,
    adminOverride = logAdminFilter,
    periodOverride = logPeriod,
    dateOverride = logDate
  ) {
    setLoadErr('');
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (roleOverride && roleOverride !== 'ALL') qs.set('role', roleOverride);
      if (adminOverride) qs.set('adminId', adminOverride);
      if (dateOverride) {
        qs.set('date', dateOverride);
      } else if (periodOverride) {
        qs.set('period', periodOverride);
      }

      const [sRes, lRes, stRes] = await Promise.all([
        canSettings ? apiFetch('/admin/settings') : Promise.resolve(null),
        canLogs ? apiFetch(`/admin/logs${qs.toString() ? `?${qs.toString()}` : ''}`) : Promise.resolve(null),
        isSuperAdmin ? apiFetch('/admin/staff') : Promise.resolve(null),
      ]);
      if (sRes?.settings) setSettings(sRes.settings);
      if (lRes) {
        setLogs(lRes.logs || []);
        setActiveSessions(lRes.activeSessions || []);
        if (lRes.todaySummary) setTodaySummary(lRes.todaySummary);
      }
      if (stRes?.staff) setStaffList(stRes.staff);
    } catch (err) {
      setLoadErr(err.message || 'Could not load settings from server.');
    } finally {
      setLoading(false);
    }
  }

  function downloadExcelCsv() {
    if (!logs.length) return;
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const headers = ['Date & Time', 'Staff Username', 'Role', 'Action', 'Details', 'IP Address'];
    const rows = logs.map((l) => [
      new Date(l.createdAt).toLocaleString(),
      l.admin?.username || '',
      l.admin?.role || '',
      l.action || '',
      l.details || '',
      l.ip || '',
    ]);
    const csv = '\uFEFF' + [headers, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const tag = logDate || logPeriod || 'logs';
    a.download = `mha-admin-logs-${tag}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (!isSuperAdmin && !canLogs) return undefined;
    const timer = setInterval(async () => {
      try {
        const qs = new URLSearchParams();
        if (logRoleFilter && logRoleFilter !== 'ALL') qs.set('role', logRoleFilter);
        if (logAdminFilter) qs.set('adminId', logAdminFilter);
        if (logDate) {
          qs.set('date', logDate);
        } else if (logPeriod) {
          qs.set('period', logPeriod);
        }
        const [lRes, stRes] = await Promise.all([
          canLogs ? apiFetch(`/admin/logs${qs.toString() ? `?${qs.toString()}` : ''}`) : Promise.resolve(null),
          isSuperAdmin ? apiFetch('/admin/staff') : Promise.resolve(null),
        ]);
        if (lRes) {
          setLogs(lRes.logs || []);
          setActiveSessions(lRes.activeSessions || []);
          if (lRes.todaySummary) setTodaySummary(lRes.todaySummary);
        }
        if (stRes?.staff) setStaffList(stRes.staff);
      } catch {
        // Silent background refresh
      }
    }, 10000);
    return () => clearInterval(timer);
  }, [isSuperAdmin, canLogs, logRoleFilter, logAdminFilter, logPeriod, logDate]);

  async function updateProfile(e) {
    e.preventDefault();
    setProfileMsg('');
    setProfileErr('');
    try {
      const res = await apiFetch('/admin/profile', {
        method: 'PUT',
        body: JSON.stringify(profileForm),
      });
      setAdminUser(res.admin);
      setProfileMsg(res.message);
      load();
    } catch (err) {
      setProfileErr(err.message);
    }
  }

  async function save(e) {
    e.preventDefault();
    await apiFetch('/admin/settings', { method: 'PUT', body: JSON.stringify(settings) });
    setMsg('Settings saved to database.');
    load();
  }

  async function createStaff(e) {
    e.preventDefault();
    setStaffMsg('');
    setStaffErr('');
    try {
      const res = await apiFetch('/admin/register', {
        method: 'POST',
        body: JSON.stringify(staffForm),
      });
      setStaffMsg(`Staff account created: ${res.admin.username} (${res.admin.role})`);
      setStaffForm({ username: '', email: '', role: 'MANAGER', password: '', permissions: ROLE_DEFAULT_PERMS.MANAGER });
      load();
    } catch (err) {
      setStaffErr(err.message);
    }
  }

  async function saveEditStaff(e) {
    e.preventDefault();
    if (!editingStaff) return;
    setStaffMsg('');
    setStaffErr('');
    try {
      const payload = {
        username: editingStaff.username,
        email: editingStaff.email,
        role: editingStaff.role,
        isActive: editingStaff.isActive,
        permissions: editingStaff.permissions,
        ...(editingStaff.password ? { password: editingStaff.password } : {}),
      };
      const res = await apiFetch(`/admin/staff/${editingStaff.id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      setStaffMsg(res.message);
      setEditingStaff(null);
      load();
    } catch (err) {
      setStaffErr(err.message);
    }
  }

  async function openStaffDetail(s) {
    setStaffDetailLoading(true);
    setStaffDetailErr('');
    setStaffDetail(null);
    try {
      const res = await apiFetch(`/admin/staff/${s.id}/details`);
      setStaffDetail(res);
    } catch (err) {
      setStaffDetailErr(err.message || 'Failed to load staff details.');
    } finally {
      setStaffDetailLoading(false);
    }
  }

  async function toggleStaffActive(s) {
    const nextActive = !s.isActive;
    const actionWord = nextActive ? 'Activate' : 'Deactivate';
    if (!confirm(`${actionWord} staff admin "${s.username}"?`)) return;
    setStaffMsg('');
    setStaffErr('');
    try {
      const res = await apiFetch(`/admin/staff/${s.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setStaffMsg(res.message || `${s.username} is now ${nextActive ? 'Active' : 'Inactive'}.`);
      load();
    } catch (err) {
      setStaffErr(err.message);
    }
  }

  async function deleteStaff(s) {
    if (!confirm(`Permanently delete staff admin "${s.username}" from database? This cannot be undone.`)) return;
    setStaffMsg('');
    setStaffErr('');
    try {
      const res = await apiFetch(`/admin/staff/${s.id}`, { method: 'DELETE' });
      setStaffMsg(res.message);
      load();
    } catch (err) {
      setStaffErr(err.message);
    }
  }

  async function changePassword(e) {
    e.preventDefault();
    setPwMsg('');
    setPwErr('');
    if (pwForm.newPassword !== pwForm.confirmPassword) {
      setPwErr('New passwords do not match.');
      return;
    }
    try {
      const res = await apiFetch('/admin/change-password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: pwForm.currentPassword,
          newPassword: pwForm.newPassword,
        }),
      });
      setPwMsg(res.message);
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      load();
    } catch (err) {
      setPwErr(err.message);
    }
  }

  return (
    <>
      <h2>Settings &amp; Audit Logs</h2>
      {loadErr && (
        <div className="err" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '14px' }}>
          <span>{loadErr}</span>
          <button type="button" className="btn sm" onClick={load}>Retry</button>
        </div>
      )}
      {loading && <p style={{ color: 'var(--mut)', fontSize: '13px' }}>Loading settings…</p>}
      {isDefaultSetup && (
        <div style={{ background: '#fefce8', color: '#854d0e', border: '1px solid #fde047', padding: '10px 14px', borderRadius: '8px', marginBottom: '14px', fontWeight: 600, fontSize: '13.5px' }}>
          Security Notice: You signed in with the default password. Please set your real Owner Gmail below and update your Admin Password!
        </div>
      )}
      {msg && <p style={{ color: 'var(--teal)', fontWeight: 700 }}>{msg}</p>}

      <h3>Owner Profile &amp; 2FA Email</h3>
      <form onSubmit={updateProfile} className="card-box">
        <div className="form-grid">
          <label>Admin Username
            <input
              required
              value={profileForm.username}
              onChange={(e) => setProfileForm({ ...profileForm, username: e.target.value })}
              placeholder="owner_admin"
            />
          </label>
          <label>Owner Email (for 2FA &amp; Password Reset OTP)
            <input
              type="email"
              required
              value={profileForm.email}
              onChange={(e) => setProfileForm({ ...profileForm, email: e.target.value })}
              placeholder="yourname@gmail.com"
            />
          </label>
        </div>
        <button className="btn teal" style={{ marginTop: '12px' }} type="submit">Save Owner Profile</button>
        {profileMsg && <p style={{ color: 'var(--teal)', fontWeight: 700, marginTop: '10px' }}>{profileMsg}</p>}
        {profileErr && <p className="err">{profileErr}</p>}
      </form>

      {canSettings && (
        <>
          <h3>Store Settings</h3>
          <form onSubmit={save} className="card-box">
            <div className="form-grid">
              <label>Unit Value (₹)
                <input value={settings.unit_value || ''} onChange={(e) => setSettings({ ...settings, unit_value: e.target.value })} />
              </label>
              <label>Profit Share %
                <input value={settings.profit_share_percent || ''} onChange={(e) => setSettings({ ...settings, profit_share_percent: e.target.value })} />
              </label>
              <label>Payout Deduction %
                <input value={settings.payout_deduction_percent || ''} onChange={(e) => setSettings({ ...settings, payout_deduction_percent: e.target.value })} />
              </label>
              <label>Support Email
                <input value={settings.support_email || ''} onChange={(e) => setSettings({ ...settings, support_email: e.target.value })} />
              </label>
            </div>
            <button className="btn" style={{ marginTop: '12px' }} type="submit">Save Settings</button>
          </form>
        </>
      )}

      {isSuperAdmin && (
        <>
          <h3>Create Staff Admin (Super Admin Only)</h3>
          <form onSubmit={createStaff} className="card-box" autoComplete="off">
            <div className="form-grid">
              <label>Username
                <input
                  required
                  autoComplete="off"
                  value={staffForm.username}
                  onChange={(e) => setStaffForm({ ...staffForm, username: e.target.value })}
                  placeholder="e.g. rahul_manager"
                />
              </label>
              <label>Email
                <input
                  type="email"
                  required
                  autoComplete="off"
                  value={staffForm.email}
                  onChange={(e) => setStaffForm({ ...staffForm, email: e.target.value })}
                  placeholder="rahul@mha-shop.com"
                />
              </label>
              <label>Role
                <select
                  value={staffForm.role}
                  onChange={(e) => {
                    const nextRole = e.target.value;
                    setStaffForm({
                      ...staffForm,
                      role: nextRole,
                      permissions: ROLE_DEFAULT_PERMS[nextRole] || ROLE_DEFAULT_PERMS.MANAGER,
                    });
                  }}
                >
                  <option value="MANAGER">Manager</option>
                  <option value="SUPPORT_STAFF">Support Staff</option>
                  <option value="FINANCE">Finance</option>
                  <option value="SUPER_ADMIN">Super Admin</option>
                </select>
              </label>
              <label>Password (min 6 chars)
                <input
                  type="text"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={staffForm.password}
                  onChange={(e) => setStaffForm({ ...staffForm, password: e.target.value })}
                  placeholder="Set initial password"
                />
              </label>
            </div>
            {staffForm.role !== 'SUPER_ADMIN' && (
              <div style={{ marginTop: '12px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px', color: '#334155' }}>
                  Module Permissions for {staffForm.role}:
                </div>
                <div className="perm-options-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px' }}>
                  {PERMISSION_OPTIONS.map(([key, label]) => {
                    const checked = (staffForm.permissions || []).includes(key);
                    return (
                      <label key={key} className="perm-option-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const cur = staffForm.permissions || [];
                            setStaffForm({
                              ...staffForm,
                              permissions: e.target.checked
                                ? [...new Set([...cur, key])]
                                : cur.filter((p) => p !== key),
                            });
                          }}
                        />
                        <span>{label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
            <button className="btn" style={{ marginTop: '12px' }} type="submit">Create Staff Account</button>
            {staffMsg && <p style={{ color: 'var(--teal)', fontWeight: 700, marginTop: '10px' }}>{staffMsg}</p>}
            {staffErr && <p className="err">{staffErr}</p>}
          </form>
        </>
      )}

      <div className="settings-desktop-full" style={{ marginTop: '18px' }}>
        {isSuperAdmin && (
          <>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h3 style={{ margin: 0 }}>Manage Admin Access Accounts ({staffList.length})</h3>
              <span style={{ fontSize: '12px', fontWeight: 700, color: '#059669' }}>● Live (auto-refresh every 10s)</span>
            </div>

            {editingStaff && (
              <form onSubmit={saveEditStaff} className="card-box" style={{ marginTop: '12px', marginBottom: '14px', borderColor: 'var(--teal)' }}>
                <h4 style={{ margin: '0 0 10px' }}>Edit &amp; Manage Staff: {editingStaff.username}</h4>
                <div className="form-grid">
                  <label>Username
                    <input required value={editingStaff.username} onChange={(e) => setEditingStaff({ ...editingStaff, username: e.target.value })} />
                  </label>
                  <label>Email
                    <input type="email" required value={editingStaff.email} onChange={(e) => setEditingStaff({ ...editingStaff, email: e.target.value })} />
                  </label>
                  <label>Role
                    <select
                      value={editingStaff.role}
                      onChange={(e) => {
                        const nextRole = e.target.value;
                        setEditingStaff({
                          ...editingStaff,
                          role: nextRole,
                          permissions: ROLE_DEFAULT_PERMS[nextRole] || editingStaff.permissions || [],
                        });
                      }}
                    >
                      <option value="MANAGER">Manager</option>
                      <option value="SUPPORT_STAFF">Support Staff</option>
                      <option value="FINANCE">Finance</option>
                      <option value="SUPER_ADMIN">Super Admin</option>
                    </select>
                  </label>
                  <label>Status
                    <select value={editingStaff.isActive ? 'true' : 'false'} onChange={(e) => setEditingStaff({ ...editingStaff, isActive: e.target.value === 'true' })}>
                      <option value="true">Active</option>
                      <option value="false">Disabled</option>
                    </select>
                  </label>
                  <label>New Password (optional)
                    <input type="text" minLength={6} autoComplete="new-password" value={editingStaff.password || ''} onChange={(e) => setEditingStaff({ ...editingStaff, password: e.target.value })} placeholder="Leave blank to keep unchanged" />
                  </label>
                </div>
                {editingStaff.role !== 'SUPER_ADMIN' && (
                  <div style={{ marginTop: '12px' }}>
                    <div style={{ fontSize: '12.5px', fontWeight: 700, marginBottom: '6px', color: '#334155' }}>
                      Manage Access Permissions:
                    </div>
                    <div className="perm-options-grid" style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 14px' }}>
                      {PERMISSION_OPTIONS.map(([key, label]) => {
                        const checked = (editingStaff.permissions || []).includes(key);
                        return (
                          <label key={key} className="perm-option-label" style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', fontSize: '13px', fontWeight: 500, cursor: 'pointer' }}>
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                const cur = editingStaff.permissions || [];
                                setEditingStaff({
                                  ...editingStaff,
                                  permissions: e.target.checked
                                    ? [...new Set([...cur, key])]
                                    : cur.filter((p) => p !== key),
                                });
                              }}
                            />
                            <span>{label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
                <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
                  <button className="btn teal" type="submit">Save Changes</button>
                  <button className="btn ghost" type="button" onClick={() => setEditingStaff(null)}>Cancel</button>
                </div>
              </form>
            )}

            {staffDetailErr && <p className="err">{staffDetailErr}</p>}
            {staffDetailLoading && <p style={{ color: 'var(--mut)', fontSize: '13px', marginTop: '10px' }}>Loading full staff details…</p>}
            {staffDetail?.staff && (
              <div className="card-box" style={{ marginTop: '12px', marginBottom: '14px', borderColor: 'var(--brand)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '12px' }}>
                  <div>
                    <h4 style={{ margin: 0, color: 'var(--brand)' }}>
                      Full Account Details — {staffDetail.staff.username} ({staffDetail.staff.role})
                    </h4>
                    <small style={{ color: '#64748b' }}>
                      Email: {revealedStaffIds[staffDetail.staff.id] ? staffDetail.staff.email : maskEmail(staffDetail.staff.email)} ·{' '}
                      Device: <b>{staffDetail.staff.lastDevice || '—'}</b> ·{' '}
                      IP: <code>{revealedStaffIds[staffDetail.staff.id] ? (staffDetail.staff.lastIp || '—') : '••••••'}</code>
                    </small>
                  </div>
                  <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() =>
                        setRevealedStaffIds((prev) => ({
                          ...prev,
                          [staffDetail.staff.id]: !prev[staffDetail.staff.id],
                        }))
                      }
                    >
                      {revealedStaffIds[staffDetail.staff.id] ? 'Hide Email & IP' : 'Show Email & IP'}
                    </button>
                    <button type="button" className="btn sm ghost" onClick={() => setStaffDetail(null)}>
                      Close
                    </button>
                  </div>
                </div>

                <div className="kpis" style={{ marginBottom: '14px' }}>
                  <div className="kpi">
                    <span>Products Listed</span>
                    <strong>{staffDetail.stats?.productsListed ?? 0}</strong>
                  </div>
                  <div className="kpi">
                    <span>Products Updated</span>
                    <strong>{staffDetail.stats?.productsUpdated ?? 0}</strong>
                  </div>
                  <div className="kpi">
                    <span>Orders Updated</span>
                    <strong>{staffDetail.stats?.ordersUpdated ?? 0}</strong>
                  </div>
                  <div className="kpi">
                    <span>KYC Reviewed</span>
                    <strong>{staffDetail.stats?.kycReviewed ?? 0}</strong>
                  </div>
                  <div className="kpi">
                    <span>Total Changes</span>
                    <strong>{staffDetail.stats?.totalChanges ?? 0}</strong>
                  </div>
                </div>

                <div style={{ fontSize: '12.5px', color: '#475569', marginBottom: '10px' }}>
                  <b>Status:</b> {staffDetail.staff.isActive ? (staffDetail.staff.isOnline ? '● Online Now' : 'Active (Offline)') : 'Inactive'} ·{' '}
                  <b>Last Login:</b> {staffDetail.staff.lastLoginAt ? new Date(staffDetail.staff.lastLoginAt).toLocaleString() : 'Never'} ·{' '}
                  <b>Last Seen:</b> {staffDetail.staff.lastActiveAt ? new Date(staffDetail.staff.lastActiveAt).toLocaleString() : '—'}
                </div>

                <h4 style={{ margin: '0 0 8px' }}>Recent Changes &amp; Activity ({staffDetail.recentLogs?.length ?? 0})</h4>
                <div className="table-wrap">
                  <table>
                    <thead><tr><th>Time</th><th>Action</th><th>Details</th><th>IP Address</th></tr></thead>
                    <tbody>
                      {staffDetail.recentLogs?.length ? staffDetail.recentLogs.map((l) => (
                        <tr key={l.id}>
                          <td>{new Date(l.createdAt).toLocaleString()}</td>
                          <td><b>{l.action}</b></td>
                          <td>{l.details || '—'}</td>
                          <td><code>{l.ip || '—'}</code></td>
                        </tr>
                      )) : (
                        <tr><td colSpan={4} style={{ textAlign: 'center', color: '#64748b' }}>No actions recorded yet for this account.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="table-wrap" style={{ marginTop: '10px', marginBottom: '18px' }}>
            <table>
              <thead><tr><th>Username</th><th>Email</th><th>Role</th><th>Permissions</th><th>Device &amp; IP</th><th>Last Login / Seen</th><th>Actions</th></tr></thead>
              <tbody>
                {staffList.map((s) => {
                  const isRevealed = Boolean(revealedStaffIds[s.id]);
                  return (
                  <tr key={s.id}>
                    <td><b>{s.username}</b>{s.id === currentAdmin?.id ? ' (You)' : ''}</td>
                    <td>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <span>{isRevealed ? s.email : maskEmail(s.email)}</span>
                        <button
                          type="button"
                          onClick={() => setRevealedStaffIds((prev) => ({ ...prev, [s.id]: !prev[s.id] }))}
                          title={isRevealed ? 'Hide account detail' : 'Show account detail'}
                          aria-label={isRevealed ? 'Hide account detail' : 'Show account detail'}
                          style={{
                            border: '1px solid #cbd5e1',
                            background: '#ffffff',
                            color: '#334155',
                            borderRadius: '6px',
                            padding: '3px 6px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                          }}
                        >
                          <EyeToggleIcon open={isRevealed} />
                        </button>
                      </div>
                    </td>
                    <td><span className="badge">{s.role}</span></td>
                    <td style={{ maxWidth: '240px', fontSize: '12px', color: '#475569' }}>
                      {s.role === 'SUPER_ADMIN' || (s.permissions || []).includes('*')
                        ? 'All Access (*)'
                        : (s.permissions || []).join(', ') || 'None'}
                    </td>
                    <td style={{ fontSize: '12px', minWidth: '140px' }}>
                      <div>
                        <b>{s.lastDevice || '—'}</b>{' '}
                        {s.isOnline && <span style={{ color: '#059669', fontWeight: 700 }}>● Online</span>}
                      </div>
                      <small style={{ color: '#64748b' }}>IP: <code>{isRevealed ? (s.lastIp || '—') : '••••••'}</code></small>
                    </td>
                    <td style={{ fontSize: '12px' }}>
                      <div><b>Login:</b> {s.lastLoginAt ? new Date(s.lastLoginAt).toLocaleString() : 'Never'}</div>
                      {s.lastActiveAt && (
                        <small style={{ color: '#64748b' }}>Seen: {new Date(s.lastActiveAt).toLocaleTimeString()}</small>
                      )}
                    </td>
                    <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className="btn sm teal"
                        onClick={() => setEditingStaff({ ...s, permissions: Array.isArray(s.permissions) ? s.permissions : [], password: '' })}
                      >
                        Edit / Manage
                      </button>
                      <button
                        type="button"
                        className="btn sm"
                        title="View All Details"
                        aria-label="View All Details"
                        style={{ padding: '6px 10px', display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}
                        onClick={() => openStaffDetail(s)}
                      >
                        <EyeToggleIcon open />
                      </button>
                      {s.id !== currentAdmin?.id && (
                        <>
                          <button
                            type="button"
                            className={`btn sm ${s.isActive ? 'ghost' : 'teal'}`}
                            onClick={() => toggleStaffActive(s)}
                          >
                            {s.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button type="button" className="btn sm danger" onClick={() => deleteStaff(s)}>Delete</button>
                        </>
                      )}
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}

      <h3>Change My Admin Password</h3>
      <form onSubmit={changePassword} className="card-box">
        <div className="form-grid">
          <label>Current Password
            <input
              type="password"
              required
              value={pwForm.currentPassword}
              onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
              placeholder="Enter current password"
            />
          </label>
          <label>New Password (min 8 chars)
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.newPassword}
              onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
              placeholder="Enter new password"
            />
          </label>
          <label>Confirm New Password
            <input
              type="password"
              required
              minLength={8}
              value={pwForm.confirmPassword}
              onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
              placeholder="Re-enter new password"
            />
          </label>
        </div>
        <button className="btn" style={{ marginTop: '12px' }} type="submit">Update Admin Password</button>
        {pwMsg && <p style={{ color: 'var(--teal)', fontWeight: 700, marginTop: '10px' }}>{pwMsg}</p>}
        {pwErr && <p className="err">{pwErr}</p>}
      </form>

      {canLogs && (
        <>
          <h3>Active Admin Devices &amp; Sessions (Last 12h — {activeSessions.length})</h3>
          <div className="table-wrap" style={{ marginBottom: '18px' }}>
            <table>
              <thead>
                <tr><th>Admin / Staff</th><th>Role</th><th>Device &amp; Browser</th><th>IP Address</th><th>Login Time</th><th>Status</th></tr>
              </thead>
              <tbody>
                {activeSessions.length ? activeSessions.map((ses) => (
                  <tr key={ses.id}>
                    <td><b>{ses.username}</b><br /><small style={{ color: 'var(--mut)' }}>{ses.email}</small></td>
                    <td><span className="badge">{ses.role}</span></td>
                    <td>{ses.device}</td>
                    <td><code>{ses.ip}</code></td>
                    <td>{new Date(ses.loginAt).toLocaleString()}</td>
                    <td><span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>Active</span></td>
                  </tr>
                )) : (
                  <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>No active admin sessions recorded in the last 12 hours.</td></tr>
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
            <h3 style={{ margin: 0 }}>
              Staff &amp; Role Activity Monitor ({logDate || (logPeriod === '7days' ? 'Last 7 Days' : logPeriod === '30days' ? 'Last 30 Days' : logPeriod === 'today' ? 'Today' : 'All Recent')} — {logs.length} actions)
            </h3>
            <button type="button" className="btn teal sm" disabled={!logs.length} onClick={downloadExcelCsv}>
              Download Excel (.csv)
            </button>
          </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '10px', marginBottom: '12px' }}>
        {[
          ['MANAGER', 'Manager Today'],
          ['SUPPORT_STAFF', 'Support Staff Today'],
          ['FINANCE', 'Finance Today'],
          ['SUPER_ADMIN', 'Super Admin Today'],
        ].map(([roleKey, roleTitle]) => {
          const active = logRoleFilter === roleKey;
          return (
            <button
              key={roleKey}
              type="button"
              className="card-box"
              onClick={() => {
                const nextRole = active ? 'ALL' : roleKey;
                setLogRoleFilter(nextRole);
                setLogAdminFilter('');
                load(nextRole, '', logPeriod, logDate);
              }}
              style={{
                textAlign: 'left',
                cursor: 'pointer',
                borderColor: active ? 'var(--brand)' : undefined,
                background: active ? 'var(--sf2)' : undefined,
                padding: '12px',
              }}
            >
              <div style={{ fontSize: '12px', color: 'var(--mut)', fontWeight: 700 }}>{roleTitle}</div>
              <div style={{ fontSize: '22px', fontWeight: 800, color: 'var(--ink)', marginTop: '2px' }}>
                {todaySummary?.roleCounts?.[roleKey] ?? 0}
              </div>
            </button>
          );
        })}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
        {['ALL', 'MANAGER', 'SUPPORT_STAFF', 'FINANCE', 'SUPER_ADMIN'].map((r) => (
          <button
            key={r}
            type="button"
            className={`btn sm ${logRoleFilter === r ? 'teal' : 'ghost'}`}
            onClick={() => {
              setLogRoleFilter(r);
              setLogAdminFilter('');
              load(r, '', logPeriod, logDate);
            }}
          >
            {r === 'ALL' ? 'All 4 Roles' : r}
          </button>
        ))}

        {isSuperAdmin && staffList.length > 0 && (
          <select
            value={logAdminFilter}
            onChange={(e) => {
              const nextAdmin = e.target.value;
              setLogAdminFilter(nextAdmin);
              load(logRoleFilter, nextAdmin, logPeriod, logDate);
            }}
            style={{ width: 'auto', padding: '6px 10px', borderRadius: '8px', fontSize: '13px' }}
          >
            <option value="">All Staff Members</option>
            {staffList.map((s) => (
              <option key={s.id} value={String(s.id)}>{s.username} ({s.role})</option>
            ))}
          </select>
        )}
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginBottom: '12px' }}>
        {[
          ['today', 'Today'],
          ['7days', 'Last 7 Days'],
          ['30days', 'Last 30 Days (1 Month)'],
          ['all', 'All Time'],
        ].map(([pKey, pLabel]) => (
          <button
            key={pKey}
            type="button"
            className={`btn sm ${!logDate && logPeriod === pKey ? '' : 'ghost'}`}
            onClick={() => {
              setLogDate('');
              setLogPeriod(pKey);
              load(logRoleFilter, logAdminFilter, pKey, '');
            }}
          >
            {pLabel}
          </button>
        ))}

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', margin: '0 0 0 auto', fontSize: '13px', fontWeight: 600 }}>
          <span>Day-by-Day Date:</span>
          <input
            type="date"
            value={logDate}
            onChange={(e) => {
              const nextDate = e.target.value;
              setLogDate(nextDate);
              load(logRoleFilter, logAdminFilter, logPeriod, nextDate);
            }}
            style={{ width: 'auto', padding: '5px 8px', fontSize: '13px' }}
          />
        </label>
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Time</th><th>Staff</th><th>Role</th><th>Action</th><th>Details</th><th>IP</th></tr></thead>
          <tbody>
            {logs.length ? logs.map((l) => (
              <tr key={l.id}>
                <td>{new Date(l.createdAt).toLocaleString()}</td>
                <td><b>{l.admin?.username || '—'}</b></td>
                <td><span className="badge">{l.admin?.role || '—'}</span></td>
                <td><b>{l.action}</b></td>
                <td>{l.details || ''}</td>
                <td><code>{l.ip || '—'}</code></td>
              </tr>
            )) : (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>No activity recorded for this filter.</td></tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      )}
      </div>
    </>
  );
}
