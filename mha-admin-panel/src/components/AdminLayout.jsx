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
  const [openGroups, setOpenGroups] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth <= 960 ? {} : { 'website-cms': true, income: true }
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setOpenGroups({});
    }
  }, [pathname]);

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
    setOpenGroups((prev) => {
      const nextOpen = !prev[id];
      if (typeof window !== 'undefined' && window.innerWidth <= 960) {
        return nextOpen ? { [id]: true } : {};
      }
      return { ...prev, [id]: nextOpen };
    });
  }

  const visibleGroups = getVisibleNavGroups(admin);

  return (
    <>
      <header className="topbar">
        <div className="topbar-brand">
          <img
            src="/favicon.png"
            alt="MHA Logo"
            className="topbar-logo"
          />
          <h1>MHA <span className="topbar-title-extra">— Admin Panel</span></h1>
        </div>
        <div className="topbar-right">
          <button
            type="button"
            className="btn ghost sm topbar-icon-btn"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {theme === 'dark' ? (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
            <span className="topbar-btn-text">{theme === 'dark' ? 'Light' : 'Dark'}</span>
          </button>
          <span className="topbar-user" title={`${admin?.username || 'Admin'} (${admin?.role || 'STAFF'})`}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span className="topbar-user-name">{(admin?.username || 'Admin').split(' ')[0]}</span>
            <span className="topbar-user-role"> ({admin?.role || 'STAFF'})</span>
          </span>
          <button
            className="btn ghost sm topbar-icon-btn"
            onClick={handleLogout}
            title="Sign out"
            aria-label="Sign out"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" y1="12" x2="9" y2="12" />
            </svg>
            <span className="topbar-btn-text">Sign out</span>
          </button>
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            title="Management Menu"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="3" y1="6" x2="21" y2="6" />
              <line x1="3" y1="12" x2="21" y2="12" />
              <line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        </div>
      </header>
      {mobileMenuOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />
      )}
      <div className="layout">
        <aside className={`sidebar ${mobileMenuOpen ? 'open' : ''}`}>
          <div className="sidebar-head">
            <h2>Management</h2>
            <button
              type="button"
              className="sidebar-close-btn"
              onClick={() => setMobileMenuOpen(false)}
              aria-label="Close menu"
            >
              ✕
            </button>
          </div>
          {visibleGroups.map((group) => {
            if (!group.children) {
              return (
                <NavLink
                  key={group.id}
                  to={group.to}
                  style={{ textDecoration: 'none', display: 'block' }}
                  className={({ isActive }) => (isActive ? 'on' : '')}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    if (typeof window !== 'undefined' && window.innerWidth <= 960) setOpenGroups({});
                  }}
                >
                  {({ isActive }) => (
                    <button type="button" className={isActive ? 'on' : ''}>{group.label}</button>
                  )}
                </NavLink>
              );
            }

            const hasActiveChild = group.children.some((c) => pathname === c.to);
            const isOpen = Boolean(openGroups[group.id]);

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
                        onClick={() => {
                          setMobileMenuOpen(false);
                          if (typeof window !== 'undefined' && window.innerWidth <= 960) setOpenGroups({});
                        }}
                      >
                        {({ isActive }) => (
                          <button
                            type="button"
                            className={isActive ? 'on' : ''}
                            style={{ fontSize: '14px', padding: '9px 12px' }}
                          >
                            {child.label}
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
