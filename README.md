# MUSKAN COLLECTION — Luxury Indian Ethnic & Bridal Wear

> **Trusted Boutique Since 2015**  
> **Founder:** Piyush Jethani  
> **Location:** Mumbai, Maharashtra, India  
> **Tagline:** *Elegance in Every Thread*

---

## 1. Executive Summary

**Muskan Collection** is a premium full-stack women’s ethnic and luxury western wear e-commerce website designed for high-conversion retail and personalized bridal concierge services.

### Core Business Model & Decisions:
- **Currency & Locale:** Indian Rupees (₹, INR), `en-IN` number formatting (`₹1,45,000`).
- **Payment Model:** Frictionless **Guest Checkout** (no forced customer login). Orders are confirmed manually via phone and WhatsApp with support for Cash on Delivery (COD) and manual payments.
- **Customer Identity:** Identified primarily by 10-digit mobile number with order tracking and history.
- **Admin Security:** Role-based access control (`SUPER_ADMIN`, `STAFF`) secured with HTTP-only JWT cookies and bcrypt (salt cost 12).
- **Architecture:** JavaScript only (`.js` / `.jsx`), pure ES Modules (`"type": "module"`), zero TypeScript.

---

## 2. Tech Stack

### Frontend (`/frontend`)
- **Framework:** Next.js 14+ (App Router)
- **UI & Styling:** React 18, Tailwind CSS, shadcn/ui design patterns, Lucide React icons
- **State Management:** Zustand with `persist` middleware (Cart, Wishlist)
- **Animation:** Framer Motion (subtle entrance fades, splash screen, drawer transitions)
- **Forms & Validation:** React Hook Form, Zod
- **Data Fetching:** Axios, Next.js Server Components, SWR-ready patterns
- **Typography:** Cormorant Garamond / Playfair Display (Serif Headings) & Inter (UI/Body)
- **Toasts:** Sonner

### Backend (`/backend`)
- **Runtime:** Node.js, Express.js (ES Modules)
- **Database & ORM:** MySQL 8, Prisma ORM
- **Authentication:** JWT stored in secure HTTP-only cookies, bcryptjs (cost 12)
- **Validation:** Zod schemas
- **Security:** Helmet, CORS, Express-Rate-Limit, HPP
- **Media:** Cloudinary (Signed Direct Client Uploads via backend signature generation)
- **Notifications:** Nodemailer (SMTP / Gmail / Resend ready)
- **Testing:** Vitest, Supertest (76 automated tests across 6 test suites)

---

## 3. Design System & Tokens

Recreated from the primary collage design reference (`primary-design-collage.jpg`):

| Token | Hex Value | Application |
|---|---|---|
| `blush` | `#FCE8EF` | Soft backgrounds, splash card, drawer highlights |
| `rose-light` | `#F6DDE5` | Badges, card borders, subtle hover tints |
| `rose-gold` | `#B76E79` | Accents, links, secondary icons |
| `deep-rose` | `#853E56` | Subheadings, top bar labels, small text |
| `burgundy` | `#9B2C4B` | Primary buttons, announcement bar, footer, logo serif wordmark |
| `champagne` | `#D4AF37` | Gold divider lines, stars, MC monogram, luxury highlights |
| `offwhite` | `#FAF8F5` | Main body & store page backgrounds |
| `ink` | `#222222` | Primary body typography |

---

## 4. Monorepo Directory Layout

```
MC1/
├── .env.example                     # Root environment variable documentation
├── package.json                     # Monorepo task orchestration scripts
├── README.md                        # Complete project documentation
├── backend/
│   ├── .env                         # Backend environment configuration (git-ignored)
│   ├── .env.example
│   ├── package.json
│   ├── prisma/
│   │   ├── schema.prisma            # 29 Prisma models & relations
│   │   ├── migrations/              # Production SQL migrations
│   │   └── seed.js                  # 24 catalog products, sizes, colors, admin user
│   ├── scripts/
│   │   └── verify-phase7.js         # Operations verification script
│   ├── src/
│   │   ├── server.js                # Express app initialization & server bootstrap
│   │   ├── config/                  # Prisma client, Cloudinary, Nodemailer
│   │   ├── controllers/             # Products, Orders, Admin, Auth, Media, etc.
│   │   ├── middleware/              # Auth, RBAC, error handling, rate limiting
│   │   ├── routes/                  # Modular REST routers
│   │   ├── utils/                   # Standardized JSON response & error wrappers
│   │   └── validators/              # Zod validation schemas
│   └── tests/                       # 6 Vitest test suites (76 tests passing)
│       ├── admin-modules.test.js
│       ├── admin-products.test.js
│       ├── auth.test.js
│       ├── orders.test.js
│       ├── products.test.js
│       └── storefront.test.js
└── frontend/
    ├── .env.local                   # Frontend local variables (git-ignored)
    ├── .env.example
    ├── package.json
    ├── tailwind.config.js           # Design tokens, palette, and typography
    ├── middleware.js                # Admin route session protection
    ├── app/
    │   ├── layout.js                # Root layout (fonts, toaster, viewport)
    │   ├── sitemap.js               # Dynamic XML sitemap generator
    │   ├── robots.js                # Dynamic robots.txt
    │   ├── (store)/                 # Customer-facing storefront
    │   │   ├── page.js              # Luxury homepage
    │   │   ├── collections/         # Filterable catalog view
    │   │   ├── new-arrivals/        # New arrivals curation
    │   │   ├── trending/            # Best-seller & trending outfits
    │   │   ├── sale/                # Festive sale & discounts
    │   │   ├── search/              # Real-time search with suggestions
    │   │   ├── category/[slug]/     # Dynamic category pages (e.g. Lehengas, Sarees)
    │   │   ├── product/[slug]/      # High-conversion PDP (zoom, swatches, PIN check)
    │   │   ├── festival/            # All festival portals (Diwali, Eid, Navratri)
    │   │   ├── festival/[slug]/     # Single festival landing page
    │   │   ├── occasion/[slug]/     # Single occasion page (Wedding, Sangeet, etc.)
    │   │   ├── videos/              # Video showcase with "Shop This Look"
    │   │   ├── cart/                # Dedicated cart page
    │   │   ├── checkout/            # Guest checkout with atomic order placement
    │   │   ├── order-success/[orderNumber]/ # Post-checkout receipt & WhatsApp link
    │   │   ├── track-order/         # Privacy-protected phone + order tracking
    │   │   ├── wishlist/            # Persistent wishlist
    │   │   ├── contact/             # Google Maps, WhatsApp, and inquiry form
    │   │   ├── about/               # Boutique heritage & founder story
    │   │   ├── privacy-policy/
    │   │   ├── terms/
    │   │   ├── return-policy/
    │   │   └── shipping-policy/
    │   └── admin/
    │       ├── login/               # Secure admin login form
    │       └── dashboard/           # Full management suite (11 modules)
    ├── components/
    │   ├── store/                   # Header, Footer, Splash, Cards, Modals, Drawers
    │   └── ui/                      # Base buttons, dialogs, inputs, sheets
    ├── services/                    # Axios API client, auth service, admin service
    └── store/                       # Zustand persist stores (cartStore, wishlistStore)
```

---

## 5. Getting Started & Installation

### Prerequisites
- **Node.js:** v18.x or v20.x+
- **npm:** v9.x or v10.x+
- **MySQL:** MySQL 8.x running locally or on a remote server

### 1. Clone the Repository
```bash
git clone <repository_url>
cd MC1
```

### 2. Install Dependencies
```bash
# Install backend dependencies
npm install --prefix backend

# Install frontend dependencies
npm install --prefix frontend
```

### 3. Configure Database & Environment Variables
Copy `.env.example` to `.env` in both packages:
```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

Ensure `DATABASE_URL` in `backend/.env` points to your MySQL 8 instance:
```env
DATABASE_URL=mysql://root:root123@localhost:3307/muskancollection
```

### 4. Run Migrations & Seed Database
```bash
# Run database migrations
npm run db:migrate --prefix backend

# Seed the database with categories, 24 products, and default admin
npm run db:seed --prefix backend
```

---

## 6. Running the Application

### Development Mode
Open two separate terminal tabs:

```bash
# Terminal 1: Backend API (http://localhost:5000)
npm run dev:backend

# Terminal 2: Next.js Frontend (http://localhost:3000)
npm run dev:frontend
```

### Production Build & Launch
```bash
# Build the frontend for production
npm run build:frontend

# Start frontend in production
npm run start --prefix frontend

# Start backend in production
npm start --prefix backend
```

---

## 7. Default Credentials & Access

### Storefront
- **URL:** `http://localhost:3000`
- **Guest Checkout:** No customer account required. Enter mobile number, name, and address to place orders.

### Admin Dashboard
- **URL:** `http://localhost:3000/admin/login`
- **Default Email:** `admin@muskancollection.com`
- **Default Password:** `ChangeThisNow!123`
- **Role:** `SUPER_ADMIN`

*(Note: Change this password immediately upon first production setup in Admin Settings).*

---

## 8. Cloudinary Signed Upload Setup

Media management integrates with Cloudinary using **Signed Direct Client Uploads**:
1. Client requests a cryptographic signature from `POST /api/admin/media/signature`.
2. Backend signs the timestamp and parameters using the API Secret.
3. Client uploads directly to Cloudinary via HTTPS multipart form data (no binary burden on the Express server).
4. Client logs the resulting `publicId`, `secure_url`, and dimensions to `POST /api/admin/media`.

Configured Cloudinary Credentials:
- **Cloud Name:** `muskancollection`
- **API Key:** *(configured in `backend/.env`)*
- **API Secret:** Configured in `backend/.env`

---

## 9. Key Architectural Highlights

### 1. Atomic Order Placement & Tamper Protection
- Orders are submitted to `POST /api/orders` inside an ACID `prisma.$transaction`.
- **Price Tamper Defense:** Any item price sent by the client is discarded. Real product prices and active discounts are retrieved fresh from the database.
- **Stock Decrement:** Variant stock is checked and decremented atomically. If stock is insufficient, the entire transaction rolls back.
- **Coupon Rules:** Validates minimum order amounts, customer usage limits, and maximum discount caps before applying deductions.

### 2. Cancellation Stock Restoration
- In `PATCH /api/admin/orders/:id/status`, if an order transitions to `CANCELLED`, variant stock is automatically incremented back and `soldCount` is decremented.

### 3. Privacy-Protected Order Tracking
- `GET /api/orders/track` requires both the **Order Number** and the matching **Customer Phone Number**, preventing unauthorized scraping of customer details.

### 4. 1-Click WhatsApp Concierge
- Integrated into PDP, Order Success receipts, Admin Orders drawer, Customer Inquiries, and the Video Showcase ("Shop This Look"). Formats pre-composed WhatsApp messages sent directly to `+91 98765 43210`.

---

## 10. Automated Test Suites

The backend includes 76 automated tests written with **Vitest** and **Supertest**:

```bash
# Run all test suites
npm test
```

### Test Suite Summary:
1. `tests/products.test.js`: Multi-facet filtering, sorting, price range, search suggestions, PDP, and PIN delivery check.
2. `tests/orders.test.js`: Atomic checkout transaction, stock deduction, price tamper defense, and order tracking.
3. `tests/admin-products.test.js`: Admin authentication, product CRUD, and Cloudinary upload signature generation.
4. `tests/admin-modules.test.js`: Order status pipelines, tracking updates, customer analytics, enquiry management, and coupons.
5. `tests/auth.test.js`: JWT in HTTP-only cookies, password hashing, and RBAC protection.
6. `tests/storefront.test.js`: Festival collections, occasion curation, video reels, contact inquiries, and shop settings.

---

## 11. Environment Variable Reference

### Backend (`backend/.env`)
| Variable | Description | Default |
|---|---|---|
| `PORT` | Backend server port | `5000` |
| `NODE_ENV` | Environment (`development` / `production`) | `development` |
| `DATABASE_URL` | MySQL connection string | `mysql://root:root123@localhost:3307/muskancollection` |
| `JWT_SECRET` | Secret key for signing admin JWT cookies | *(random string)* |
| `JWT_EXPIRES_IN` | Token expiration duration | `7d` |
| `FRONTEND_URL` | Allowed CORS origin | `http://localhost:3000` |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary account cloud name | `muskancollection` |
| `CLOUDINARY_API_KEY` | Cloudinary API key | *(configured in `backend/.env`)* |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret | *(secret)* |
| `EMAIL_HOST` | SMTP server host | `smtp.gmail.com` |
| `EMAIL_PORT` | SMTP server port | `587` |
| `EMAIL_USER` | SMTP username | *(optional)* |
| `EMAIL_PASSWORD` | SMTP password / App password | *(optional)* |
| `ADMIN_NOTIFY_EMAIL` | Destination email for order alerts | `admin@muskancollection.com` |

### Frontend (`frontend/.env.local`)
| Variable | Description | Default |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | Backend API base URL | `http://localhost:5000/api` |
| `NEXT_PUBLIC_SITE_URL` | Frontend canonical URL for sitemaps | `http://localhost:3000` |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for client uploads | `muskancollection` |

---

## 12. Production Deployment Notes

1. **Database:** Deploy on AWS RDS (MySQL 8), PlanetScale, or a dedicated MySQL instance. Run `npx prisma migrate deploy` in your CI/CD pipeline.
2. **Backend:** Deploy on Railway, Render, Fly.io, or an Ubuntu VPS via PM2:
   ```bash
   pm2 start src/server.js --name "muskan-backend"
   ```
3. **Frontend:** Deploy on Vercel or an Ubuntu VPS via Node.js/PM2:
   ```bash
   npm run build
   pm2 start npm --name "muskan-frontend" -- start
   ```
4. **HTTPS:** Configure an SSL certificate (Let's Encrypt / Cloudflare). Ensure `secure: true` and `sameSite: 'none'` in cookie settings for cross-domain deployments.

---

## 13. License & Credits

- **Boutique Owner:** Piyush Jethani
- **Atelier:** Muskan Collection, Fashion Street, Mumbai, India
- **Year of Establishment:** 2015
- **Copyright:** &copy; 2026 Muskan Collection. All Rights Reserved.
