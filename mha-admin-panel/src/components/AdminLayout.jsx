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
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setMobileMenuOpen(false);
    setProfileMenuOpen(false);
    if (typeof window !== 'undefined' && window.innerWidth <= 960) {
      setOpenGroups({});
    }
  }, [pathname]);

  function getInitials(name) {
    const clean = String(name || 'AD').trim();
    const parts = clean.split(/[\s_.-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    try { localStorage.setItem('mha_admin_theme', theme); } catch {}
  }, [theme]);

  useEffect(() => {
    let active = true;
    const syncMe = () => {
      apiFetch('/admin/me')
        .then((res) => {
          if (active && res?.admin) {
            setAdminUser(res.admin);
            setAdmin(res.admin);
          }
        })
        .catch(() => {});
    };
    syncMe();
    const timer = setInterval(syncMe, 15000);
    return () => {
      active = false;
      clearInterval(timer);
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
            className="btn ghost sm topbar-icon-only"
            onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
            title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
            aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {theme === 'dark' ? (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
              </svg>
            ) : (
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
              </svg>
            )}
          </button>

          <div className="topbar-profile-wrap">
            <button
              type="button"
              className="topbar-avatar-btn"
              onClick={() => setProfileMenuOpen((v) => !v)}
              title={`${admin?.username || 'Admin'} (${admin?.role || 'STAFF'})`}
              aria-label="Account menu"
            >
              {admin?.avatarUrl || admin?.picture ? (
                <img
                  src={admin.avatarUrl || admin.picture}
                  alt={admin?.username || 'Admin'}
                  className="topbar-avatar-img"
                />
              ) : (
                <span className="topbar-avatar-initials">{getInitials(admin?.username)}</span>
              )}
              <span className="topbar-user-meta">
                <b>{(admin?.username || 'Admin').split(' ')[0]}</b>
                <small>{admin?.role || 'STAFF'}</small>
              </span>
            </button>

            {profileMenuOpen && (
              <>
                <div
                  style={{ position: 'fixed', inset: 0, zIndex: 29 }}
                  onClick={() => setProfileMenuOpen(false)}
                  aria-hidden="true"
                />
                <div className="topbar-profile-menu">
                  <div className="topbar-profile-info">
                    <b>{admin?.username || 'Admin'}</b>
                    <span>{admin?.email || ''}</span>
                    <small>{admin?.role || 'STAFF'}</small>
                  </div>
                  <button
                    type="button"
                    className="topbar-signout-item"
                    onClick={handleLogout}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                      <polyline points="16 17 21 12 16 7" />
                      <line x1="21" y1="12" x2="9" y2="12" />
                    </svg>
                    <span>Sign out</span>
                  </button>
                </div>
              </>
            )}
          </div>

          <button
            type="button"
            className={`mobile-menu-btn ${mobileMenuOpen ? 'open' : ''}`}
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            title="Management Menu"
          >
            <span className="hamburger-lines" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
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

          <div className="drawer-mobile-footer">
            <div className="drawer-contact-list">
              <div className="drawer-contact-item">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M6.62 10.79a15.05 15.05 0 0 0 6.59 6.59l2.2-2.2a1 1 0 0 1 1.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1C10.61 21 3 13.39 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.46.57 3.58a1 1 0 0 1-.25 1.01l-2.2 2.2Z" />
                </svg>
                <span>(123) 456-7890</span>
              </div>
              <div className="drawer-contact-item">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <path d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm0 4-8 5-8-5V6l8 5 8-5v2Z" />
                </svg>
                <span>info@mhashopping.com</span>
              </div>
              <div className="drawer-contact-item">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0Z" />
                  <circle cx="12" cy="10" r="3" />
                </svg>
                <span>Ghaghra, Doranda, Ranchi (Jharkhand)</span>
              </div>
            </div>

            <div className="drawer-bottom-bar">
              <div className="drawer-admin-pill" title={`${admin?.username || 'Admin'} (${admin?.role || 'STAFF'})`}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>{(admin?.username || 'Admin').split(' ')[0]} · {admin?.role || 'STAFF'}</span>
              </div>

              <div className="drawer-icon-group">
                <button
                  type="button"
                  className="drawer-icon-btn"
                  onClick={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
                  title={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                  aria-label={theme === 'dark' ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
                >
                  {theme === 'dark' ? (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <circle cx="12" cy="12" r="4" />
                      <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                    </svg>
                  ) : (
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                    </svg>
                  )}
                </button>
                <button
                  type="button"
                  className="drawer-icon-btn"
                  onClick={handleLogout}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                    <polyline points="16 17 21 12 16 7" />
                    <line x1="21" y1="12" x2="9" y2="12" />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </aside>
        <main className="content">
          <Outlet context={{ admin }} />
        </main>
      </div>
    </>
  );
}
