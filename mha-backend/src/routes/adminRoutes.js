import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import {
  adminLogin,
  adminGoogleLogin,
  adminFirebaseLogin,
  adminSendResetOtp,
  adminResetPassword,
  adminRegister,
  adminGetMe,
  adminChangePassword,
  adminUpdateProfile,
  adminListStaff,
  adminGetStaffDetail,
  adminUpdateStaff,
  adminDeleteStaff,
  getDashboardStats,
  adminListProducts,
  adminCreateProduct,
  adminBulkImportProducts,
  adminUpdateProduct,
  adminDeleteProduct,
  adminListTrashedProducts,
  adminRestoreProduct,
  adminPermanentDeleteProduct,
  adminUpsertCategory,
  adminListOrders,
  adminShipOrderViaShiprocket,
  adminTrackShiprocketOrder,
  adminUpdateOrderStatus,
  adminRefundOrder,
  adminListUsers,
  adminGetUserDetail,
  adminToggleUserBlock,
  adminListKycQueue,
  adminReviewKyc,
  adminDeleteKyc,
  adminListOffers,
  adminUpsertOffer,
  adminDeleteOffer,
  adminManageGallery,
  adminListSupport,
  adminUpdateTicketStatus,
  adminUpdateWarrantyStatus,
  adminUpdateServiceBooking,
  adminListPayouts,
  adminProcessPayout,
  adminRunClosing,
  adminGetSettings,
  adminUpdateSettings,
  adminGetMlmOverview,
  adminGetMemberUnitsDetail,
  adminRunSalaryClosing,
  adminRunFundClosing,
  adminUpdateRewardStatus,
  adminGetLogs,
  adminListBanners,
  adminCreateBanner,
  adminUpdateBanner,
  adminDeleteBanner,
  adminListSiteContent,
  adminUpdateSiteContent,
  adminListGallery,
  adminCreateGalleryItem,
  adminDeleteGalleryItem,
  adminUpsertFaq,
  adminDeleteFaq,
} from '../controllers/adminController.js';
import { requireAdmin, requirePermission } from '../middleware/adminAuth.js';
import { upload } from '../middleware/upload.js';
import { cacheDelPattern } from '../config/redis.js';

const router = Router();

const adminLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many admin login attempts. Please wait 15 minutes.' },
});

router.post('/login', adminLoginLimiter, adminLogin);
router.post('/google-login', adminLoginLimiter, adminGoogleLogin);
router.post('/firebase-login', adminLoginLimiter, adminFirebaseLogin);
router.post('/forgot-password/send-otp', adminLoginLimiter, adminSendResetOtp);
router.post('/forgot-password/reset', adminLoginLimiter, adminResetPassword);

router.use(requireAdmin);
router.use((req, res, next) => {
  if (req.method !== 'GET') {
    res.on('finish', () => {
      if (res.statusCode < 400) cacheDelPattern('mha:*');
    });
  }
  next();
});
router.get('/me', adminGetMe);
router.put('/profile', adminUpdateProfile);
router.put('/change-password', adminChangePassword);
router.post('/register', requirePermission('*'), adminRegister);
router.get('/staff', requirePermission('*'), adminListStaff);
router.get('/staff/:id/details', requirePermission('*'), adminGetStaffDetail);
router.put('/staff/:id', requirePermission('*'), adminUpdateStaff);
router.delete('/staff/:id', requirePermission('*'), adminDeleteStaff);
router.get('/dashboard', getDashboardStats);

const uploadProductMedia = upload.fields([
  { name: 'image', maxCount: 1 },
  { name: 'extraImages', maxCount: 8 },
  { name: 'video', maxCount: 1 },
]);

router.get('/products', requirePermission('products'), adminListProducts);
router.get('/products/trash', requirePermission('products'), adminListTrashedProducts);
router.post('/products', requirePermission('products'), uploadProductMedia, adminCreateProduct);
router.post('/products/bulk', requirePermission('products'), adminBulkImportProducts);
router.post('/products/:id/restore', requirePermission('products'), adminRestoreProduct);
router.put('/products/:id', requirePermission('products'), uploadProductMedia, adminUpdateProduct);
router.delete('/products/:id', requirePermission('products'), adminDeleteProduct);
router.delete('/products/:id/permanent', requirePermission('products'), adminPermanentDeleteProduct);
router.post('/categories', requirePermission('categories'), upload.single('image'), adminUpsertCategory);

router.get('/orders', requirePermission('orders'), adminListOrders);
router.post('/orders/:id/shiprocket', requirePermission('orders'), adminShipOrderViaShiprocket);
router.get('/orders/:id/shiprocket/track', requirePermission('orders'), adminTrackShiprocketOrder);
router.put('/orders/:id', requirePermission('orders'), adminUpdateOrderStatus);
router.post('/orders/:id/refund', requirePermission('orders'), adminRefundOrder);

router.get('/users', requirePermission('users'), adminListUsers);
router.get('/users/:id', requirePermission('users'), adminGetUserDetail);
router.put('/users/:id/block', requirePermission('users'), adminToggleUserBlock);
router.get('/kyc', requirePermission('kyc'), adminListKycQueue);
router.put('/kyc/:userId', requirePermission('kyc'), adminReviewKyc);
router.delete('/kyc', requirePermission('kyc'), adminDeleteKyc);
router.delete('/kyc/:id', requirePermission('kyc'), adminDeleteKyc);

router.get('/offers', requirePermission('offers'), adminListOffers);
router.post('/offers', requirePermission('offers'), upload.single('banner'), adminUpsertOffer);
router.delete('/offers/:id', requirePermission('offers'), adminDeleteOffer);
router.put('/gallery/:id', requirePermission('gallery'), adminManageGallery);
router.get('/support', requirePermission('support'), adminListSupport);
router.put('/support/:id', requirePermission('support'), adminUpdateTicketStatus);
router.put('/warranty/:id', requirePermission('support'), adminUpdateWarrantyStatus);
router.put('/service-bookings/:id', requirePermission('support'), adminUpdateServiceBooking);

router.get('/payouts', requirePermission('finance'), adminListPayouts);
router.put('/payouts/:id', requirePermission('finance'), adminProcessPayout);
router.post('/closing', requirePermission('finance'), adminRunClosing);
router.post('/salary-closing', requirePermission('finance'), adminRunSalaryClosing);
router.post('/fund-closing', requirePermission('finance'), adminRunFundClosing);
router.put('/rewards/:id', requirePermission('finance'), adminUpdateRewardStatus);
router.get('/mlm-overview', adminGetMlmOverview);
router.get('/mlm-overview/member/:id', adminGetMemberUnitsDetail);

router.get('/settings', requirePermission('settings'), adminGetSettings);
router.put('/settings', requirePermission('settings'), adminUpdateSettings);
router.get('/logs', requirePermission('logs'), adminGetLogs);

// Website CMS Management
router.get('/banners', requirePermission('settings'), adminListBanners);
router.post('/banners', requirePermission('settings'), upload.single('image'), adminCreateBanner);
router.put('/banners/:id', requirePermission('settings'), upload.single('image'), adminUpdateBanner);
router.delete('/banners/:id', requirePermission('settings'), adminDeleteBanner);

router.get('/site-content', requirePermission('settings'), adminListSiteContent);
router.put('/site-content/:pageKey', requirePermission('settings'), upload.single('image'), adminUpdateSiteContent);

router.get('/gallery', requirePermission('gallery'), adminListGallery);
router.post('/gallery', requirePermission('gallery'), upload.single('image'), adminCreateGalleryItem);
router.delete('/gallery/:id', requirePermission('gallery'), adminDeleteGalleryItem);

router.post('/faqs', requirePermission('support'), adminUpsertFaq);
router.delete('/faqs/:id', requirePermission('support'), adminDeleteFaq);

export default router;
