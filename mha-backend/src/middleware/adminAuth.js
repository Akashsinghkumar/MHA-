import jwt from 'jsonwebtoken';
import env from '../config/env.js';
import prisma from '../config/db.js';

const liveAdminPresence = new Map();

function parseDeviceLabel(uaRaw) {
  const ua = String(uaRaw || '');
  if (!ua) return 'Unknown Device';
  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua) && !/Edg\//i.test(ua)) browser = 'Chrome';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';
  else if (/Safari\//i.test(ua) && !/Chrome\//i.test(ua)) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone/i.test(ua)) os = 'iPhone';
  else if (/iPad/i.test(ua)) os = 'iPad';
  else if (/Android/i.test(ua)) os = /Mobile/i.test(ua) ? 'Android Phone' : 'Android Tablet';
  else if (/Windows/i.test(ua)) os = 'Windows';
  else if (/Mac OS X/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
}

export function getLiveAdminPresence() {
  return liveAdminPresence;
}

export function clearLiveAdminPresence(adminId) {
  liveAdminPresence.delete(Number(adminId));
}

/**
 * Verifies admin JWT token (separate secret from customer tokens).
 */
export async function requireAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader?.startsWith('Bearer ')
      ? authHeader.slice(7)
      : req.cookies?.mha_admin_token;

    if (!token) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }

    const payload = jwt.verify(token, env.adminJwtSecret);
    const admin = await prisma.adminUser.findUnique({
      where: { id: payload.adminId },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        permissions: true,
        isActive: true,
      },
    });

    if (!admin || !admin.isActive) {
      liveAdminPresence.delete(Number(payload.adminId));
      return res.status(401).json({ error: 'Admin account inactive or not found' });
    }

    const forwardedIp = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
    liveAdminPresence.set(admin.id, {
      lastSeenAt: new Date(),
      device: parseDeviceLabel(req.headers['user-agent']),
      ip: forwardedIp || req.ip || '—',
    });

    const perms = Array.isArray(admin.permissions)
      ? admin.permissions
      : (() => {
          try {
            return JSON.parse(admin.permissions || '[]');
          } catch {
            return [];
          }
        })();

    req.admin = { ...admin, permissions: perms };
    next();
  } catch {
    return res.status(401).json({ error: 'Invalid or expired admin session' });
  }
}

/**
 * Role/permission guard for admin endpoints.
 */
export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.admin) {
      return res.status(401).json({ error: 'Admin authentication required' });
    }
    if (
      req.admin.role === 'SUPER_ADMIN' ||
      req.admin.permissions.includes('*') ||
      req.admin.permissions.includes(permission)
    ) {
      return next();
    }
    return res.status(403).json({ error: 'Insufficient admin permissions' });
  };
}
