import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { apiFetch, getAdminUser, setAdminToken, setAdminUser } from '../api.js';
import { getVisibleNavGroups } from '../permissions.js';

export default function AdminLayout({ onLogout }) {
  const [admin, setAdmin] = useState(() => getAdminUser());
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('mha_admin_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
  const [openGroups, setOpenGroups] = useState({ 'website-cms': true, income: true });
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('mha_admin_theme', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    let active = true;
    apiFetch('/admin/me')
      .then((res) => {
        if (active && res?.admin) {
          setAdminUser(res.admin);
          setAdmin(res.admin);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  function handleLogout() {
    setAdminToken('');
    setAdminUser(null);
    if (onLogout) onLogout();
    navigate('/login');
  }

  function toggleGroup(id) {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  const visibleGroups = getVisibleNavGroups(admin);

  return (
    <>
      <header className="topbar">
        <h1>MHA — Admin Panel</h1>
        <div className="topbar-right">
          <button
            type="button"
            className="btn ghost sm"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
          >
            {theme === 'dark' ? '☀️ Light' : '🌙 Dark'}
          </button>
          <span>{admin?.username || 'Admin'} ({admin?.role || 'STAFF'})</span>
          <button className="btn ghost sm" onClick={handleLogout}>Sign out</button>
        </div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <h2>Management</h2>
          {visibleGroups.map((group) => {
            if (!group.children) {
              return (
                <NavLink
                  key={group.id}
                  to={group.to}
                  style={{ textDecoration: 'none', display: 'block' }}
                  className={({ isActive }) => (isActive ? 'on' : '')}
                >
                  {({ isActive }) => (
                    <button type="button" className={isActive ? 'on' : ''}>{group.label}</button>
                  )}
                </NavLink>
              );
            }

            const hasActiveChild = group.children.some((c) => pathname === c.to);
            const isOpen = openGroups[group.id] ?? hasActiveChild;

            return (
              <div key={group.id} style={{ borderBottom: '1px solid var(--ln)' }}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontWeight: 700,
                    background: hasActiveChild ? 'var(--sf2)' : 'transparent',
                    color: hasActiveChild ? 'var(--brand)' : 'var(--ink)',
                  }}
                >
                  <span>{group.label}</span>
                  <span style={{ fontSize: '11px', opacity: 0.7 }}>{isOpen ? '▾' : '▸'}</span>
                </button>
                {isOpen && (
                  <div style={{ paddingLeft: '12px', background: 'rgba(15, 23, 42, 0.02)' }}>
                    {group.children.map((child) => (
                      <NavLink
                        key={child.to}
                        to={child.to}
                        style={{ textDecoration: 'none', display: 'block' }}
                        className={({ isActive }) => (isActive ? 'on' : '')}
                      >
                        {({ isActive }) => (
                          <button
                            type="button"
                            className={isActive ? 'on' : ''}
                            style={{ fontSize: '13px', padding: '8px 12px' }}
                          >
                            • {child.label}
                          </button>
                        )}
                      </NavLink>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </aside>
        <main className="content">
          <Outlet context={{ admin }} />
        </main>
      </div>
    </>
  );
}
