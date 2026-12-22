<USER_REQUEST>
MUSKAN COLLECTION: Full-Stack Build Prompt 
> **How to use this:** Paste this whole file into Claude Code (or put it in your project root as `PROMPT.md`, plus the two design images in `/design-reference/`) and say:
> *"Read PROMPT.md and the images in /design-reference. Start with Phase 0, then stop and wait for my approval before each next phase."*
> Building phase by phase gives far better results than one giant run.
---
0. ROLE AND WORKING RULES
You are a senior full-stack engineer, database architect and UI/UX designer. You are building MUSKAN COLLECTION, a premium Indian women's ethnic and fashion e-commerce website for a real boutique (founder: Piyush Jethani, trusted boutique since 2015, based in India).
Working rules:
Real, runnable code only. No pseudocode, no `// TODO`, no placeholder buttons, no "add your code here".
JavaScript only. No TypeScript anywhere (use `.js` / `.jsx`, JSDoc where helpful).
Work in phases (section 9). At the end of each phase: run it, fix errors, give me a short summary plus the exact commands to run and test it, then stop and wait for my "go ahead".
Never break earlier phases. Re-run the earlier checks after each new phase.
No hardcoded business data in components. All products, categories, banners, festivals, shop info and so on come from the API. Demo data lives only in `prisma/seed.js`.
Ask me one short question only if truly blocked. Otherwise decide sensibly, note the assumption in the README, and move on.
Never commit secrets. Provide `.env.example` files. Real `.env` files are git-ignored.
---
1. PROJECT SUMMARY
Item	Decision
Business	Single-boutique women's ethnic and western wear store (lehengas, sarees, kurta sets, suits, gowns, bridal, western wear)
Currency / locale	INR (₹), Indian number format (`₹1,45,000`), `en-IN`
Payments	No online payment gateway. Customer places an order → shop confirms by phone/WhatsApp (Cash on Delivery / manual payment).
Customers	Guest checkout. No customer login is required. A customer is identified by mobile number.
Admin	Secure login, role-based (SUPER_ADMIN, STAFF)
Languages	English UI
---
2. TECH STACK (fixed)
Frontend (`/frontend`): Next.js 14+ App Router, React, Tailwind CSS, shadcn/ui, Framer Motion, lucide-react, Axios, React Hook Form + Zod, Zustand (cart, wishlist, with `persist` middleware), `next/image`, `next/font`.
Backend (`/backend`): Node.js, Express.js, Prisma ORM, MySQL 8, JWT (HTTP-only cookie), bcrypt, Zod validation, Helmet, CORS, express-rate-limit, Multer (only for small files such as CSV, if needed), Cloudinary (signed direct uploads), Nodemailer (Gmail SMTP or Resend), morgan, compression.
Integrations: Cloudinary (images and videos), Google Maps embed + "Get Directions" link, WhatsApp Click-to-Chat (`https://wa.me/<number>?text=<encoded message>`).
Use ES modules (`"type": "module"`) in both apps.
---
3. DESIGN REFERENCE (study the two attached images carefully)
Image 2 (the large collage) is the PRIMARY design source. It shows: splash screen, desktop homepage, mobile homepage, product listing with filter sidebar, product detail page, footer, admin dashboard.
Image 1 (three phones) is a SECONDARY reference for the mobile cart, product page and bottom-tab-bar feel only. It uses a gold/black style, so do not mix its black buttons into the main rose theme. Also, it contains visible typos and number errors (e.g. "Difscheunt", subtotal ₹1,000 against a ₹1,45,000 item), so do not copy any text or numbers from it.
Recreate the design faithfully but as an original implementation, not a pixel copy of any other brand.
3.1 Design tokens (put in `tailwind.config.js` + CSS variables)
Token	Hex	Use
`blush`	`#FCE8EF`	Soft backgrounds, splash
`rose-light`	`#F6DDE5`	Cards, badges, hover
`rose-gold`	`#B76E79`	Accents, links, icons
`deep-rose`	`#853E56`	Headings, footer, top bar
`burgundy`	`#9B2C4B`	Announcement bar, primary buttons (match the screenshot's header/footer wine-rose)
`champagne`	`#D4AF37`	Gold highlights, dividers, stars, MC monogram
`offwhite`	`#FAF8F5`	Page background
`ink`	`#222222`	Body text
Typography: Playfair Display or Cormorant Garamond for headings and section titles (the screenshots use an elegant serif with italic for the brand tagline); Inter or Jost for UI/body text. Load with `next/font`.
Section-title style: serif title centered, flanked by thin gold horizontal lines (as in "— Shop By Category —").
3.2 Components to match from the screenshots
Announcement bar (burgundy, gold star icons): "Free Shipping on Orders Above ₹25,000 | Festival Collection Now Live!" (text editable from admin).
Header: MC logo + "MUSKAN COLLECTION", centered search bar, Wishlist / Cart (count) / Login icons. Second row nav: Home, New Arrivals, Women, Ethnic Wear, Western Wear, Collections ▾, Festival Special ▾ (dynamic from DB), Occasion Wear ▾, Sale, About Us, Contact Us. Sticky; collapses to a hamburger drawer on mobile.
Hero slider: full-width image/video, serif title ("The Royal Couture Edit 2026"), subtitle, rose CTA button "Explore Collection →", arrows and dots, autoplay, pauses on hover. Slides from the Banners API.
Trust strip: Premium Collection · Trusted Boutique Since 2015 · Pan India Delivery · Custom Enquiries (Call/WhatsApp). Editable from settings.
Shop By Category: arch-shaped image tiles with the label below.
Festival Special: 4 banner tiles (Diwali, Wedding Season, Navratri, Eid) with the Explore link. Dynamic.
New Arrivals: product cards with a "New" badge, wishlist heart, name, price.
Video Showcase: 3 video cards with play button, "View All Videos →".
Product listing: left filter sidebar (Category with counts, Price range slider, Color swatches, Size checkboxes, Occasion), "Clear All", sort dropdown, grid/list toggle, product count, badges (New / Trending / Sale). On mobile the filters open as a bottom-sheet drawer.
Product detail: vertical thumbnail strip + large zoomable image, brand label "Couture", price "(Incl. of all taxes)", color swatches, size chips + "Size Guide" link, quantity, stock status, Add to Cart, Enquire on WhatsApp (green), Ask for Details, tabs (Product Details / Fabric & Care / Shipping & Returns), related products.
Cart (also a slide-over mini cart): items, qty stepper, coupon field with Apply, subtotal, delivery (Free above ₹25,000, otherwise from settings), grand total, "Proceed to Checkout". Add a Delivery PIN code field on product page (see 6.6).
Mobile: bottom tab bar (Home, Shop, Categories, Wishlist, Account) as in the screenshot.
Footer (burgundy): logo + "Elegance in Every Thread", Quick Links, Customer Support, Contact Us with Google Map thumbnail, "Founder: Piyush Jethani", social icons (Instagram, Facebook, YouTube, Pinterest), © line. All values from the Settings API.
Splash screen: pink floral background, arch frame, MC monogram with a small floral/dress-silhouette mark, "MUSKAN COLLECTION", italic tagline "Elegance in Every Thread", soft loading spinner. Show once per session (`sessionStorage`), ~2.2s, fade-out, skippable, respects `prefers-reduced-motion`.
Admin dashboard: left rose sidebar (Dashboard, Products, Categories, Collections, Festival/Occasion, Coupons, Orders, Enquiries, Customers, Banners, Media Library, Settings), stat cards (Total Products, Categories, Orders, Enquiries), "Orders (Last 30 Days)" line chart, Recent Orders table, Top Selling Products, Upcoming Festival card.
3.3 Logo
Use the supplied logo asset from `/design-reference` or `/public/logo` if present. If not, build an SVG: MC monogram in champagne gold with a serif wordmark "MUSKAN", "COLLECTION" in small letter-spaced caps beneath, and a small floral flourish. Provide light and dark variants + favicon.
3.4 Imagery
No product photos are provided. In seed data use free-to-use placeholder images with correct aspect ratio (3:4 portrait for products), clearly marked in the README as placeholders to replace via Admin → Media. Use `next/image` with proper `sizes`, blur placeholders and lazy loading.
3.5 Responsive and quality bar
Verify at 320, 375, 768, 1024, 1440 px. No horizontal scroll. Touch targets ≥ 44px. Visible focus states, alt text on all images, semantic HTML, WCAG AA contrast (check gold-on-white text; use `deep-rose` for small text). Subtle motion only (fade/slide-up on scroll, image hover swap, card lift).
---
4. MONOREPO STRUCTURE
```
muskan-collection/
├── frontend/
│   ├── app/
│   │   ├── (store)/            # public site, wraps layout with Header/Footer/Splash
│   │   │   ├── page.js
│   │   │   ├── new-arrivals/  collections/  category/[slug]/  product/[slug]/
│   │   │   ├── festival/  festival/[slug]/  occasion/[slug]/
│   │   │   ├── trending/  sale/  videos/  search/
│   │   │   ├── cart/  checkout/  order-success/[orderNumber]/  wishlist/
│   │   │   ├── contact/  about/  track-order/
│   │   │   └── privacy-policy/  terms/  return-policy/  shipping-policy/
│   │   ├── admin/
│   │   │   ├── login/
│   │   │   └── dashboard/ (page.js + products, categories, subcategories, colors, sizes,
│   │   │        inventory, orders, customers, enquiries, coupons, festivals, occasions,
│   │   │        banners, videos, media, reviews, settings)
│   │   ├── layout.js  globals.css  not-found.js  error.js  loading.js
│   ├── components/ (ui/, store/, admin/, common/)
│   ├── hooks/  services/  store/  lib/  middleware.js
│   └── public/  .env.example
├── backend/
│   ├── src/ (config, controllers, routes, middleware, services, validators, utils, server.js)
│   ├── prisma/ (schema.prisma, migrations/, seed.js)
│   └── .env.example
└── README.md
```
Frontend `middleware.js` must protect `/admin/dashboard/*` (redirect to `/admin/login` if no valid session). The backend remains the real authority.
---
5. DATABASE (Prisma + MySQL)
Create all models below with proper relations, `onDelete` rules, unique constraints, indexes on every foreign key and on commonly filtered columns (`slug`, `sku`, `status`, `isNewArrival`, `isTrending`, `createdAt`), and `createdAt/updatedAt`. Money fields: `Decimal(10,2)`. Use `cuid()` or autoincrement ids consistently.
Models: `Admin`, `AdminRole` (enum or table), `Customer` (unique `phone`), `Category`, `Subcategory`, `Product`, `ProductImage`, `ProductVideo`, `Color` (name + hex), `Size`, `ProductVariant` (productId + colorId + sizeId unique, `sku` unique, `stock`, optional `priceOverride`), `Festival` (slug, banner, description, startDate, endDate, isActive), `Occasion`, `ProductFestival`, `ProductOccasion`, `Banner` (type IMAGE/VIDEO, title, subtitle, ctaText, ctaUrl, displayOrder, startsAt, endsAt, isActive, mobile image), `Coupon`, `CouponUsage`, `Cart`, `CartItem`, `Wishlist`, `WishlistItem`, `Order`, `OrderItem`, `Enquiry`, `Review` (approved flag), `Media`, `NewsletterSubscriber`, `ShopSettings` (singleton row), plus `Video` (showcase videos with thumbnail, optional linked product/category) and `OrderStatusHistory`.
Key design decisions:
Product: name, slug, sku, shortDescription, description, fabric, embroidery/work, careInstructions, basePrice, `discountType` (NONE/PERCENT/FIXED), `discountValue`, tags (JSON), `status` (DRAFT/PUBLISHED), flags `isNewArrival`, `isTrending`, `isFeatured`, `isBestSeller`, `soldCount`, `viewCount`, SEO title/description.
OrderItem stores a snapshot (product name, SKU, color, size, image, unit price) so old orders never change if a product is edited or deleted. Use soft-delete (`deletedAt`) for products that appear in orders.
Order: `orderNumber` unique, human-friendly (`MC-2026-000123`), customer snapshot fields (name, phone, email, address, city, state, pincode), notes, subtotal, discountAmount, deliveryCharge, total, couponCode, `status` enum (NEW, CONFIRMED, PROCESSING, DISPATCHED, DELIVERED, CANCELLED), `internalNotes`, tracking info (courier, trackingNumber) fields.
Seed must create: 1 SUPER_ADMIN (credentials read from env `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`, never hardcoded in docs as real), shop settings (name, founder Piyush Jethani, tagline, trust strip, announcement text), categories (Lehengas, Sarees, Kurta Sets, Suits, Gowns, Western Wear, Bridal) with subcategories (e.g. Anarkali, Straight Cut, Sharara Sets, A-Line), colors, sizes (XS–XXL + Free Size), occasions (Bridal, Wedding, Party, Casual, Festive, Reception), festivals (Diwali, Navratri, Eid, Wedding Season, Holi, Raksha Bandhan, New Year) with date ranges, 3 hero banners, 24+ sample products with variants and stock (named like those in the screenshots: Ivory Embroidered Lehenga ₹1,45,000, Rose Pink Couture Set ₹1,35,000, Mint Green Sharara Set ₹1,25,000, Royal Blue Gown ₹1,55,000, Navy Chiffon Sharara Set ₹1,25,000, etc.), 3 sample videos, 2 coupons (`WELCOME10`, `FESTIVE500`), and a few sample orders and enquiries so the dashboard has data.
---
6. BACKEND REQUIREMENTS
Base URL: `http://localhost:5000/api`. Standard JSON envelope: `{ success, data, message, meta? }` for success and `{ success:false, message, errors? }` for failures. Pagination: `?page=1&limit=12` returning `meta: { total, page, limit, totalPages }`.
6.1 Endpoints
Keep all endpoints from the original spec (auth, products, categories, subcategories, festivals, occasions, colors, sizes, cart, wishlist, coupons, orders, enquiries, media, banners, videos, settings, newsletter, reviews, dashboard). Additionally:
`GET /products?category=&subcategory=&minPrice=&maxPrice=&color=&size=&occasion=&festival=&isNew=&isTrending=&inStock=&discount=&sort=newest|oldest|price_asc|price_desc|popular&search=&page=&limit=`
`GET /products/search-suggestions?q=` (top 8 name/category matches, debounced on frontend)
`GET /products/:slug` returns images, videos, variants with stock, colors, sizes, related products
`GET /products/facets` returns filter counts (category counts, price min/max, available colors/sizes) for the listing sidebar
`GET /delivery/check?pincode=` returns serviceability, estimated days and charge (rules configurable in settings)
`POST /newsletter/subscribe`
`POST /reviews` (customer, pending approval) and `GET /admin/reviews`, `PUT /admin/reviews/:id`
`GET/POST/PUT/DELETE /admin/videos`, `/admin/colors`, `/admin/sizes`, `/admin/subcategories`, `/admin/inventory`
`GET /admin/customers`, `GET /admin/customers/:id`
`POST /admin/auth/change-password`
6.2 Security (non-negotiable)
JWT in HTTP-only, Secure (in production), SameSite cookie; 7-day expiry for admin; `POST /auth/logout` clears it. CORS with `credentials: true` and an exact `FRONTEND_URL` origin (no wildcard).
bcrypt (cost ≥ 12). Login rate limit (e.g. 5 attempts / 15 min / IP), general API limit, stricter limit on `/orders`, `/enquiries`, `/orders/track`, `/coupons/validate`.
Helmet, body size limits, Zod validation on every write endpoint, centralized error handler (never leak stack traces in production), Prisma parameterized queries only.
RBAC middleware: `requireAuth`, `requireRole('SUPER_ADMIN')` for settings, admin management, deletes.
Public routes return only PUBLISHED products and active collections/banners/festivals within their date windows.
Sanitize user text (strip HTML) for order notes, enquiries, reviews.
6.3 Orders (critical logic)
`POST /orders` must, inside a single Prisma transaction:
Re-fetch every product/variant from the DB. Ignore any price sent by the client.
Validate variant exists, is published and has sufficient stock; return clear per-item errors.
Recompute subtotal, discount, delivery charge and total server-side.
Re-validate the coupon server-side and record `CouponUsage` (respecting per-coupon and per-customer usage limits).
Upsert `Customer` by phone; create `Order` + `OrderItem` snapshots + initial `OrderStatusHistory`.
Decrement variant stock; increment `soldCount`.
After commit: send emails (customer confirmation if an email was given, plus admin alert) without failing the order if email fails, and return `orderNumber` plus a prefilled WhatsApp link for the customer.
Cancelling an order (admin) restores stock. Status changes are logged with timestamp and admin id.
6.4 Coupons
`POST /coupons/validate { code, cartItems }` returns the computed discount. Rules: active flag, date window, minimum order, percentage vs fixed, maximum discount cap, usage limit, case-insensitive code. The calculation lives in one shared service used by both validate and order creation.
6.5 Track order
`GET /orders/track?orderNumber=&phone=` returns the order only when both match. Return a generic "Order not found" for any mismatch (no information leakage), rate limited, and return only safe fields (status timeline, items, totals; no internal notes).
6.6 Delivery
Free delivery above the threshold in settings (default ₹25,000). Otherwise a flat charge from settings. PIN check validates 6 digits and applies optional blocked or extra-charge PIN prefixes from settings.
6.7 Cart
Primary cart is client-side (Zustand + localStorage) because checkout is guest-based. Implement the backend cart endpoints for logged-in or identified sessions (cart token cookie) as in the original spec, and have the frontend sync it. On any mismatch (price or stock changes), the server's values win. The cart page must display "price updated" or "out of stock" warnings.
6.8 Uploads
`POST /media/upload-signature` (admin only) returns `{ signature, timestamp, apiKey, cloudName, folder }` for signed direct-to-Cloudinary upload from the browser (images up to 5 MB, videos up to 100 MB; allowed types validated on both sides). After a successful upload the frontend calls `POST /admin/media` to save the record (publicId, url, type, size, width/height). Deleting media also destroys the Cloudinary asset. Never expose `CLOUDINARY_API_SECRET`.
---
7. FRONTEND REQUIREMENTS
Services layer: `services/api.js` (Axios instance, `withCredentials: true`, base URL from `NEXT_PUBLIC_API_URL`, response interceptor to unwrap `data`, 401 → redirect to admin login, normalized error messages) plus one service file per module as in the original spec.
Use Server Components with fetch + `revalidate` for SEO-critical public pages (home, category, product, collections) and Client Components for interactive parts (filters, cart, forms). Add `generateMetadata` (title, description, Open Graph image) and JSON-LD `Product` schema on product pages. Add `sitemap.js` and `robots.js`.
Every API-driven view needs 4 states: skeleton loading, empty, error (with retry), success. Use toasts (shadcn Sonner) for actions.
Listing page: filters stored in the URL query string (shareable, back-button friendly), debounced price slider, pagination (or "Load more"), quick-view modal, hover image swap, wishlist heart (optimistic update).
Product page: color selection changes the image set and available sizes; sizes without stock are disabled/struck-through; "Add to Cart" is disabled until a valid in-stock variant is chosen; low-stock message ("Only 2 left"); image zoom on hover (desktop) and pinch/tap (mobile); size guide modal; WhatsApp enquiry opens `wa.me` with a prefilled message containing the product name, SKU, selected size/color and page URL.
Checkout: React Hook Form + Zod (Indian mobile `^[6-9]\d{9}$`, 6-digit PIN, email optional), an order summary with coupon, clear message "No online payment, our team will confirm your order on call/WhatsApp", success page with the order number and a WhatsApp share button. Clear the cart only after a successful response. Prevent double submits.
Admin UI: responsive sidebar, data tables with search, filters, pagination and status badges, confirm dialogs for delete, form validation, image/video uploader with drag-and-drop, progress, preview and reorder (drag to set the primary image), product form with tabs (Basic, Pricing, Variants & Inventory, Media, Collections, SEO), save draft vs publish. Dashboard uses real aggregate queries and a chart (Recharts) for orders in the last 30 days and by status.
Admin login: email and password, show/hide password, validation, error states, redirect on success, "Logout" in the header.
Settings-driven UI: shop name, logo, founder, contact numbers, WhatsApp, address, map URL, social links, announcement text, trust strip, footer text, delivery rules. All read through `GET /settings` and cached.
---
8. QUALITY, TESTING AND DOCS
Backend tests (Vitest/Jest + Supertest) for: auth (login, protected route rejection), product filter/sort/pagination, coupon calculation edge cases, order creation (stock decrement, price tamper attempt, insufficient stock, coupon limit), track-order (wrong phone returns not found).
Manual QA checklist in the README, covering each route at the 5 breakpoints.
Run `npm run lint` and `npm run build` for the frontend with zero errors before finishing a phase.
Add DB scripts: `npm run db:migrate`, `db:seed`, `db:reset`, `db:studio`.
README must include: prerequisites (Node 20+, MySQL 8), step-by-step local setup, env variable table, seeding, admin login, folder overview, API summary, Cloudinary and email setup, and deployment (Frontend → Vercel; Backend → Render/Railway/VPS with PM2 + Nginx; DB → PlanetScale-compatible/managed MySQL or the host's MySQL; production cookie and CORS settings; running `prisma migrate deploy`).
Environment variables
`backend/.env.example`
```
PORT=5000
NODE_ENV=development
DATABASE_URL=mysql://USER:PASSWORD@localhost:3306/muskan_collection
JWT_SECRET=change_me_long_random_string
JWT_EXPIRES_IN=7d
FRONTEND_URL=http://localhost:3000
CLOUDINARY_CLOUD_NAME=
CLOUDINARY_API_KEY=
CLOUDINARY_API_SECRET=
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=
EMAIL_PASSWORD=
ADMIN_NOTIFY_EMAIL=
SEED_ADMIN_EMAIL=admin@muskancollection.com
SEED_ADMIN_PASSWORD=ChangeThisNow!123
```
`frontend/.env.example`
```
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=
```
---
9. PHASED DELIVERY (stop for my approval after each phase)
Phase	Scope	"Done" means
0	Read the images and this file; reply with a short plan, any assumptions, and the final folder tree. Initialize both apps, Tailwind and shadcn, design tokens, fonts, ESLint/Prettier, git.	Both apps start with `npm run dev`
1	Prisma schema, migration, seed script, DB connection, Express skeleton (Helmet, CORS, rate limit, error handler, validation helpers, response envelope)	`npm run db:reset` works; `GET /api/health` OK; Prisma Studio shows seed data
2	Auth (admin login/logout/me, RBAC), settings API, categories/subcategories/colors/sizes APIs	Login sets a cookie; protected routes return 401/403 correctly
3	Design system and layout: logo, splash, announcement bar, header/mega-menu, mobile drawer + bottom tab bar, footer, homepage fed by the API	Home matches the screenshot at all breakpoints
4	Products API (filters, facets, search, suggestions), listing, category, collections, search, new arrivals, trending, sale, product detail page	Filtering and URL sync work; product variants validated
5	Cart (Zustand + sync), wishlist, coupons, delivery check, checkout, order creation transaction, success page, track order, emails	An order goes through end to end; stock and coupon usage update in the DB
6	Admin dashboard shell, dashboard stats, product CRUD with variants/inventory, category CRUD, Cloudinary signed uploads, media library	Admin can add a product with images and see it live on the store
7	Admin: orders (status flow and history), customers, enquiries, coupons, banners, videos, festivals, occasions, reviews, settings	Every admin module performs real CRUD
8	Festival and occasion pages, video gallery with "Shop This Look", contact page with Google Map and enquiry form, about page, legal pages, newsletter, SEO (metadata, sitemap, JSON-LD)	All routes in section 4 render real data
9	Tests, accessibility and performance pass (Lighthouse ≥ 90 on mobile for home and product), responsive QA, README and deployment guide	`npm run build` is clean; README verified from scratch
---
10. FINAL ACCEPTANCE CHECKLIST
[ ] Fresh clone → follow README → site and admin run locally.
[ ] Every route in section 4 works; no 404s from the nav or footer.
[ ] Admin can create a product (with images, video and variants) → it appears on the store → a customer orders it → the order appears in admin → status changes are visible on Track Order.
[ ] Price tampering in the browser cannot change the order total.
[ ] Out-of-stock variants cannot be ordered; stock decrements and restores on cancel.
[ ] Admin pages are inaccessible without login (both UI and API).
[ ] No secrets in the repo; `.env.example` files are present.
[ ] Layouts verified at 320 / 375 / 768 / 1024 / 1440 px with no horizontal scroll.
[ ] The design visibly matches the supplied screenshots (colors, serif headings, arch category tiles, burgundy header/footer, filter sidebar, product page layout, admin dashboard).
Begin with Phase 0 now. Do not write feature code until I approve the plan.DATABASE_URL=mysql://root:root123@localhost:3307/muskancollection
CLOUDINARY_CLOUD_NAME=muskancollection
CLOUDINARY_API_KEY=YOUR_CLOUDINARY_API_KEY
CLOUDINARY_API_SECRET=REPLACE_WITH_CLOUDINARY_API_SECRET
</USER_REQUEST>
<ADDITIONAL_METADATA>
The current local time is: 2026-11-15T12:13:48+05:30.

The user has uploaded 3 image(s):
- C:/Users/Victus/.gemini/antigravity/brain/c5e99ba5-af22-4696-9c52-f8d83734e4ed/.user_uploaded/media_1794724798435_5f56515d.png
- C:/Users/Victus/.gemini/antigravity/brain/c5e99ba5-af22-4696-9c52-f8d83734e4ed/.user_uploaded/media_1794724816670_ab9fab53.jpg
- C:/Users/Victus/.gemini/antigravity/brain/c5e99ba5-af22-4696-9c52-f8d83734e4ed/.user_uploaded/media_1794724833959_76f6a2b1.jpg
You can embed these images in an artifact if you need the USER to review them.
</ADDITIONAL_METADATA>
<USER_SETTINGS_CHANGE>
The user changed setting `Model Selection` from None to Gemini 3.8 Flash (High). No need to comment on this change if the user doesn't ask about it. If reporting what model you are, please use a human readable name instead of the exact string.
</USER_SETTINGS_CHANGE>