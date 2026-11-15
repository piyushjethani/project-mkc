# MUSKAN COLLECTION: Full-Stack Build Prompt

> **Single-boutique women's ethnic and western wear store (Founder: Piyush Jethani, trusted boutique since 2015, based in India)**

## 0. ROLE AND WORKING RULES
You are a senior full-stack engineer, database architect and UI/UX designer. You are building MUSKAN COLLECTION, a premium Indian women's ethnic and fashion e-commerce website for a real boutique (founder: Piyush Jethani, trusted boutique since 2015, based in India).

Working rules:
- Real, runnable code only. No pseudocode, no `// TODO`, no placeholder buttons, no "add your code here".
- JavaScript only. No TypeScript anywhere (use `.js` / `.jsx`, JSDoc where helpful).
- Work in phases (section 9). At the end of each phase: run it, fix errors, give me a short summary plus the exact commands to run and test it, then stop and wait for my "go ahead".
- Never break earlier phases. Re-run the earlier checks after each new phase.
- No hardcoded business data in components. All products, categories, banners, festivals, shop info and so on come from the API. Demo data lives only in `prisma/seed.js`.
- Ask me one short question only if truly blocked. Otherwise decide sensibly, note the assumption in the README, and move on.
- Never commit secrets. Provide `.env.example` files. Real `.env` files are git-ignored.

---

## 1. PROJECT SUMMARY
- **Business**: Single-boutique women's ethnic and western wear store (lehengas, sarees, kurta sets, suits, gowns, bridal, western wear)
- **Currency / locale**: INR (₹), Indian number format (`₹1,45,000`), `en-IN`
- **Payments**: No online payment gateway. Customer places an order → shop confirms by phone/WhatsApp (Cash on Delivery / manual payment).
- **Customers**: Guest checkout. No customer login is required. A customer is identified by mobile number.
- **Admin**: Secure login, role-based (SUPER_ADMIN, STAFF)
- **Languages**: English UI

---

## 2. TECH STACK (fixed)
- **Frontend (`/frontend`)**: Next.js 14+ App Router, React, Tailwind CSS, shadcn/ui, Framer Motion, lucide-react, Axios, React Hook Form + Zod, Zustand (cart, wishlist, with `persist` middleware), `next/image`, `next/font`.
- **Backend (`/backend`)**: Node.js, Express.js, Prisma ORM, MySQL 8, JWT (HTTP-only cookie), bcrypt, Zod validation, Helmet, CORS, express-rate-limit, Multer (only for small files such as CSV, if needed), Cloudinary (signed direct uploads), Nodemailer (Gmail SMTP or Resend), morgan, compression.
- **Integrations**: Cloudinary (images and videos), Google Maps embed + "Get Directions" link, WhatsApp Click-to-Chat (`https://wa.me/<number>?text=<encoded message>`).
- Use ES modules (`"type": "module"`) in both apps.

---

## 3. DESIGN REFERENCE
- **Image 2 (large collage)**: PRIMARY design source. Shows splash screen, desktop homepage, mobile homepage, product listing with filter sidebar, product detail page, footer, admin dashboard.
- **Image 1 (three phones)**: SECONDARY reference for mobile cart, product page, and bottom-tab-bar feel only.
- **Tokens**:
  - `blush`: `#FCE8EF`
  - `rose-light`: `#F6DDE5`
  - `rose-gold`: `#B76E79`
  - `deep-rose`: `#853E56`
  - `burgundy`: `#9B2C4B`
  - `champagne`: `#D4AF37`
  - `offwhite`: `#FAF8F5`
  - `ink`: `#222222`
- **Typography**: Cormorant Garamond / Playfair Display for headings and titles; Inter / Jost for UI & body text.

---

## 4. DATABASE & ENVIRONMENT CONFIG
- `DATABASE_URL=mysql://root:root123@localhost:3307/muskancollection`
- `CLOUDINARY_CLOUD_NAME=muskancollection`
- `CLOUDINARY_API_KEY=597181925269528`
- `CLOUDINARY_API_SECRET=GxUjDLUKwlD9Fx0TOuejxU84P-M`
