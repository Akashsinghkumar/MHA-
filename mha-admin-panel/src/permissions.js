export const ADMIN_NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard & Reports', perms: [] },
  { to: '/website-cms', label: 'Website CMS (Design & Data)', perms: ['settings'] },
  { to: '/gallery-management', label: 'Gallery Management', perms: ['gallery'] },
  { to: '/users', label: 'Member & KYC Approval', perms: ['users', 'kyc'] },
  { to: '/units-profit', label: 'Units & Profit Sharing', perms: ['users', 'finance'] },
  { to: '/referral-management', label: 'Referral (25 Levels)', perms: ['users', 'finance'] },
  { to: '/sponsor-management', label: 'Sponsor Income', perms: ['users', 'finance'] },
  { to: '/salary-income', label: 'Salary Income', perms: ['users', 'finance'] },
  { to: '/products', label: 'Product Management', perms: ['products', 'categories'] },
  { to: '/orders', label: 'Order Management', perms: ['orders'] },
  { to: '/offers', label: 'Offers Management', perms: ['offers'] },
  { to: '/payouts', label: 'Payouts & Closing', perms: ['finance'] },
  { to: '/support-center', label: 'Support Center', perms: ['support'] },
  { to: '/settings', label: 'Settings & Logs', perms: ['settings', 'logs'] },
];

export function hasAdminPermission(admin, requiredPerms = []) {
  if (!admin) return false;
  if (!requiredPerms || requiredPerms.length === 0) return true;
  if (admin.role === 'SUPER_ADMIN') return true;
  const perms = Array.isArray(admin.permissions) ? admin.permissions : [];
  if (perms.includes('*')) return true;
  return requiredPerms.some((p) => perms.includes(p));
}
