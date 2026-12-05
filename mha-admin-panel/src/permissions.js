export const ADMIN_NAV_GROUPS = [
  {
    id: 'dashboard',
    to: '/dashboard',
    label: 'Dashboard & Reports',
    perms: [],
  },
  {
    id: 'website-cms',
    label: 'Website CMS',
    children: [
      { to: '/website-cms', label: 'Website CMS (Design & Data)', perms: ['settings'] },
      { to: '/gallery-management', label: 'Gallery Management', perms: ['gallery'] },
      { to: '/products', label: 'Product Management', perms: ['products', 'categories'] },
      { to: '/orders', label: 'Order Management', perms: ['orders'] },
      { to: '/offers', label: 'Offers Management', perms: ['offers'] },
    ],
  },
  {
    id: 'users',
    to: '/users',
    label: 'Member & KYC Approval',
    perms: ['users', 'kyc'],
  },
  {
    id: 'income',
    label: 'Income',
    children: [
      { to: '/units-profit', label: 'Units & Profit Sharing', perms: ['users', 'finance'] },
      { to: '/referral-management', label: 'Referral (25 Levels)', perms: ['users', 'finance'] },
      { to: '/sponsor-management', label: 'Sponsor Income', perms: ['users', 'finance'] },
      { to: '/salary-income', label: 'Salary Income', perms: ['users', 'finance'] },
      { to: '/traveling-funds', label: 'Traveling & Funds', perms: ['users', 'finance'] },
      { to: '/life-reward', label: 'Life Reward', perms: ['users', 'finance'] },
    ],
  },
  {
    id: 'payouts',
    to: '/payouts',
    label: 'Payouts & Closing',
    perms: ['finance'],
  },
  {
    id: 'support',
    to: '/support-center',
    label: 'Support Center',
    perms: ['support'],
  },
  {
    id: 'settings',
    to: '/settings',
    label: 'Settings & Logs',
    perms: ['settings', 'logs'],
  },
];

export function hasAdminPermission(admin, requiredPerms = []) {
  if (!admin) return false;
  if (!requiredPerms || requiredPerms.length === 0) return true;
  if (admin.role === 'SUPER_ADMIN') return true;
  const perms = Array.isArray(admin.permissions) ? admin.permissions : [];
  if (perms.includes('*')) return true;
  return requiredPerms.some((p) => perms.includes(p));
}

export function getVisibleNavGroups(admin) {
  return ADMIN_NAV_GROUPS.map((group) => {
    if (!group.children) {
      return hasAdminPermission(admin, group.perms) ? group : null;
    }
    const visibleChildren = group.children.filter((child) => hasAdminPermission(admin, child.perms));
    if (visibleChildren.length === 0) return null;
    return { ...group, children: visibleChildren };
  }).filter(Boolean);
}
