# Supabase + MySQL Authentication & Authorization Guide

Complete integration guide for **Muskan Collection** (`Next.js App Router` + `Express.js` + `MySQL` + `Supabase Auth`).

---

## 1. Architecture Summary

- **Supabase Auth** handles sign-up, login, password hashing, session refresh, and password-reset emails.
- **MySQL (`users` table)** stores every mirrored user (`id`, `supabase_uid`, `email`, `full_name`, `role` `ENUM('user','admin')`).
- **Role Authority:** Express middleware (`requireAuth` + `requireAdmin`) verifies the `Authorization: Bearer <token>` JWT (or `HttpOnly` `mc_access_token` cookie) with Supabase and loads the authoritative `role` directly from MySQL — client-submitted roles are never trusted.
- **Route Protection:**
  - `frontend/middleware.js` protects `/admin` and `/admin/*` (`admin` role only; regular `'user'` accounts are redirected to `/unauthorized`), `/account/*`, and `/checkout/*`.
  - Backend `/api/admin/*` routes are locked down with `router.use('/admin', requireAuth, requireAdmin)`.

---

## 2. Folder Structure

```text
MC1/
├── .env.example
├── SUPABASE_AUTH_SETUP.md
├── backend/
│   ├── .env.example
│   ├── prisma/
│   │   ├── schema.prisma                        # User model mapped to `users`
│   │   └── migrations/
│   │       └── supabase_users.sql               # Standalone MySQL 8 DDL
│   ├── src/
│   │   ├── config/
│   │   │   └── supabase.js                      # Anon & Admin (Service Role) clients
│   │   ├── controllers/
│   │   │   ├── auth.controller.js               # Legacy /api/admin/auth/*
│   │   │   └── supabaseAuth.controller.js       # Supabase /api/auth/* & /api/admin/users
│   │   ├── middleware/
│   │   │   ├── auth.js                          # requireAuth, requireAdmin, requireCustomerAuth
│   │   │   └── rateLimiter.js                   # authLimiter & forgotPasswordLimiter
│   │   ├── routes/
│   │   │   ├── auth.routes.js                   # POST /register, /login, /forgot-password, /reset-password, /session, /logout; GET /me
│   │   │   ├── adminAuth.routes.js              # Legacy /api/admin/auth/*
│   │   │   ├── adminUsers.routes.js             # GET /api/admin/users, PATCH /api/admin/users/:id/role
│   │   │   └── index.js                         # Protects all /api/admin/* with requireAuth + requireAdmin
│   │   └── validators/
│   │       └── supabaseAuth.validator.js
│   └── tests/
│       └── supabaseAuth.test.js
└── frontend/
    ├── .env.example
    ├── middleware.js                            # Edge route & role guard (/admin/*, /account/*, /login)
    ├── lib/
    │   └── supabaseClient.js                    # Browser client (Anon key only)
    ├── services/
    │   ├── api.js                               # Auto Bearer token + credentials
    │   └── supabaseAuth.service.js              # REST calls for auth & /admin/users
    ├── store/
    │   └── authStore.js                         # Session state & persistence across reloads
    ├── components/auth/
    │   ├── AnimatedAuthLayout.jsx               # Theme-aware Framer Motion couture auth shell
    │   ├── AuthSessionProvider.jsx              # Syncs Supabase onAuthStateChange globally
    │   └── PasswordStrengthMeter.jsx
    └── app/
        ├── login/page.js                        # Unified Admin + User animated login
        ├── register/page.js                     # Animated registration (always sets role = 'user')
        ├── forgot-password/page.js              # Animated password reset request
        ├── reset-password/page.js               # Handles recovery token + updates password
        ├── unauthorized/page.js                 # 403 page when 'user' accesses /admin
        ├── admin/
        │   ├── page.js                          # Admin panel root (/admin)
        │   ├── users/page.js                    # Admin users directory (/admin/users)
        │   └── dashboard/users/page.js          # Linked in Admin sidebar ("Users & Roles")
        └── (store)/shop/page.js                 # Storefront /shop route
```

---

## 3. Supabase Project Setup Steps

1. **Create / Open your Supabase Project** at https://supabase.com/dashboard.
2. **Copy API Keys** (**Project Settings → API**):
   - Project URL → `SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_URL`
   - `anon` public key → `SUPABASE_ANON_KEY` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `service_role` secret key → **`SUPABASE_SERVICE_ROLE_KEY` ONLY in `backend/.env`** (never put in `frontend/.env.local`).
3. **Enable Email Auth** (**Authentication → Providers → Email**):
   - Toggle **Enable Email provider** ON.
   - Optionally toggle **Confirm email** ON/OFF depending on whether you want instant login or email verification before login (both are supported seamlessly).
4. **Configure URLs** (**Authentication → URL Configuration**):
   - **Site URL:** `http://localhost:3000` (and your production URL on deploy)
   - **Redirect URLs** (add all):
     - `http://localhost:3000/reset-password`
     - `http://localhost:3000/auth/confirm`
     - `http://localhost:3000/login`
     - `http://localhost:3000/**`
5. **Customize Reset Password Email Template** (**Authentication → Email Templates → Reset Password**):
   - Ensure the confirmation link points to your recovery page:
     ```html
     <h2>Reset Your Muskan Collection Password</h2>
     <p>Follow the link below to choose a new password:</p>
     <p><a href="{{ .ConfirmationURL }}">Reset Password</a></p>
     ```
   - Supabase appends `#access_token=...&type=recovery` (or `?code=...`) to `{{ .RedirectTo }}` (`http://localhost:3000/reset-password`), which `frontend/app/reset-password/page.js` captures automatically.

---

## 4. Environment Configuration

Copy the values into `backend/.env` and `frontend/.env.local`:

### `backend/.env`
```env
PORT=5000
NODE_ENV=development
DATABASE_URL=mysql://root:root123@localhost:3307/muskancollection
JWT_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET_MIN_32_CHARS
AUTH_COOKIE_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET_MIN_32_CHARS
FRONTEND_URL=http://localhost:3000

SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
SUPABASE_SERVICE_ROLE_KEY=YOUR_SUPABASE_SERVICE_ROLE_KEY
```

### `frontend/.env.local`
```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
AUTH_COOKIE_SECRET=REPLACE_WITH_LONG_RANDOM_SECRET_MIN_32_CHARS
```

> Make sure `AUTH_COOKIE_SECRET` matches between `backend/.env` and `frontend/.env.local` so Next.js Edge middleware cryptographically verifies signed role tokens.

---

## 5. Run Locally & Verify Both Flows

### Step 1: Ensure MySQL `users` table exists
```powershell
Push-Location backend
.\node_modules\.bin\prisma.cmd db push
.\node_modules\.bin\prisma.cmd generate
Pop-Location
```
*(Or execute `backend/prisma/migrations/supabase_users.sql` in MySQL Workbench / CLI.)*

### Step 2: Start Backend & Frontend
```powershell
# Terminal 1 (Backend on :5000)
cd backend; npm start

# Terminal 2 (Frontend on :3000)
cd frontend; npm run dev
```

### Step 3: Test Regular User Flow
1. Visit `http://localhost:3000/register`, create an account (`role` is stored strictly as `'user'` in MySQL `users`).
2. Visit `http://localhost:3000/login` and sign in → redirects automatically to `/` (storefront). Refreshing keeps you signed in.
3. Try typing `http://localhost:3000/admin` or calling `GET /api/admin/users` with the user's Bearer token → frontend redirects to `/unauthorized` (403) and backend responds `403 Forbidden`.
4. Test `http://localhost:3000/forgot-password` → check your inbox → click the link → opens `/reset-password` → set new password → log in cleanly.

### Step 4: Test Admin Flow
1. Promote your registered test user in MySQL:
   ```sql
   UPDATE users SET role = 'admin' WHERE email = 'your-admin@example.com';
   ```
2. Sign in at `http://localhost:3000/login` → redirects automatically to `http://localhost:3000/admin`.
3. Open **Users & Roles** (`/admin/dashboard/users` or `/admin/users`) to view all mirrored MySQL accounts and manage roles.
