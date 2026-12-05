import React, { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { apiFetch, getAdminUser, setAdminToken, setAdminUser } from '../api.js';
import { ADMIN_NAV_ITEMS, hasAdminPermission } from '../permissions.js';

export default function AdminLayout({ onLogout }) {
  const [admin, setAdmin] = useState(() => getAdminUser());
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('mha_admin_theme') === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  });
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

  const visibleNavItems = ADMIN_NAV_ITEMS.filter((item) => hasAdminPermission(admin, item.perms));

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
          {visibleNavItems.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              style={{ textDecoration: 'none', display: 'block' }}
              className={({ isActive }) => (isActive ? 'on' : '')}
            >
              {({ isActive }) => (
                <button type="button" className={isActive ? 'on' : ''}>{label}</button>
              )}
            </NavLink>
          ))}
        </aside>
        <main className="content">
          <Outlet context={{ admin }} />
        </main>
      </div>
    </>
  );
}
