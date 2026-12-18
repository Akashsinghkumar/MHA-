import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import prisma from '../config/db.js';
import env from '../config/env.js';
import { clearLiveAdminPresence, getLiveAdminPresence } from '../middleware/adminAuth.js';
import { AppError } from '../middleware/errorHandler.js';
import { getUploadedFileUrl, deleteUploadedFileUrl } from '../services/uploadService.js';
import { cacheDelPattern } from '../config/redis.js';
import { createAndSendOtp, verifyOtpCode } from '../services/otpService.js';
import { refundGatewayPayment } from '../services/paymentService.js';
import { verifyGoogleIdToken } from '../services/googleAuthService.js';
import { verifyFirebaseIdToken } from '../services/firebaseAuthService.js';
import {
  FUND_TIERS,
  LEVEL_COMMISSION_RATES,
  LIFE_TIME_REWARDS,
  PAYOUT_DEDUCTION_PERCENT,
  PROFIT_SHARE_PERCENT,
  SALARY_RANKS,
  SPONSOR_GENERATION_RATES,
  UNIT_VALUE_INR,
} from '../config/constants.js';
import { processOrderMlmRewards, runMonthlyFundClosing, runMonthlySalaryClosing } from '../services/mlmService.js';
import {
  createShiprocketShipment,
  formatShiprocketNote,
  isShiprocketConfigured,
  parseShiprocketNote,
  trackShiprocketByAwb,
} from '../services/shiprocketService.js';

async function logAdminAction(adminId, action, details, ip) {
  try {
    await prisma.adminLog.create({
      data: { adminId, action, details, ip },
    });
  } catch {
    // Non-blocking audit log
  }
}

function parseDeviceLabel(uaRaw) {
  const ua = String(uaRaw || '');
  if (!ua) return 'Unknown Device';
  let browser = 'Browser';
  if (ua.includes('Edg/')) browser = 'Edge';
  else if (ua.includes('OPR/') || ua.includes('Opera')) browser = 'Opera';
  else if (ua.includes('Chrome/')) browser = 'Chrome';
  else if (ua.includes('Firefox/')) browser = 'Firefox';
  else if (ua.includes('Safari/')) browser = 'Safari';

  let os = 'Desktop';
  if (/iPhone|iPad|iPod/i.test(ua)) os = 'iOS Mobile';
  else if (/Android/i.test(ua)) os = 'Android Mobile';
  else if (/Windows/i.test(ua)) os = 'Windows Desktop';
  else if (/Mac OS X|Macintosh/i.test(ua)) os = 'Mac';
  else if (/Linux/i.test(ua)) os = 'Linux';

  return `${browser} on ${os}`;
}

// ==================== AUTH & DASHBOARD ====================

function hasHttpsEmailProvider() {
  return Boolean(
    process.env.GMAIL_WEBHOOK_URL ||
      process.env.RESEND_API_KEY ||
      process.env.BREVO_API_KEY ||
      process.env.OTP_DEV_MODE === 'true'
  );
}

export async function adminLogin(req, res, next) {
  try {
    const { username, password, otp } = req.body;
    const identifier = String(username || '').trim();
    const admin = await prisma.adminUser.findFirst({
      where: {
        OR: [
          { username: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier.toLowerCase(), mode: 'insensitive' } },
        ],
      },
    });
    if (!admin || !admin.isActive) {
      throw new AppError('Invalid admin credentials', 401);
    }

    const ok = await bcrypt.compare(password, admin.passwordHash);
    if (!ok) {
      await logAdminAction(admin.id, 'ADMIN_LOGIN_FAILED', `Failed password attempt for ${admin.username}`, req.ip);
      throw new AppError('Invalid admin credentials', 401);
    }

    const twoFactorActive =
      process.env.ADMIN_2FA_ENABLED === 'true' ||
      (process.env.ADMIN_2FA_ENABLED !== 'false' && hasHttpsEmailProvider());
    if (twoFactorActive && admin.email) {
      if (!otp) {
        const otpRes = await createAndSendOtp({
          channel: 'email',
          target: admin.email,
          purpose: 'admin_login',
        });
        const [localPart, domain] = admin.email.split('@');
        const masked = `${localPart.slice(0, 2)}***@${domain}`;
        return res.json({
          requiresOtp: true,
          emailMasked: masked,
          message: `Verification OTP sent to ${masked}`,
          ...(otpRes.devOtp ? { devOtp: otpRes.devOtp } : {}),
        });
      }
      await verifyOtpCode({
        channel: 'email',
        target: admin.email,
        code: otp,
        purpose: 'admin_login',
      });
    }

    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    const token = jwt.sign({ adminId: admin.id, role: admin.role }, env.adminJwtSecret, {
      expiresIn: env.adminJwtExpiresIn,
    });

    const deviceLabel = parseDeviceLabel(req.headers['user-agent']);
    await logAdminAction(admin.id, 'ADMIN_LOGIN', `Signed in as ${admin.username} · Device: ${deviceLabel}`, req.ip);

    res.json({
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        role: admin.role,
        permissions: admin.permissions,
        mustChangePassword: password === 'ChangeMeAdmin123!',
      },
      token,
    });
  } catch (err) {
    next(err);
  }
}

async function issueAdminSocialSession(email, providerLabel, ip, userAgent) {
  if (!email) {
    throw new AppError('Verified email is required for Admin Sign-In.', 400);
  }
  const admin = await prisma.adminUser.findFirst({
    where: {
      email: { equals: email, mode: 'insensitive' },
    },
  });
  if (!admin || !admin.isActive) {
    throw new AppError(
      `No active admin account found for ${email}. Ask your Super Admin to add this Gmail in Staff settings.`,
      403
    );
  }

  await prisma.adminUser.update({
    where: { id: admin.id },
    data: { lastLoginAt: new Date() },
  });

  const token = jwt.sign({ adminId: admin.id, role: admin.role }, env.adminJwtSecret, {
    expiresIn: env.adminJwtExpiresIn,
  });

  const deviceLabel = parseDeviceLabel(userAgent);
  await logAdminAction(admin.id, 'ADMIN_LOGIN', `${providerLabel} as ${admin.username} (${email}) · Device: ${deviceLabel}`, ip);

  return {
    admin: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: admin.role,
      permissions: admin.permissions,
      mustChangePassword: false,
    },
    token,
  };
}

export async function adminGoogleLogin(req, res, next) {
  try {
    const { idToken } = req.body;
    const profile = await verifyGoogleIdToken(idToken);
    res.json(await issueAdminSocialSession(profile.email, 'Google Sign-In', req.ip, req.headers['user-agent']));
  } catch (err) {
    next(err);
  }
}

export async function adminFirebaseLogin(req, res, next) {
  try {
    const { idToken } = req.body;
    const profile = await verifyFirebaseIdToken(idToken);
    if (!profile.emailVerified) {
      throw new AppError('Your Gmail account email is not verified.', 401);
    }
    res.json(await issueAdminSocialSession(profile.email, 'Firebase Google Sign-In', req.ip, req.headers['user-agent']));
  } catch (err) {
    next(err);
  }
}

export async function adminSendResetOtp(req, res, next) {
  try {
    const identifier = String(req.body.identifier || '').trim();
    const admin = await prisma.adminUser.findFirst({
      where: {
        OR: [
          { username: { equals: identifier, mode: 'insensitive' } },
          { email: { equals: identifier.toLowerCase(), mode: 'insensitive' } },
        ],
      },
    });
    if (!admin || !admin.isActive || !admin.email) {
      throw new AppError('No active admin account found with that username or email', 404);
    }
    const otpRes = await createAndSendOtp({
      channel: 'email',
      target: admin.email,
      purpose: 'admin_reset',
    });
    const [localPart, domain] = admin.email.split('@');
    const masked = `${localPart.slice(0, 2)}***@${domain}`;
    res.json({
      emailMasked: masked,
      message: `Reset OTP sent to ${masked}`,
      ...(otpRes.devOtp ? { devOtp: otpRes.devOtp } : {}),
    });
  } catch (err) {
    next(err);
  }
}

export async function adminResetPassword(req, res, next) {
  try {
    const { identifier, otp, newPassword } = req.body;
    if (!identifier || !otp || !newPassword || newPassword.length < 8) {
      throw new AppError('Username/email, 6-digit OTP, and new password (min 8 chars) are required', 400);
    }
    const cleanId = String(identifier).trim();
    const admin = await prisma.adminUser.findFirst({
      where: {
        OR: [{ username: cleanId }, { email: cleanId.toLowerCase() }],
      },
    });
    if (!admin || !admin.isActive || !admin.email) {
      throw new AppError('Admin account not found', 404);
    }
    await verifyOtpCode({
      channel: 'email',
      target: admin.email,
      code: String(otp).trim(),
      purpose: 'admin_reset',
    });
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { passwordHash },
    });
    await logAdminAction(admin.id, 'ADMIN_PASSWORD_RESET', `Password reset via OTP for ${admin.username}`, req.ip);
    res.json({ message: 'Admin password reset successfully. Please sign in.' });
  } catch (err) {
    next(err);
  }
}

export function adminGetMe(req, res) {
  res.json({ admin: req.admin });
}

export async function adminUpdateProfile(req, res, next) {
  try {
    const { username, email } = req.body;
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanUsername = String(username || '').trim();
    if (!cleanUsername || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      throw new AppError('Valid username and email address are required', 400);
    }
    const updated = await prisma.adminUser.update({
      where: { id: req.admin.id },
      data: { username: cleanUsername, email: cleanEmail },
      select: { id: true, username: true, email: true, role: true, permissions: true },
    });
    await logAdminAction(req.admin.id, 'ADMIN_PROFILE_UPDATE', `Updated profile (${updated.username} / ${updated.email})`, req.ip);
    res.json({ admin: updated, message: 'Admin profile updated.' });
  } catch (err) {
    next(err);
  }
}

const ALL_STAFF_PERMISSIONS = [
  'products',
  'categories',
  'orders',
  'users',
  'kyc',
  'offers',
  'gallery',
  'support',
  'finance',
  'settings',
  'logs',
];

const ROLE_DEFAULT_PERMISSIONS = {
  SUPER_ADMIN: ['*'],
  MANAGER: ['products', 'categories', 'orders', 'users', 'kyc', 'offers', 'gallery', 'support', 'logs'],
  SUPPORT_STAFF: ['orders', 'users', 'kyc', 'support'],
  FINANCE: ['orders', 'users', 'kyc', 'finance', 'logs'],
};

function resolveStaffPermissions(role, customPermissions) {
  if (role === 'SUPER_ADMIN') return ['*'];
  if (Array.isArray(customPermissions)) {
    const cleaned = customPermissions.filter((p) => ALL_STAFF_PERMISSIONS.includes(p));
    if (cleaned.length > 0) return Array.from(new Set(cleaned));
  }
  return ROLE_DEFAULT_PERMISSIONS[role] || ROLE_DEFAULT_PERMISSIONS.MANAGER;
}

export async function adminListStaff(_req, res, next) {
  try {
    const [staffRows, loginLogs] = await Promise.all([
      prisma.adminUser.findMany({
        select: {
          id: true,
          username: true,
          email: true,
          role: true,
          permissions: true,
          isActive: true,
          lastLoginAt: true,
          createdAt: true,
        },
        orderBy: { id: 'asc' },
      }),
      prisma.adminLog.findMany({
        where: { action: 'ADMIN_LOGIN' },
        orderBy: { createdAt: 'desc' },
        take: 100,
        select: { adminId: true, details: true, ip: true, createdAt: true },
      }),
    ]);

    const latestLoginByAdmin = new Map();
    for (const log of loginLogs) {
      if (!latestLoginByAdmin.has(log.adminId)) {
        const devMatch = String(log.details || '').match(/Device:\s*(.+)$/);
        latestLoginByAdmin.set(log.adminId, {
          device: devMatch ? devMatch[1].trim() : 'Browser Session',
          ip: log.ip || '—',
          loginAt: log.createdAt,
        });
      }
    }

    const presenceMap = getLiveAdminPresence();
    const nowMs = Date.now();
    const staff = staffRows.map((s) => {
      const live = presenceMap.get(s.id);
      const loginInfo = latestLoginByAdmin.get(s.id);
      const isOnline = Boolean(s.isActive && live && nowMs - live.lastSeenAt.getTime() < 45000);
      return {
        ...s,
        isOnline,
        lastActiveAt: live?.lastSeenAt || s.lastLoginAt || loginInfo?.loginAt || null,
        lastDevice: live?.device || loginInfo?.device || '—',
        lastIp: live?.ip || loginInfo?.ip || '—',
      };
    });

    res.json({ staff });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateStaff(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { username, email, role, isActive, password, permissions } = req.body;

    const existing = await prisma.adminUser.findUnique({ where: { id } });
    if (!existing) throw new AppError('Staff admin not found', 404);

    if (id === req.admin.id && isActive === false) {
      throw new AppError('You cannot deactivate your own Super Admin account', 400);
    }

    const adminRole = ['SUPER_ADMIN', 'MANAGER', 'SUPPORT_STAFF', 'FINANCE'].includes(role)
      ? role
      : existing.role;
    const perms = resolveStaffPermissions(adminRole, permissions);

    const data = {
      ...(username ? { username: username.trim() } : {}),
      ...(email ? { email: email.trim().toLowerCase() } : {}),
      role: adminRole,
      permissions: perms,
      ...(typeof isActive === 'boolean' ? { isActive } : {}),
    };

    if (password && String(password).length >= 6) {
      data.passwordHash = await bcrypt.hash(String(password), 12);
    }

    const updated = await prisma.adminUser.update({
      where: { id },
      data,
      select: { id: true, username: true, email: true, role: true, permissions: true, isActive: true, lastLoginAt: true },
    });

    if (!updated.isActive) {
      clearLiveAdminPresence(id);
    }

    await logAdminAction(req.admin.id, 'ADMIN_STAFF_UPDATE', `Updated staff ${updated.username} (${updated.role}) · Active=${updated.isActive}`, req.ip);
    res.json({ admin: updated, message: 'Staff admin updated.' });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteStaff(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (id === req.admin.id) {
      throw new AppError('You cannot delete your own Super Admin account', 400);
    }
    const existing = await prisma.adminUser.findUnique({ where: { id } });
    if (!existing) throw new AppError('Staff admin not found', 404);

    await prisma.$transaction([
      prisma.adminLog.deleteMany({ where: { adminId: id } }),
      prisma.adminUser.delete({ where: { id } }),
    ]);
    clearLiveAdminPresence(id);
    await logAdminAction(req.admin.id, 'ADMIN_STAFF_DELETE', `Deleted staff ${existing.username} (${existing.role})`, req.ip);
    res.json({ message: `Deleted staff admin ${existing.username}` });
  } catch (err) {
    next(err);
  }
}

export async function adminGetStaffDetail(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid staff id', 400);
    }

    const staff = await prisma.adminUser.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        role: true,
        permissions: true,
        isActive: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
    if (!staff) throw new AppError('Staff admin not found', 404);

    const [recentLogs, latestLoginLog, productsListed, productsUpdated, ordersUpdated, kycReviewed, totalLogs] =
      await Promise.all([
        prisma.adminLog.findMany({
          where: { adminId: id },
          orderBy: { createdAt: 'desc' },
          take: 50,
          select: { id: true, action: true, details: true, ip: true, createdAt: true },
        }),
        prisma.adminLog.findFirst({
          where: { adminId: id, action: 'ADMIN_LOGIN' },
          orderBy: { createdAt: 'desc' },
          select: { details: true, ip: true, createdAt: true },
        }),
        prisma.adminLog.count({ where: { adminId: id, action: 'CREATE_PRODUCT' } }),
        prisma.adminLog.count({ where: { adminId: id, action: 'UPDATE_PRODUCT' } }),
        prisma.adminLog.count({ where: { adminId: id, action: 'UPDATE_ORDER' } }),
        prisma.adminLog.count({ where: { adminId: id, action: 'REVIEW_KYC' } }),
        prisma.adminLog.count({ where: { adminId: id, action: { notIn: ['ADMIN_LOGIN', 'ADMIN_LOGIN_FAILED'] } } }),
      ]);

    const devMatch = String(latestLoginLog?.details || '').match(/Device:\s*(.+)$/);
    const loginDevice = devMatch ? devMatch[1].trim() : 'Browser Session';
    const live = getLiveAdminPresence().get(id);
    const isOnline = Boolean(staff.isActive && live && Date.now() - live.lastSeenAt.getTime() < 45000);

    res.json({
      staff: {
        ...staff,
        isOnline,
        lastActiveAt: live?.lastSeenAt || staff.lastLoginAt || latestLoginLog?.createdAt || null,
        lastDevice: live?.device || (latestLoginLog ? loginDevice : '—'),
        lastIp: live?.ip || latestLoginLog?.ip || '—',
      },
      stats: {
        productsListed,
        productsUpdated,
        ordersUpdated,
        kycReviewed,
        totalChanges: totalLogs,
      },
      recentLogs,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminChangePassword(req, res, next) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 8) {
      throw new AppError('Current password and new password (min 8 chars) are required', 400);
    }
    const admin = await prisma.adminUser.findUnique({ where: { id: req.admin.id } });
    if (!admin) {
      throw new AppError('Admin not found', 404);
    }
    const ok = await bcrypt.compare(currentPassword, admin.passwordHash);
    if (!ok) {
      throw new AppError('Current password is incorrect', 401);
    }
    const passwordHash = await bcrypt.hash(newPassword, 12);
    await prisma.adminUser.update({
      where: { id: admin.id },
      data: { passwordHash },
    });
    await logAdminAction(admin.id, 'ADMIN_PASSWORD_CHANGED', `Password changed for ${admin.username}`, req.ip);
    res.json({ message: 'Admin password updated successfully.' });
  } catch (err) {
    next(err);
  }
}

export async function adminRegister(req, res, next) {
  try {
    const { username, email, password, role, permissions } = req.body;
    if (!username || !email || !password || password.length < 6) {
      throw new AppError('Username, valid email, and password (min 6 chars) are required', 400);
    }

    const existing = await prisma.adminUser.findFirst({
      where: {
        OR: [
          { username: username.trim() },
          { email: email.trim().toLowerCase() },
        ],
      },
    });
    if (existing) {
      throw new AppError('Admin username or email already exists', 409);
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const adminRole = ['SUPER_ADMIN', 'MANAGER', 'SUPPORT_STAFF', 'FINANCE'].includes(role)
      ? role
      : 'MANAGER';
    const perms = resolveStaffPermissions(adminRole, permissions);

    const admin = await prisma.adminUser.create({
      data: {
        username: username.trim(),
        email: email.trim().toLowerCase(),
        passwordHash,
        role: adminRole,
        permissions: perms,
      },
    });

    const token = jwt.sign({ adminId: admin.id, role: admin.role }, env.adminJwtSecret, {
      expiresIn: env.adminJwtExpiresIn,
    });

    await logAdminAction(req.admin?.id || admin.id, 'ADMIN_REGISTER', `Created staff admin ${admin.username} (${admin.role})`, req.ip);

    res.status(201).json({
      admin: {
        id: admin.id,
        username: admin.username,
        email: admin.email,
        role: admin.role,
        permissions: perms,
      },
      token,
    });
  } catch (err) {
    next(err);
  }
}

export async function getDashboardStats(_req, res, next) {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      totalMembers,
      ordersToday,
      totalOrders,
      pendingKycDocs,
      pendingKycUsers,
      pendingPayouts,
      revenueAgg,
      lowStockProducts,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.order.count({ where: { createdAt: { gte: today } } }),
      prisma.order.count(),
      prisma.kycDocument.findMany({
        where: { status: 'Pending' },
        include: { user: { select: { id: true, name: true, phone: true, email: true, kycStatus: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.user.findMany({
        where: { kycStatus: { in: ['Pending', 'Submitted'] } },
        select: { id: true, name: true, phone: true, email: true, kycStatus: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.payout.count({ where: { status: 'Pending' } }),
      prisma.order.aggregate({
        where: { status: { not: 'Cancelled' } },
        _sum: { total: true },
      }),
      prisma.product.count({ where: { stock: { lte: 5 }, isActive: true } }),
    ]);

    res.json({
      stats: {
        totalMembers,
        ordersToday,
        totalOrders,
        pendingKyc: pendingKycUsers.length,
        pendingKycDocsCount: pendingKycDocs.length,
        pendingPayouts,
        totalRevenue: Number(revenueAgg._sum.total || 0),
        lowStockProducts,
      },
      pendingKycDocs,
      pendingKycUsers,
    });
  } catch (err) {
    next(err);
  }
}

// ==================== PRODUCTS & CATEGORIES ====================

export async function adminCreateProduct(req, res, next) {
  try {
    const {
      name,
      description,
      categoryId,
      subcategory,
      brand,
      actualPrice,
      offerPrice,
      rating,
      stock,
      tags,
    } = req.body;
    const mainFile = req.files?.image?.[0] || req.file;
    const extraFiles = req.files?.extraImages || [];
    const videoFile = req.files?.video?.[0];

    const [imageUrl, extraUrls, videoUrl] = await Promise.all([
      mainFile ? getUploadedFileUrl(mainFile) : Promise.resolve(req.body.imageUrl || '/image/AllEle.webp'),
      Promise.all(extraFiles.map((f) => getUploadedFileUrl(f))),
      videoFile ? getUploadedFileUrl(videoFile) : Promise.resolve(null),
    ]);

    const galleryMedia = [...extraUrls, ...(videoUrl ? [videoUrl] : [])].filter(Boolean);

    const product = await prisma.product.create({
      data: {
        name,
        description,
        categoryId: Number(categoryId),
        subcategory,
        brand: brand || 'MHA',
        actualPrice: Number(actualPrice),
        offerPrice: Number(offerPrice),
        rating: rating !== undefined ? Number(rating) : 4.5,
        stock: stock !== undefined ? Number(stock) : 50,
        imageUrl,
        tags: Array.isArray(tags)
          ? tags
          : typeof tags === 'string' && tags.startsWith('[')
            ? JSON.parse(tags)
            : [],
        ...(galleryMedia.length
          ? {
              images: {
                create: galleryMedia.map((url, idx) => ({ imageUrl: url, sortOrder: idx })),
              },
            }
          : {}),
      },
      include: { images: true },
    });

    await logAdminAction(req.admin.id, 'CREATE_PRODUCT', `Created product #${product.id}: ${product.name}`, req.ip);
    await cacheDelPattern('mha:*');
    res.status(201).json({ product });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existingProduct = await prisma.product.findUnique({
      where: { id },
      include: { images: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!existingProduct) throw new AppError('Product not found', 404);

    const { keepMediaUrls, ...restBody } = req.body;
    const data = { ...restBody };
    const mainFile = req.files?.image?.[0] || req.file;
    const extraFiles = req.files?.extraImages || [];
    const videoFile = req.files?.video?.[0];

    if (mainFile) data.imageUrl = await getUploadedFileUrl(mainFile);
    if (data.categoryId) data.categoryId = Number(data.categoryId);
    if (data.actualPrice) data.actualPrice = Number(data.actualPrice);
    if (data.offerPrice) data.offerPrice = Number(data.offerPrice);
    if (data.rating !== undefined) data.rating = Number(data.rating);
    if (data.stock !== undefined) data.stock = Number(data.stock);
    if (typeof data.isActive === 'string') data.isActive = data.isActive === 'true';
    if (typeof data.tags === 'string') {
      try { data.tags = JSON.parse(data.tags); } catch { data.tags = [data.tags]; }
    }

    const [extraUrls, videoUrl] = await Promise.all([
      Promise.all(extraFiles.map((f) => getUploadedFileUrl(f))),
      videoFile ? getUploadedFileUrl(videoFile) : Promise.resolve(null),
    ]);

    const urlsToDelete = [];
    if (data.imageUrl && existingProduct.imageUrl && data.imageUrl !== existingProduct.imageUrl) {
      urlsToDelete.push(existingProduct.imageUrl);
    }

    if (keepMediaUrls !== undefined || extraUrls.length > 0 || videoUrl || urlsToDelete.length > 0) {
      let kept = [];
      if (typeof keepMediaUrls === 'string') {
        try {
          const parsed = JSON.parse(keepMediaUrls);
          if (Array.isArray(parsed)) kept = parsed.filter(Boolean);
        } catch {}
      } else if (Array.isArray(keepMediaUrls)) {
        kept = keepMediaUrls.filter(Boolean);
      } else {
        kept = (existingProduct.images || []).map((m) => m.imageUrl);
      }

      if (urlsToDelete.length > 0) {
        kept = kept.filter((u) => u !== existingProduct.imageUrl);
      }

      const keptSet = new Set(kept);
      for (const oldImg of existingProduct.images || []) {
        if (oldImg.imageUrl && !keptSet.has(oldImg.imageUrl)) {
          urlsToDelete.push(oldImg.imageUrl);
        }
      }

      const nextMedia = [...kept, ...extraUrls, ...(videoUrl ? [videoUrl] : [])].filter(Boolean);
      await prisma.productImage.deleteMany({ where: { productId: id } });
      if (nextMedia.length > 0) {
        await prisma.productImage.createMany({
          data: nextMedia.map((url, idx) => ({ productId: id, imageUrl: url, sortOrder: idx })),
        });
      }
    }

    const product = await prisma.product.update({ where: { id }, data, include: { images: true } });
    if (urlsToDelete.length > 0) {
      await Promise.all(urlsToDelete.map((u) => deleteUploadedFileUrl(u)));
    }
    await logAdminAction(req.admin.id, 'UPDATE_PRODUCT', `Updated product #${id}`, req.ip);
    await cacheDelPattern('mha:*');
    res.json({ product });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    await prisma.product.update({ where: { id }, data: { isActive: false } });
    await logAdminAction(req.admin.id, 'DELETE_PRODUCT', `Moved product #${id} to Trash`, req.ip);
    await cacheDelPattern('mha:*');
    res.json({ message: 'Product moved to Trash' });
  } catch (err) {
    next(err);
  }
}

export async function adminListProducts(req, res, next) {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const products = await prisma.product.findMany({
      where: { isActive: true },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    res.set('Cache-Control', 'no-store');
    res.json({ products });
  } catch (err) {
    next(err);
  }
}

export async function adminListTrashedProducts(_req, res, next) {
  try {
    const products = await prisma.product.findMany({
      where: { isActive: false },
      include: {
        category: { select: { id: true, name: true, slug: true } },
        images: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { updatedAt: 'desc' },
    });
    res.set('Cache-Control', 'no-store');
    res.json({ products });
  } catch (err) {
    next(err);
  }
}

export async function adminRestoreProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    const product = await prisma.product.update({
      where: { id },
      data: { isActive: true },
    });
    await logAdminAction(req.admin.id, 'RESTORE_PRODUCT', `Restored product #${id}: ${product.name}`, req.ip);
    await cacheDelPattern('mha:*');
    res.json({ product, message: `Recovered "${product.name}" from Trash.` });
  } catch (err) {
    next(err);
  }
}

export async function adminPermanentDeleteProduct(req, res, next) {
  try {
    const id = Number(req.params.id);
    const existing = await prisma.product.findUnique({
      where: { id },
      select: { id: true, name: true, imageUrl: true, images: { select: { imageUrl: true } } },
    });
    if (!existing) throw new AppError('Product not found', 404);

    const hasOrders = await prisma.orderItem.count({ where: { productId: id } });
    if (hasOrders > 0) {
      throw new AppError('This product has past orders and cannot be permanently deleted; keep it in Trash or recover it.', 409);
    }

    await prisma.$transaction([
      prisma.productImage.deleteMany({ where: { productId: id } }),
      prisma.offerProduct.deleteMany({ where: { productId: id } }),
      prisma.cartItem.deleteMany({ where: { productId: id } }),
      prisma.wishlist.deleteMany({ where: { productId: id } }),
      prisma.review.deleteMany({ where: { productId: id } }),
      prisma.product.delete({ where: { id } }),
    ]);

    const mediaToDelete = [existing.imageUrl, ...(existing.images || []).map((m) => m.imageUrl)].filter(Boolean);
    if (mediaToDelete.length > 0) {
      await Promise.all(mediaToDelete.map((u) => deleteUploadedFileUrl(u)));
    }

    await logAdminAction(req.admin.id, 'PERMANENT_DELETE_PRODUCT', `Permanently deleted product #${id}: ${existing.name}`, req.ip);
    await cacheDelPattern('mha:*');
    res.json({ message: `Permanently deleted "${existing.name}".` });
  } catch (err) {
    next(err);
  }
}

function defaultCategoryImage(catName) {
  const lower = String(catName || '').toLowerCase();
  if (lower.includes('furniture') || lower.includes('sofa') || lower.includes('home')) return '/image/Sofa.webp';
  if (lower.includes('ev') || lower.includes('scooter')) return '/image/Sector.webp';
  if (lower.includes('accessor')) return '/image/Accessories.webp';
  return '/image/AllEle.webp';
}

export async function adminBulkImportProducts(req, res, next) {
  try {
    const rows = Array.isArray(req.body?.products) ? req.body.products : [];
    if (!rows.length) {
      throw new AppError('No product rows found in upload.', 400);
    }
    if (rows.length > 500) {
      throw new AppError('Maximum 500 products can be imported at once.', 400);
    }

    const categories = await prisma.category.findMany();
    const catByKey = new Map();
    for (const c of categories) {
      catByKey.set(String(c.name).trim().toLowerCase(), c);
      catByKey.set(String(c.slug).trim().toLowerCase(), c);
    }

    let createdCount = 0;
    let updatedCount = 0;
    let skippedCount = 0;

    for (const raw of rows) {
      const name = String(raw?.name || '').trim();
      const offerNum = Number(raw?.offerPrice ?? raw?.actualPrice ?? 0);
      const actualNum = Number(raw?.actualPrice ?? raw?.offerPrice ?? 0);
      if (!name || !(offerNum > 0)) {
        skippedCount += 1;
        continue;
      }

      const catLabel = String(raw?.category || 'Electronics').trim() || 'Electronics';
      const catKey = catLabel.toLowerCase();
      const catSlug = catKey.replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'other';
      let category = catByKey.get(catKey) || catByKey.get(catSlug);
      if (!category) {
        category = await prisma.category.create({
          data: {
            name: catLabel,
            slug: catSlug,
            sortOrder: catByKey.size + 1,
            imageUrl: defaultCategoryImage(catLabel),
          },
        });
        catByKey.set(catKey, category);
        catByKey.set(catSlug, category);
      }

      const rawTags = Array.isArray(raw?.tags)
        ? raw.tags
        : String(raw?.tags || '')
            .split(/[,;|]/)
            .map((t) => t.trim())
            .filter(Boolean);
      const tags = rawTags.length ? rawTags : ['New Arrivals'];

      const payload = {
        name,
        description: String(raw?.description || '').trim() || null,
        categoryId: category.id,
        subcategory: String(raw?.subcategory || 'General').trim() || 'General',
        brand: String(raw?.brand || 'MHA').trim() || 'MHA',
        actualPrice: actualNum > 0 ? actualNum : offerNum,
        offerPrice: offerNum,
        rating: Number(raw?.rating) > 0 ? Math.min(5, Number(raw.rating)) : 4.5,
        stock: Number.isFinite(Number(raw?.stock)) ? Math.max(0, Number(raw.stock)) : 50,
        imageUrl: String(raw?.imageUrl || '').trim() || defaultCategoryImage(catLabel),
        tags,
        isActive: true,
      };

      const existing = await prisma.product.findFirst({
        where: { name: { equals: name, mode: 'insensitive' }, categoryId: category.id },
        select: { id: true },
      });

      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data: payload });
        updatedCount += 1;
      } else {
        await prisma.product.create({ data: payload });
        createdCount += 1;
      }
    }

    await logAdminAction(
      req.admin.id,
      'BULK_IMPORT_PRODUCTS',
      `Bulk imported products: ${createdCount} created, ${updatedCount} updated, ${skippedCount} skipped`,
      req.ip
    );
    await cacheDelPattern('mha:*');

    res.status(201).json({
      createdCount,
      updatedCount,
      skippedCount,
      message: `Bulk import complete: ${createdCount} added, ${updatedCount} updated${skippedCount ? `, ${skippedCount} skipped` : ''}.`,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminUpsertCategory(req, res, next) {
  try {
    const { id, name, slug, sortOrder } = req.body;
    const imageUrl = req.file ? await getUploadedFileUrl(req.file) : req.body.imageUrl;
    const category = id
      ? await prisma.category.update({
          where: { id: Number(id) },
          data: { name, slug, sortOrder: Number(sortOrder || 0), ...(imageUrl ? { imageUrl } : {}) },
        })
      : await prisma.category.create({
          data: { name, slug, sortOrder: Number(sortOrder || 0), imageUrl },
        });
    res.json({ category });
  } catch (err) {
    next(err);
  }
}

// ==================== ORDERS & PAYMENTS ====================

function mapShiprocketLiveStatus(raw) {
  const s = String(raw || '').toUpperCase();
  if (!s) return null;
  if (s.includes('DELIVERED')) return 'Delivered';
  if (s.includes('OUT FOR DELIVERY')) return 'Out for delivery';
  if (s.includes('PICKED UP') || s.includes('IN TRANSIT') || s.includes('SHIPPED') || s.includes('DISPATCH')) {
    return 'Shipped';
  }
  if (s.includes('CANCEL')) return 'Cancelled';
  return null;
}

export async function adminListOrders(req, res, next) {
  try {
    const { status } = req.query;
    const orders = await prisma.order.findMany({
      where: status ? { status: String(status) } : {},
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        address: true,
        items: { include: { product: { select: { name: true } } } },
        payments: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    if (isShiprocketConfigured()) {
      const toSync = orders
        .filter((o) => !['Delivered', 'Cancelled'].includes(o.status))
        .map((o) => ({ order: o, sr: parseShiprocketNote(o.statusNote) }))
        .filter((item) => Boolean(item.sr?.awbCode))
        .slice(0, 10);

      await Promise.all(
        toSync.map(async ({ order, sr }) => {
          try {
            const trackRes = await trackShiprocketByAwb(sr.awbCode);
            const liveRaw =
              trackRes?.tracking_data?.shipment_track?.[0]?.current_status ||
              trackRes?.tracking_data?.track_status ||
              '';
            const mapped = mapShiprocketLiveStatus(liveRaw);
            if (mapped && mapped !== order.status) {
              await prisma.order.update({ where: { id: order.id }, data: { status: mapped } });
              order.status = mapped;
            }
          } catch {
            // Skip transient Shiprocket tracking errors
          }
        })
      );
    }

    res.json({
      orders: orders.map((o) => ({
        ...o,
        shiprocket: parseShiprocketNote(o.statusNote),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function adminShipOrderViaShiprocket(req, res, next) {
  try {
    const id = Number(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, name: true, phone: true, email: true } },
        address: true,
        items: { include: { product: { select: { id: true, name: true } } } },
      },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.status === 'Cancelled' || order.status === 'Refunded') {
      throw new AppError('Cannot ship a cancelled or refunded order via Shiprocket', 400);
    }

    const existingSr = parseShiprocketNote(order.statusNote);
    if (existingSr?.awbCode) {
      throw new AppError(`Order already booked on Shiprocket (AWB: ${existingSr.awbCode})`, 409);
    }

    const shiprocket = await createShiprocketShipment(order);
    const statusNote = formatShiprocketNote(shiprocket);
    const nextStatus = order.status === 'Processing' ? 'Shipped' : order.status;

    const updated = await prisma.order.update({
      where: { id },
      data: { status: nextStatus, statusNote },
    });

    await logAdminAction(
      req.admin.id,
      'SHIPROCKET_SHIP',
      `Booked #${order.orderNumber} via Shiprocket (${shiprocket.courierName}${shiprocket.awbCode ? ` · AWB ${shiprocket.awbCode}` : ''})`,
      req.ip
    );

    res.json({ order: { ...updated, shiprocket }, shiprocket });
  } catch (err) {
    next(err);
  }
}

export async function adminTrackShiprocketOrder(req, res, next) {
  try {
    const id = Number(req.params.id);
    const order = await prisma.order.findUnique({ where: { id }, select: { id: true, orderNumber: true, statusNote: true } });
    if (!order) throw new AppError('Order not found', 404);
    const sr = parseShiprocketNote(order.statusNote);
    if (!sr?.awbCode) {
      throw new AppError('No Shiprocket AWB tracking code found for this order yet', 404);
    }
    const tracking = await trackShiprocketByAwb(sr.awbCode);
    res.json({ shiprocket: sr, tracking });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateOrderStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status, statusNote, paymentStatus } = req.body;
    const existing = await prisma.order.findUnique({ where: { id } });
    if (!existing) throw new AppError('Order not found', 404);

    const data = {};
    if (status) data.status = status;
    if (statusNote !== undefined) data.statusNote = statusNote;
    if (paymentStatus && ['Pending', 'Paid', 'Failed', 'Refunded', 'Refund Pending'].includes(paymentStatus)) {
      data.paymentStatus = paymentStatus;
    }

    const order = await prisma.order.update({ where: { id }, data });

    if (existing.paymentStatus !== 'Paid' && paymentStatus === 'Paid' && order.status !== 'Cancelled') {
      await processOrderMlmRewards({
        userId: order.userId,
        orderId: order.id,
        orderTotal: Number(order.total),
      });
    }

    await logAdminAction(
      req.admin.id,
      'UPDATE_ORDER',
      `Order #${order.orderNumber} -> ${order.status}${paymentStatus ? ` · Payment=${order.paymentStatus}` : ''}`,
      req.ip
    );
    res.json({ order });
  } catch (err) {
    next(err);
  }
}

export async function adminRefundOrder(req, res, next) {
  try {
    const id = Number(req.params.id);
    const order = await prisma.order.findUnique({
      where: { id },
      include: { payments: { where: { status: 'Paid' }, orderBy: { id: 'desc' }, take: 1 } },
    });
    if (!order) throw new AppError('Order not found', 404);
    if (order.paymentStatus === 'Refunded') {
      throw new AppError('Order is already refunded', 400);
    }

    const paidPayment = order.payments?.[0];
    const refundRes = await refundGatewayPayment({
      gatewayPaymentId: paidPayment?.gatewayPaymentId,
      amountInr: Number(order.total),
      notes: { orderNumber: order.orderNumber },
    });

    const updated = await prisma.order.update({
      where: { id: order.id },
      data: {
        status: 'Refunded',
        paymentStatus: 'Refunded',
        statusNote: `Refund processed (${refundRes.refundId})`,
      },
    });

    await logAdminAction(
      req.admin.id,
      'ADMIN_ORDER_REFUND',
      `Refunded Order #${order.orderNumber} (${refundRes.refundId})`,
      req.ip
    );
    res.json({ order: updated, refund: refundRes });
  } catch (err) {
    next(err);
  }
}

// ==================== USERS & KYC ====================

export async function adminListUsers(req, res, next) {
  try {
    const q = String(req.query.q || '').trim();
    const where = q
      ? {
          OR: [
            { name: { contains: q } },
            { phone: { contains: q } },
            { email: { contains: q } },
            { referralCode: { contains: q } },
          ],
        }
      : {};

    const users = await prisma.user.findMany({
      where,
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        referralCode: true,
        referredBy: { select: { id: true, name: true, referralCode: true } },
        kycStatus: true,
        isBlocked: true,
        carryForward: true,
        createdAt: true,
        _count: { select: { orders: true, units: true, referrals: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ users });
  } catch (err) {
    next(err);
  }
}

export async function adminGetUserDetail(req, res, next) {
  try {
    const id = Number(req.params.id);
    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        referralCode: true,
        referredBy: { select: { id: true, name: true, phone: true, referralCode: true } },
        kycStatus: true,
        isBlocked: true,
        carryForward: true,
        createdAt: true,
        addresses: true,
        orders: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: { id: true, orderNumber: true, total: true, status: true, paymentMethod: true, paymentStatus: true, createdAt: true },
        },
        units: true,
        kycDocuments: { orderBy: { createdAt: 'desc' } },
        _count: { select: { orders: true, units: true, referrals: true } },
      },
    });
    if (!user) throw new AppError('User not found', 404);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function adminToggleUserBlock(req, res, next) {
  try {
    const userId = Number(req.params.id);
    const { isBlocked } = req.body;
    const user = await prisma.user.update({
      where: { id: userId },
      data: { isBlocked: Boolean(isBlocked) },
    });
    await logAdminAction(req.admin.id, 'USER_BLOCK_TOGGLE', `User #${userId} blocked=${isBlocked}`, req.ip);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function adminListKycQueue(_req, res, next) {
  try {
    const queue = await prisma.kycDocument.findMany({
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ queue });
  } catch (err) {
    next(err);
  }
}

export async function adminReviewKyc(req, res, next) {
  try {
    const userId = Number(req.params.userId);
    const { status, reviewNote } = req.body; // Approved or Rejected
    const userStatus = status === 'Approved' ? 'Verified' : 'Rejected';

    await prisma.$transaction([
      prisma.kycDocument.updateMany({
        where: { userId, status: 'Pending' },
        data: { status, reviewNote, reviewedAt: new Date() },
      }),
      prisma.user.update({
        where: { id: userId },
        data: { kycStatus: userStatus },
      }),
    ]);

    await logAdminAction(req.admin.id, 'REVIEW_KYC', `User #${userId} KYC -> ${userStatus}`, req.ip);
    res.json({ message: `KYC ${userStatus}` });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteKyc(req, res, next) {
  try {
    if (req.params.id) {
      const id = Number(req.params.id);
      const existing = await prisma.kycDocument.findUnique({ where: { id } });
      if (!existing) throw new AppError('KYC record not found', 404);

      await prisma.kycDocument.delete({ where: { id } });
      const remaining = await prisma.kycDocument.findMany({
        where: { userId: existing.userId },
        orderBy: { createdAt: 'desc' },
      });
      const nextStatus = remaining.some((k) => k.status === 'Approved')
        ? 'Verified'
        : remaining.some((k) => k.status === 'Pending')
          ? 'Submitted'
          : 'Pending';
      await prisma.user.update({ where: { id: existing.userId }, data: { kycStatus: nextStatus } });

      await logAdminAction(req.admin.id, 'DELETE_KYC', `Deleted KYC #${id} (PAN ${existing.panNumber})`, req.ip);
      return res.json({ message: `Deleted KYC #${id}` });
    }

    const scope = String(req.query?.scope || 'rejected').toLowerCase();
    if (scope !== 'rejected') {
      throw new AppError('Specify KYC record id or scope=rejected', 400);
    }
    const rejectedRows = await prisma.kycDocument.findMany({
      where: { status: 'Rejected' },
      select: { id: true, userId: true },
    });
    if (rejectedRows.length > 0) {
      await prisma.kycDocument.deleteMany({ where: { status: 'Rejected' } });
      const affectedUserIds = Array.from(new Set(rejectedRows.map((r) => r.userId)));
      for (const uid of affectedUserIds) {
        const hasOther = await prisma.kycDocument.findFirst({ where: { userId: uid } });
        if (!hasOther) {
          await prisma.user.update({ where: { id: uid }, data: { kycStatus: 'Pending' } });
        }
      }
    }
    await logAdminAction(req.admin.id, 'CLEANUP_KYC', `Removed ${rejectedRows.length} rejected/dummy KYC entries`, req.ip);
    res.json({ deletedCount: rejectedRows.length, message: `Removed ${rejectedRows.length} rejected KYC entries.` });
  } catch (err) {
    next(err);
  }
}

// ==================== OFFERS, GALLERY & SUPPORT ====================

export async function adminListOffers(_req, res, next) {
  try {
    const offers = await prisma.offer.findMany({
      include: {
        products: {
          include: { product: { select: { id: true, name: true, offerPrice: true, imageUrl: true } } },
        },
      },
      orderBy: { id: 'asc' },
    });
    res.json({ offers });
  } catch (err) {
    next(err);
  }
}

export async function adminUpsertOffer(req, res, next) {
  try {
    const { id, slug, title, tagline, description, promoCode, endDate, isActive, productIds } = req.body;
    const cleanTitle = String(title || '').trim();
    const cleanSlug = String(slug || '')
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-+|-+$/g, '');
    if (!cleanTitle || !cleanSlug) {
      throw new AppError('Offer title and slug are required', 400);
    }

    const bannerImage = req.file ? await getUploadedFileUrl(req.file) : req.body.bannerImage;
    const activeFlag = isActive === undefined ? true : isActive === true || isActive === 'true';
    const cleanPromo = promoCode ? String(promoCode).trim().toUpperCase() : null;

    let parsedProductIds = null;
    if (Array.isArray(productIds)) {
      parsedProductIds = productIds.map(Number).filter((n) => Number.isInteger(n) && n > 0);
    } else if (typeof productIds === 'string' && productIds.trim()) {
      try {
        const arr = JSON.parse(productIds);
        if (Array.isArray(arr)) parsedProductIds = arr.map(Number).filter((n) => Number.isInteger(n) && n > 0);
      } catch {
        parsedProductIds = productIds
          .split(',')
          .map((s) => Number(s.trim()))
          .filter((n) => Number.isInteger(n) && n > 0);
      }
    }

    const payload = {
      slug: cleanSlug,
      title: cleanTitle,
      tagline: tagline ? String(tagline).trim() : null,
      description: description ? String(description).trim() : null,
      promoCode: cleanPromo,
      endDate: endDate ? new Date(endDate) : null,
      isActive: activeFlag,
      ...(bannerImage ? { bannerImage } : {}),
    };

    const offer = id
      ? await prisma.offer.update({ where: { id: Number(id) }, data: payload })
      : await prisma.offer.upsert({
          where: { slug: cleanSlug },
          update: payload,
          create: { ...payload, bannerImage: bannerImage || null },
        });

    if (Array.isArray(parsedProductIds)) {
      await prisma.offerProduct.deleteMany({ where: { offerId: offer.id } });
      if (parsedProductIds.length > 0) {
        await prisma.offerProduct.createMany({
          data: parsedProductIds.map((pid) => ({ offerId: offer.id, productId: pid })),
        });
      }
    }

    await logAdminAction(req.admin.id, 'UPSERT_OFFER', `Saved offer #${offer.id}: ${offer.title} (${offer.slug})`, req.ip);
    res.json({ offer });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteOffer(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new AppError('Invalid offer id', 400);
    const existing = await prisma.offer.findUnique({ where: { id }, select: { id: true, title: true } });
    if (!existing) throw new AppError('Offer not found', 404);
    await prisma.$transaction([
      prisma.offerProduct.deleteMany({ where: { offerId: id } }),
      prisma.offer.delete({ where: { id } }),
    ]);
    await logAdminAction(req.admin.id, 'DELETE_OFFER', `Deleted offer #${id}: ${existing.title}`, req.ip);
    res.json({ message: `Deleted offer "${existing.title}"` });
  } catch (err) {
    next(err);
  }
}

export async function adminManageGallery(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { isApproved } = req.body;
    const item = await prisma.galleryItem.update({
      where: { id },
      data: { isApproved: Boolean(isApproved) },
    });
    res.json({ item });
  } catch (err) {
    next(err);
  }
}

export async function adminListSupport(_req, res, next) {
  try {
    const [tickets, warrantyClaims, serviceBookings, faqs] = await Promise.all([
      prisma.supportTicket.findMany({
        include: { user: { select: { id: true, name: true, phone: true, email: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.warrantyClaim.findMany({
        include: { user: { select: { id: true, name: true, phone: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.serviceBooking.findMany({
        orderBy: { createdAt: 'desc' },
      }),
      prisma.faq.findMany({ orderBy: { sortOrder: 'asc' } }),
    ]);
    res.json({ tickets, warrantyClaims, serviceBookings, faqs });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateTicketStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status, adminReply } = req.body;
    const ticket = await prisma.supportTicket.update({
      where: { id },
      data: { status, ...(adminReply !== undefined ? { adminReply } : {}) },
    });
    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateWarrantyStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    const claim = await prisma.warrantyClaim.update({
      where: { id },
      data: { status },
    });
    res.json({ claim });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateServiceBooking(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    const booking = await prisma.serviceBooking.update({
      where: { id },
      data: { status },
    });
    res.json({ booking });
  } catch (err) {
    next(err);
  }
}

// ==================== PAYOUTS, CLOSING, SETTINGS & LOGS ====================

export async function adminListPayouts(_req, res, next) {
  try {
    const payouts = await prisma.payout.findMany({
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { requestedAt: 'desc' },
    });
    res.json({ payouts });
  } catch (err) {
    next(err);
  }
}

export async function adminProcessPayout(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status, utrNumber } = req.body;
    const payout = await prisma.payout.update({
      where: { id },
      data: {
        status,
        ...(utrNumber ? { utrNumber } : {}),
        processedAt: new Date(),
      },
    });
    await prisma.financialLedger.updateMany({
      where: { referenceId: String(id), category: 'Payout' },
      data: { status: status === 'Successful' ? 'Completed' : status },
    });
    await logAdminAction(req.admin.id, 'PROCESS_PAYOUT', `Payout #${id} -> ${status}`, req.ip);
    res.json({ payout });
  } catch (err) {
    next(err);
  }
}

export async function adminRunClosing(req, res, next) {
  try {
    const { closingType, periodLabel } = req.body;
    const eligible = await prisma.commission.aggregate({
      where: { status: 'Eligible' },
      _sum: { amount: true },
      _count: { id: true },
    });

    await prisma.commission.updateMany({
      where: { status: 'Eligible' },
      data: { status: 'Credited', closingDate: new Date() },
    });

    const log = await prisma.closingLog.create({
      data: {
        closingType: closingType || 'Daily',
        periodLabel: periodLabel || new Date().toISOString().slice(0, 10),
        totalAmount: Number(eligible._sum.amount || 0),
        recordsCount: eligible._count.id,
        runBy: req.admin.username,
      },
    });

    await logAdminAction(req.admin.id, 'RUN_CLOSING', `${closingType} closing completed`, req.ip);
    res.json({ closing: log });
  } catch (err) {
    next(err);
  }
}

export async function adminGetSettings(_req, res, next) {
  try {
    const settings = await prisma.setting.findMany();
    res.json({ settings: Object.fromEntries(settings.map((s) => [s.key, s.value])) });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateSettings(req, res, next) {
  try {
    const entries = Object.entries(req.body || {});
    for (const [key, value] of entries) {
      await prisma.setting.upsert({
        where: { key },
        update: { value: String(value) },
        create: { key, value: String(value) },
      });
    }
    await logAdminAction(req.admin.id, 'UPDATE_SETTINGS', `Updated ${entries.length} settings`, req.ip);
    res.json({ message: 'Settings updated' });
  } catch (err) {
    next(err);
  }
}

export async function adminGetMlmOverview(_req, res, next) {
  try {
    await prisma.rewardClaim.deleteMany({
      where: {
        rewardName: { in: ['Starter Milestone Gift', 'Silver Achiever Bonus'] },
      },
    });
    const [
      totalUnits,
      commissionAgg,
      profitAgg,
      sponsorAgg,
      salaryAgg,
      members,
      recentCommissions,
      recentProfitShares,
      recentSponsorBenefits,
      recentSalaryRanks,
      fundProgressList,
      rewardClaims,
    ] = await Promise.all([
      prisma.memberUnit.count(),
      prisma.commission.aggregate({ _sum: { amount: true }, _count: { id: true } }),
      prisma.profitSharing.aggregate({ _sum: { amount: true }, _count: { id: true } }),
      prisma.sponsorBenefit.aggregate({ _sum: { amount: true }, _count: { id: true } }),
      prisma.salaryRank.aggregate({ _sum: { salaryAmount: true }, _count: { id: true } }),
      prisma.user.findMany({
        select: {
          id: true,
          name: true,
          phone: true,
          referralCode: true,
          carryForward: true,
          referredBy: { select: { name: true, referralCode: true } },
          _count: { select: { units: true, referrals: true, commissionsEarned: true } },
        },
        orderBy: { id: 'desc' },
        take: 50,
      }),
      prisma.commission.findMany({
        include: {
          user: { select: { name: true, referralCode: true } },
          sourceUser: { select: { name: true, referralCode: true } },
        },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.profitSharing.findMany({
        include: { user: { select: { name: true, referralCode: true } } },
        orderBy: { createdAt: 'desc' },
        take: 25,
      }),
      prisma.sponsorBenefit.findMany({
        include: { user: { select: { name: true, referralCode: true } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.salaryRank.findMany({
        include: { user: { select: { name: true, referralCode: true } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      }),
      prisma.fundProgress.findMany({
        include: { user: { select: { name: true, phone: true, referralCode: true } } },
        orderBy: { updatedAt: 'desc' },
        take: 50,
      }),
      prisma.rewardClaim.findMany({
        include: { user: { select: { name: true, phone: true, referralCode: true } } },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);

    res.json({
      config: {
        unitValueInr: UNIT_VALUE_INR,
        profitSharePercent: PROFIT_SHARE_PERCENT,
        payoutDeductionPercent: PAYOUT_DEDUCTION_PERCENT,
        levelRates: LEVEL_COMMISSION_RATES,
        sponsorRates: SPONSOR_GENERATION_RATES,
        salaryRankTable: SALARY_RANKS,
        fundTiers: FUND_TIERS,
        lifeTimeRewards: LIFE_TIME_REWARDS,
      },
      summary: {
        totalUnits,
        totalCommissions: Number(commissionAgg._sum.amount || 0),
        totalCommissionEntries: commissionAgg._count.id || 0,
        totalProfitShared: Number(profitAgg._sum.amount || 0),
        totalSponsorBenefits: Number(sponsorAgg._sum.amount || 0),
        totalSalaryCredited: Number(salaryAgg._sum.salaryAmount || 0),
      },
      members,
      recentCommissions,
      recentProfitShares,
      recentSponsorBenefits,
      recentSalaryRanks,
      fundProgressList,
      rewardClaims,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminGetMemberUnitsDetail(req, res, next) {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid member id', 400);
    }

    const user = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        name: true,
        phone: true,
        email: true,
        referralCode: true,
        carryForward: true,
        createdAt: true,
        orders: {
          where: { status: { not: 'Cancelled' }, paymentStatus: 'Paid' },
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            orderNumber: true,
            total: true,
            status: true,
            paymentMethod: true,
            paymentStatus: true,
            createdAt: true,
          },
        },
        units: {
          orderBy: { unitNumber: 'asc' },
          select: {
            id: true,
            unitNumber: true,
            totalPaid: true,
            maxCap: true,
            isCompleted: true,
            createdAt: true,
            completedAt: true,
          },
        },
        profitShares: {
          orderBy: { createdAt: 'desc' },
          take: 20,
          select: {
            id: true,
            amount: true,
            month: true,
            status: true,
            createdAt: true,
          },
        },
      },
    });

    if (!user) throw new AppError('Member not found', 404);

    let runningCarry = 0;
    let totalPaidShopping = 0;
    const orderTimeline = user.orders.map((ord) => {
      const orderTotal = Number(ord.total || 0);
      const previousCarryForward = runningCarry;
      const combinedAmount = previousCarryForward + orderTotal;
      const unitsAwarded = Math.floor(combinedAmount / UNIT_VALUE_INR);
      const newCarryForward = combinedAmount % UNIT_VALUE_INR;
      runningCarry = newCarryForward;
      totalPaidShopping += orderTotal;
      return {
        ...ord,
        orderTotal,
        previousCarryForward,
        combinedAmount,
        unitsAwarded,
        newCarryForward,
      };
    });

    const currentCarryForward = Number(user.carryForward || 0);

    res.json({
      unitValueInr: UNIT_VALUE_INR,
      member: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        referralCode: user.referralCode,
        carryForward: currentCarryForward,
        remainingForNextUnit: Math.max(0, UNIT_VALUE_INR - currentCarryForward),
        totalUnits: user.units.length,
        totalPaidShopping,
        createdAt: user.createdAt,
      },
      orderTimeline,
      units: user.units,
      profitShares: user.profitShares,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminRunSalaryClosing(req, res, next) {
  try {
    const month = req.body?.month;
    const result = await runMonthlySalaryClosing(month);
    await logAdminAction(
      req.admin.id,
      'RUN_SALARY_CLOSING',
      `Salary closing for ${result.month}: ${result.creditedCount} members credited (₹${result.totalCredited})`,
      req.ip
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function adminRunFundClosing(req, res, next) {
  try {
    const month = req.body?.month;
    const result = await runMonthlyFundClosing(month);
    await logAdminAction(
      req.admin.id,
      'RUN_FUND_CLOSING',
      `Fund CTO closing for ${result.month}: ${result.creditedUsers} members credited (₹${result.totalDistributed})`,
      req.ip
    );
    res.json(result);
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateRewardStatus(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!['Approved', 'Delivered', 'Rejected'].includes(status)) {
      throw new AppError('Status must be Approved, Delivered, or Rejected', 400);
    }
    const existing = await prisma.rewardClaim.findUnique({ where: { id } });
    if (!existing) throw new AppError('Reward claim not found', 404);

    const updated = await prisma.rewardClaim.update({
      where: { id },
      data: { status },
    });
    await logAdminAction(
      req.admin.id,
      'UPDATE_REWARD_CLAIM',
      `Reward #${id} (${existing.tierLabel} - ${existing.rewardName}) -> ${status}`,
      req.ip
    );
    res.json({ claim: updated });
  } catch (err) {
    next(err);
  }
}

export async function adminGetLogs(req, res, next) {
  try {
    const roleFilter = String(req.query?.role || '').trim().toUpperCase();
    const adminIdFilter = req.query?.adminId ? Number(req.query.adminId) : null;
    const period = String(req.query?.period || (req.query?.today === 'true' ? 'today' : 'all')).trim().toLowerCase();
    const dateParam = String(req.query?.date || '').trim();

    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    let createdAtFilter;
    if (/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
      const dayStart = new Date(`${dateParam}T00:00:00.000Z`);
      const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);
      createdAtFilter = { gte: dayStart, lt: dayEnd };
    } else if (period === 'today') {
      createdAtFilter = { gte: startOfToday };
    } else if (period === '7days') {
      createdAtFilter = { gte: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000) };
    } else if (period === '30days') {
      createdAtFilter = { gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) };
    }

    const where = {
      ...(adminIdFilter ? { adminId: adminIdFilter } : {}),
      ...(createdAtFilter ? { createdAt: createdAtFilter } : {}),
      ...(roleFilter && ['SUPER_ADMIN', 'MANAGER', 'SUPPORT_STAFF', 'FINANCE'].includes(roleFilter)
        ? { admin: { role: roleFilter } }
        : {}),
    };

    const twelveHoursAgo = new Date(Date.now() - 12 * 60 * 60 * 1000);

    const [logs, todayLogs, recentLogins] = await Promise.all([
      prisma.adminLog.findMany({
        where,
        include: { admin: { select: { id: true, username: true, email: true, role: true } } },
        orderBy: { createdAt: 'desc' },
        take: 1000,
      }),
      prisma.adminLog.findMany({
        where: { createdAt: { gte: startOfToday } },
        include: { admin: { select: { id: true, username: true, role: true } } },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.adminLog.findMany({
        where: { action: 'ADMIN_LOGIN', createdAt: { gte: twelveHoursAgo } },
        include: { admin: { select: { id: true, username: true, email: true, role: true, isActive: true } } },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const roleCounts = { SUPER_ADMIN: 0, MANAGER: 0, SUPPORT_STAFF: 0, FINANCE: 0 };
    for (const l of todayLogs) {
      const r = l.admin?.role;
      if (r && Object.prototype.hasOwnProperty.call(roleCounts, r)) {
        roleCounts[r] += 1;
      }
    }

    const sessionMap = new Map();
    for (const l of recentLogins) {
      if (!l.admin?.isActive) continue;
      const devMatch = String(l.details || '').match(/Device:\s*(.+)$/);
      const device = devMatch ? devMatch[1].trim() : 'Browser Session';
      const ip = l.ip || '—';
      const key = `${l.adminId}|${device}|${ip}`;
      if (!sessionMap.has(key)) {
        sessionMap.set(key, {
          id: l.id,
          adminId: l.adminId,
          username: l.admin.username,
          email: l.admin.email,
          role: l.admin.role,
          device,
          ip,
          loginAt: l.createdAt,
        });
      }
    }

    res.json({
      logs,
      activeSessions: Array.from(sessionMap.values()),
      todaySummary: { totalToday: todayLogs.length, roleCounts },
    });
  } catch (err) {
    next(err);
  }
}

// ==================== WEBSITE CMS (BANNERS, PAGES, GALLERY, FAQS) ====================

export async function adminListBanners(_req, res, next) {
  try {
    const banners = await prisma.heroBanner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { updatedAt: 'desc' }],
    });
    res.json({ banners });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateBanner(req, res, next) {
  try {
    const { kicker, title, highlightText, description, buttonText, buttonRoute, sortOrder, isActive } = req.body;
    const imageUrl = req.file ? await getUploadedFileUrl(req.file) : req.body.imageUrl || '/image/Furniture.webp';
    const banner = await prisma.heroBanner.create({
      data: {
        kicker: kicker || 'MHA ONLINE SHOPPING',
        title,
        highlightText: highlightText || '',
        description,
        buttonText: buttonText || 'Shop Now →',
        buttonRoute: buttonRoute || '/shop',
        imageUrl,
        sortOrder: Number(sortOrder || 0),
        isActive: isActive !== undefined ? String(isActive) !== 'false' : true,
      },
    });
    await logAdminAction(req.admin.id, 'CREATE_BANNER', `Created hero banner #${banner.id}: ${title}`, req.ip);
    res.status(201).json({ banner });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateBanner(req, res, next) {
  try {
    const id = Number(req.params.id);
    const { kicker, title, highlightText, description, buttonText, buttonRoute, sortOrder, isActive } = req.body;
    const data = {};
    if (kicker !== undefined) data.kicker = kicker;
    if (title !== undefined) data.title = title;
    if (highlightText !== undefined) data.highlightText = highlightText;
    if (description !== undefined) data.description = description;
    if (buttonText !== undefined) data.buttonText = buttonText;
    if (buttonRoute !== undefined) data.buttonRoute = buttonRoute;
    if (sortOrder !== undefined) data.sortOrder = Number(sortOrder);
    if (isActive !== undefined) data.isActive = String(isActive) !== 'false' && isActive !== false;
    if (req.file) data.imageUrl = await getUploadedFileUrl(req.file);
    else if (req.body.imageUrl) data.imageUrl = req.body.imageUrl;

    const banner = await prisma.heroBanner.update({ where: { id }, data });
    await logAdminAction(req.admin.id, 'UPDATE_BANNER', `Updated hero banner #${id}`, req.ip);
    res.json({ banner });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteBanner(req, res, next) {
  try {
    const id = Number(req.params.id);
    await prisma.heroBanner.delete({ where: { id } });
    await logAdminAction(req.admin.id, 'DELETE_BANNER', `Deleted hero banner #${id}`, req.ip);
    res.json({ message: 'Banner deleted' });
  } catch (err) {
    next(err);
  }
}

export async function adminListSiteContent(_req, res, next) {
  try {
    const pages = await prisma.pageContent.findMany({ orderBy: { pageKey: 'asc' } });
    res.json({ pages });
  } catch (err) {
    next(err);
  }
}

export async function adminUpdateSiteContent(req, res, next) {
  try {
    const pageKey = req.params.pageKey;
    const { badge, title, subtitle, ctaText, ctaRoute } = req.body;
    const imageUrl = req.file ? await getUploadedFileUrl(req.file) : req.body.imageUrl;

    const page = await prisma.pageContent.upsert({
      where: { pageKey },
      update: {
        ...(badge !== undefined ? { badge } : {}),
        ...(title !== undefined ? { title } : {}),
        ...(subtitle !== undefined ? { subtitle } : {}),
        ...(ctaText !== undefined ? { ctaText } : {}),
        ...(ctaRoute !== undefined ? { ctaRoute } : {}),
        ...(imageUrl ? { imageUrl } : {}),
      },
      create: {
        pageKey,
        badge: badge || '',
        title: title || pageKey,
        subtitle: subtitle || '',
        ctaText: ctaText || '',
        ctaRoute: ctaRoute || '',
        imageUrl: imageUrl || '/image/AllEle.webp',
      },
    });
    await logAdminAction(req.admin.id, 'UPDATE_PAGE_CONTENT', `Updated page content: ${pageKey}`, req.ip);
    res.json({ page });
  } catch (err) {
    next(err);
  }
}

export async function adminListGallery(_req, res, next) {
  try {
    const items = await prisma.galleryItem.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ items });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateGalleryItem(req, res, next) {
  try {
    const { type, title, category, description, location, videoUrl } = req.body;
    const imageUrl = req.file ? await getUploadedFileUrl(req.file) : req.body.imageUrl;
    const item = await prisma.galleryItem.create({
      data: {
        type: type || 'photo',
        title,
        category: category || '',
        description: description || '',
        location: location || '',
        videoUrl: videoUrl || '',
        imageUrl: imageUrl || '',
        isApproved: true,
      },
    });
    res.status(201).json({ item });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteGalleryItem(req, res, next) {
  try {
    await prisma.galleryItem.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'Gallery item deleted' });
  } catch (err) {
    next(err);
  }
}

export async function adminUpsertFaq(req, res, next) {
  try {
    const { id, question, answer, sortOrder } = req.body;
    const faq = id
      ? await prisma.faq.update({
          where: { id: Number(id) },
          data: { question, answer, sortOrder: Number(sortOrder || 0) },
        })
      : await prisma.faq.create({
          data: { question, answer, sortOrder: Number(sortOrder || 0) },
        });
    res.json({ faq });
  } catch (err) {
    next(err);
  }
}

export async function adminDeleteFaq(req, res, next) {
  try {
    await prisma.faq.delete({ where: { id: Number(req.params.id) } });
    res.json({ message: 'FAQ deleted' });
  } catch (err) {
    next(err);
  }
}
