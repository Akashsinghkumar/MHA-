# MHA Online Shopping — Full-Stack E-Commerce Platform

Complete multi-app e-commerce, MLM/referral, CMS, and admin management platform for **MHA Online Shopping** (Furniture, Electronics, EV Scooters & Accessories).

---

## 🌐 Live Links

| Service | Platform | URL |
| :--- | :--- | :--- |
| **Public Website (Primary)** | Cloudflare Workers | https://mha.akashsingh91554.workers.dev |
| **Public Website (Mirror)** | Railway | https://melodious-passion-production-30694a3f.up.railway.app |
| **Customer Login / Register** | Cloudflare Workers | https://mha.akashsingh91554.workers.dev/login |
| **Admin Panel** | Railway | https://poetic-serenity-production-832dac33.up.railway.app/login |
| **Backend API** | Railway | https://mha-production-c977c1c9.up.railway.app |
| **Backend Health Check** | Railway | https://mha-production-c977c1c9.up.railway.app/health |
| **GitHub Repository** | GitHub | https://github.com/Akashsinghkumar/MHA- |

---

## 💻 Local Development Setup

| App | Folder | Local URL | Command |
| :--- | :--- | :--- | :--- |
| **Public Website** | `MHA/` | http://127.0.0.1:5174 | `npm --prefix MHA run dev` |
| **Admin Panel** | `mha-admin-panel/` | http://127.0.0.1:5175 | `npm --prefix mha-admin-panel run dev` |
| **Backend API** | `mha-backend/` | http://127.0.0.1:5000 | `npm --prefix mha-backend run start` |

Production root build (for Cloudflare Workers `./dist`):
```bash
npm run build
```

---

## 🧱 Architecture & Tech Stack

- **Public Storefront (`MHA/`):** React, React Router, Vite, Responsive CSS, SEO (`robots.txt`, `sitemap.xml`, Open Graph, JSON-LD).
- **Admin Panel (`mha-admin-panel/`):** React, React Router, Vite, Light/White Responsive UI.
- **Backend API (`mha-backend/`):** Node.js, Express, Prisma ORM, JWT Auth, `bcryptjs`, `express-rate-limit`, `helmet`, `multer`, `nodemailer`, `ioredis` (optional cache).
- **Database:** PostgreSQL (Railway Postgres in production / Neon Postgres for local dev).
- **Media Storage:** Cloudinary (persistent image/PDF uploads for products, banners, gallery, and KYC).
- **Email OTP:** Google Apps Script Webhook (`GMAIL_WEBHOOK_URL`) / Brevo / Resend / SMTP.
- **Payments:** Razorpay Checkout + HMAC-SHA256 verification + Refund API.

---

## ✅ Key Features

### Public Website (`MHA/`)
- **Catalog & Search:** 43 products across Furniture, Electronics, EV Scooters, and Accessories with category-aware smart search routing (`electric` → `/electronics`, product names → matching section).
- **Auth & OTP:** Split-card Register/Login with Email, SMS, or WhatsApp OTP, optional Referral Code tracking (`?ref=CODE`), Login via OTP, and Forgot Password via OTP.
- **Customer Portal (`/member`):** Login-protected My Account showing only the logged-in user's orders (with Cancel & Return/Refund requests), Units, Referral Tree, Ledger, Payouts, and full KYC submission (PAN, Aadhaar last 4, Bank/IFSC, PAN/ID & Bank Proof uploads, Consent).
- **Compliance Pages:** `/privacy-policy`, `/terms`, `/shipping-refund-policy`.

### Admin Panel (`mha-admin-panel/`)
- **Owner & Staff Security:** Super-Admin-only staff creation, Edit/Disable/Delete admin accounts, Change Password, Owner Profile/2FA Email, Forgot Admin Password via OTP, Failed Login Audit Logs, and Rate Limiting.
- **Store Management:** Dashboard & Reports, Website CMS, Gallery Management (approve/hide/delete), Member & KYC Approval (with document preview), Product Management, Order Management (with Razorpay Refunds), Offers Management, Payouts & Closing, Support Center (Tickets, Warranty, Service Bookings, FAQs), and Settings & Logs.

---

## 🔑 Required Backend Environment Variables (`mha-backend`)

- **Core:** `DATABASE_URL`, `PORT`, `NODE_ENV`, `JWT_SECRET`, `ADMIN_JWT_SECRET`, `PUBLIC_SITE_URL`, `ADMIN_PANEL_URL`
- **Cloudinary:** `STORAGE_PROVIDER=cloudinary`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
- **Email OTP:** `GMAIL_WEBHOOK_URL`, `GMAIL_WEBHOOK_SECRET` *(or `BREVO_API_KEY` / `RESEND_API_KEY`)*
- **SMS / WhatsApp OTP (Optional):** `FAST2SMS_API_KEY` / `MSG91_*` / `TWILIO_*` / `WHATSAPP_CLOUD_TOKEN`
- **Razorpay (Optional until live):** `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`
- **Redis Cache (Optional):** `REDIS_URL`

---

## 📝 Recent Updates Changelog

- **Dec 2026:**
  - Renamed storefront folder to `MHA/` and added MHA logo `favicon.png` to both Public Website and Admin Panel.
  - Restricted `My Account` (`/member`) visibility and access strictly to authenticated users.
  - Added optional Redis (`ioredis`) caching for products, banners, site content, and offers with auto-invalidation.
- **Nov 2026:**
  - Deployed Backend (`MHA-`), Postgres, Admin Panel (`poetic-serenity`), and Frontend (`melodious-passion` + Cloudflare Workers).
  - Implemented split-card Customer & Admin Auth with Email/SMS/WhatsApp OTP, Google Apps Script direct Gmail OTP, Forgot Password, and Referral tracking.
  - Added Cloudinary persistent uploads, full KYC document upload + Admin preview, Customer Returns & Razorpay Refunds, Support Center, Gallery Management, White Responsive Admin UI, Technical SEO, and Policy pages.
