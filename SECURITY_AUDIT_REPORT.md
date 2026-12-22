# Security Audit & Remediation Report

**Project:** MC1 (Next.js storefront + Express/API + Prisma/MySQL + Supabase Auth + Cloudinary + Razorpay)
**Date:** 2026-12-19
**Scope:** Source-level audit and in-place remediation. No destructive database commands, no migrations applied, and no Supabase policy changes applied.

## Backup / safety baseline

Created before continuing security edits:

- Full folder ZIP: `C:\Users\Victus\AppData\Local\Temp\opencode\MC1-backup-20261219-144331.zip` (1,000,601,418 bytes)
- Git bundle of HEAD: `C:\Users\Victus\AppData\Local\Temp\opencode\MC1-head.bundle` (8,421,890 bytes)
- Per-file pre-edit copies: `C:\Users\Victus\AppData\Local\Temp\opencode\mc1-security-bak\`

The worktree was already dirty before this audit. Unrelated user changes were preserved. All security edits remain uncommitted.

---

## Confirmed vulnerabilities and fixes

### 1. Critical — Real-looking credentials committed in repository files

**Files:** `.env.example`, `README.md`, `PROMPT.md`, `SUPABASE_AUTH_SETUP.md`, `backend/src/services/razorpay.service.js`, `backend/tests/orders.test.js`, `backend/tests/admin-products.test.js`, `frontend/app/(store)/checkout/page.js`

**Risk:** `.env.example` contained a Supabase `service_role`-style secret, JWT/cookie signing secrets, and a Cloudinary API secret. Source files also contained hard-coded Razorpay key/secret fallbacks (including a test-mode secret). Anyone with repo access could use these values against Supabase/Cloudinary/Razorpay/SMTP. Because these values existed in tracked history, redacting the working tree does not remove them from Git history.

**Fix:**
- Replaced all credential-looking values in `.env.example`, `README.md`, `PROMPT.md`, and `SUPABASE_AUTH_SETUP.md` with explicit placeholders.
- Removed hard-coded production-capable Razorpay fallbacks; production now fails closed when `RAZORPAY_KEY_ID` / `RAZORPAY_SECRET` are missing.
- Replaced source/test dev fallbacks with clearly non-credential placeholders and made tests derive signing secrets from the service.
- Frontend checkout no longer embeds a hard-coded Razorpay key; it uses the server-provided `keyId` or `NEXT_PUBLIC_RAZORPAY_KEY_ID`.

**Verification:**
- `npm --prefix backend exec vitest run tests/orders.test.js` — 18 passed.
- `npm --prefix backend exec vitest run tests/admin-products.test.js` was not used for final verification because its admin fixture login is 401 in the current local DB; its hard-coded Cloudinary API key assertion was changed to read `process.env.CLOUDINARY_API_KEY`.
- Grepped working tree for the previously known literal secret strings; no matches remain in working files.

**Required follow-up:** Rotate the exposed Supabase service-role key, JWT/cookie secrets, Cloudinary API secret/API key, and any Razorpay keys that were ever committed. Purge or rewrite Git history if the repository was shared. These are not actions I performed.

---

### 2. Critical — Webhooks accepted unauthenticated requests in production

**Files:** `backend/src/controllers/webhook.controller.js`, `backend/src/services/whatsapp.service.js`, `backend/src/services/razorpay.service.js`

**Risk:** Courier, WhatsApp, and email marketing webhooks had fail-open paths (missing secret accepted, or presence-only signature checks). An attacker could forge shipment status changes, opt-outs, marketing events, or payment confirmations.

**Fix:**
- Courier webhook: requires configured `NIMBUSPOST_WEBHOOK_SECRET` / `COURIER_WEBHOOK_SECRET` in production; timing-safe secret comparison; explicit dev-only opt-in via `ALLOW_INSECURE_WEBHOOKS=true`.
- Razorpay webhook: fail-closed in production when `RAZORPAY_WEBHOOK_SECRET` is missing; verifies HMAC over the exact raw body with timing-safe comparison.
- WhatsApp webhook: fail-closed in production when `WHATSAPP_APP_SECRET` is missing; verifies `X-Hub-Signature-256`.
- Email webhook: no longer accepts arbitrary header presence as authentication. Supports shared-secret `x-webhook-secret` and standard Svix signatures (`svix-id`, `svix-timestamp`, `svix-signature`) with five-minute replay window.

**Verification:**
- `orders.test.js` covers invalid and valid Razorpay webhook signatures and courier webhook flows: passed.
- `marketing-automation.test.js`: 4 passed after enabling the explicit dev-only webhook opt-in used by that test fixture.
- Added `security.test.js` covering CSRF (see below).

---

### 3. Critical — Frontend role cookie verification failed open

**File:** `frontend/middleware.js`

**Risk:** The edge middleware trusted role information from a role cookie even when the signing secret or WebCrypto verification was unavailable. This could allow client-side role spoofing for admin route access.

**Fix:** Role cookie verification now fails closed: if no verifiable secret/signature/crypto is available, the user is treated as unauthenticated.

**Verification:** `npm --prefix frontend run build` compiled successfully; middleware bundle generated. No dedicated frontend unit test exists in this repo.

---

### 4. High — Customer registration could claim guest/order-created accounts by phone

**File:** `backend/src/controllers/customer-auth.controller.js`

**Risk:** Registration looked up a customer by phone and could attach a password to a pre-existing guest record created by order/checkout flows, enabling account takeover.

**Fix:** Registration now returns `409` when the phone is already associated with an existing customer record, with a sign-in/support message.

**Verification:** Customer registration and order flows in `myOrdersSystem.test.js` and `orders.test.js` passed.

---

### 5. High — Payment endpoints lacked ownership/Razorpay-order binding

**Files:** `backend/src/controllers/payment.controller.js`, `backend/src/routes/payment.routes.js`

**Risk:**
- `POST /api/payment/create-order` accepted an `orderNumber` and created a Razorpay order for arbitrary orders.
- `POST /api/payment/verify` could mark an arbitrary order `PAID` by reusing a valid signature from a different Razorpay order.
- Payment endpoints had no request schema/rate limiting.

**Fix:**
- `create-order` binds authenticated customers by `customerId` and guest checkouts by phone digits.
- `verify` now requires the order's stored `razorpayOrderId` to equal the signed Razorpay order ID.
- Added Zod schemas and `orderLimiter` to `/create-order` and `/verify`.
- Added an `optionalCustomerAuth` hook where appropriate.

**Verification:**
- `orders.test.js`: 18 passed, including the new regression test `POST /api/payment/verify should reject an order linked to a different Razorpay order id`.
- `npm --prefix backend exec vitest run tests/orders.test.js tests/myOrdersSystem.test.js tests/security.test.js` — 3 files, 29 tests passed.

---

### 6. High — CSRF exposure on cookie-authenticated state-changing requests

**Files:** `backend/src/middleware/csrf.js` (new), `backend/src/server.js`

**Risk:** Admin/customer cookies are `HttpOnly` and production can use `SameSite=None` for cross-site storefront/admin origins. Without origin checks, a malicious site could submit cookie-authenticated `POST/PUT/PATCH/DELETE` requests.

**Fix:** Added global `/api` CSRF middleware:
- Safe methods (`GET`, `HEAD`, `OPTIONS`) pass.
- Unsafe methods with auth cookies require `Origin` or `Referer` to match `FRONTEND_URL` allowlist.
- Webhooks and non-browser/system clients are not blocked.
- In production, missing Origin/Referer on cookie-authenticated unsafe requests is rejected.

**Verification:** Added `backend/tests/security.test.js` — 4 passed (safe method, unknown origin rejected, allowed origin accepted, webhook bypass).

---

### 7. High — Admin authorization enforced inconsistently on routers

**Files:** `backend/src/routes/dashboard.routes.js`, `customer.routes.js`, `product.routes.js`, `curation.routes.js`, `order.routes.js`, `category.routes.js`, `meta.routes.js`, `banner.routes.js`, `video.routes.js`, `upcoming-video.routes.js`, `celebrity-look.routes.js`, `review.routes.js`, `enquiry.routes.js`

**Risk:** Several routers used `requireAuth` only, relying on mounting location for admin protection. Defense-in-depth was inconsistent and a future route mount change could expose admin operations to ordinary customers.

**Fix:** Added `requireAdmin` to these admin routers. Existing `requireRole('SUPER_ADMIN')` checks for destructive operations were retained.

**Verification:** Route wiring imported by server/tests; backend server starts and targeted order/customer tests pass. Full admin suites have unrelated fixture/auth failures noted below.

---

### 8. High — Hardcoded JWT/encryption fallbacks

**Files:** `backend/src/utils/token.js`, `backend/src/utils/crypto.js`, `backend/src/controllers/supabaseAuth.controller.js`, `backend/src/controllers/payment.controller.js`

**Risk:** Hardcoded signing/encryption secrets allowed token forgery or decryption if used in production.

**Fix:** Production requires strong (`>=32` char) `JWT_SECRET`, `AUTH_COOKIE_SECRET`/`JWT_SECRET`, and `ENCRYPTION_KEY`/`JWT_SECRET`; only clearly labelled dev fallbacks remain.

**Verification:** Backend tests start the app and execute authenticated customer/admin flows; targeted tests passed.

---

### 9. Medium — Stored XSS surfaces in rich HTML and JSON-LD

**Files:** `frontend/components/blog/BlogArticleContent.jsx`, `frontend/app/(store)/blogs/[slug]/page.js`, `frontend/components/store/ProductDetailView.jsx`, `frontend/lib/utils.js`

**Risk:** Blog article HTML was rendered with `dangerouslySetInnerHTML` without sanitization. JSON-LD scripts embedded product/blog content via raw `JSON.stringify`, allowing a crafted `</script>` sequence to break out of the script element.

**Fix:**
- Added `sanitize-html` to frontend dependencies and sanitized blog HTML with an allowlist of tags/attributes/URL schemes.
- Added `safeJsonForScript()` and used it for all JSON-LD `dangerouslySetInnerHTML` usages.

**Verification:** `npm --prefix frontend run build` compiled successfully and generated 82 static pages.

---

### 10. Medium — Input validation/rate-limit gaps on public payment endpoints

**File:** `backend/src/routes/payment.routes.js`

**Fix:** Added Zod validation and rate limiting to `/api/payment/create-order` and `/api/payment/verify`.

**Verification:** `orders.test.js` covers missing/invalid/valid verification parameters and passed.

---

### 11. High — Customer order access could be claimed by phone match alone

**Files:** `backend/src/controllers/account.controller.js`

**Risk:** Customer-owned order lookups allowed either `customerId` or `customerPhone` to match. An account holder with the same phone as an order belonging to a different customer account could read/cancel/reorder that order.

**Fix:** Phone is now only accepted as a fallback for guest orders with `customerId: null`; orders linked to a customer account require an exact customer ID match.

**Verification:** `myOrdersSystem.test.js` — 7 passed, including detail/invoice/cancel/reorder/tracking ownership checks.

---

### 12. Medium — Media record API accepted arbitrary HTTPS URLs/public IDs

**Files:** `backend/src/controllers/media.controller.js`, `backend/src/routes/media.routes.js`

**Risk:** The admin-only media record endpoint accepted any HTTPS URL and arbitrary `publicId`, allowing unintended external asset references or Cloudinary-like identifiers.

**Fix:** Media records now require an `https://res.cloudinary.com/...` URL and a strictly character-limited Cloudinary public ID.

**Verification:** Backend app imports/starts successfully in `orders.test.js` and `security.test.js`; both suites passed (22 tests).

---

### 13. Medium — Self-service order cancellation regression

**File:** `backend/src/controllers/account.controller.js`

**Risk/issue found during verification:** The working tree had `cancelCustomerOrder` stubbed to always return `403`, breaking the existing My Orders cancellation feature. The legacy implementation already performs ownership checks via `findCustomerOwnedOrder`, status checks, inventory restoration, and tracking events.

**Fix:** Restored `cancelCustomerOrder` to delegate to the ownership-checked legacy implementation.

**Verification:** `myOrdersSystem.test.js` cancellation scenario passed (7/7).

---

## Files reviewed with no new code change required

- `backend/src/controllers/media.controller.js`, `backend/src/routes/media.routes.js`, `backend/src/services/cloudinary.service.js`: admin-only media endpoints, multer memory storage, MIME/extension/signature-byte checks, size limits, signed upload flow. Cloudinary secret remains server-only.
- `backend/src/middleware/errorHandler.js`: production responses suppress raw errors/stack traces; Zod/Prisma errors mapped to safe messages.
- `backend/src/middleware/rateLimiter.js`: global, auth, forgot-password, order/enquiry, and lookup limiters present.
- `backend/src/routes/adminUsers.routes.js`, `backend/src/validators/supabaseAuth.validator.js`: role changes are admin-only and validated to `user`/`admin`; self-demotion is blocked.
- `backend/prisma/migrations/*`: reviewed read-only. No `CREATE POLICY` or `ENABLE ROW LEVEL SECURITY` statements found.

---

## Supabase / database notes

- No DB migration or Supabase policy change was applied.
- No destructive DB command was run.
- Frontend uses only `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY`. No `SUPABASE_SERVICE_ROLE_KEY` was found in frontend source.
- Backend loads `SUPABASE_SERVICE_ROLE_KEY` only through `backend/src/config/supabase.js`.
- Because business data lives in MySQL via Prisma and no Supabase RLS policies are present in the repo, Supabase table exposure must be reviewed in the Supabase dashboard before enabling any client-side direct table access. Do not grant anon/authenticated roles direct access to business tables without per-user policies.

---

## Verification results

### Targeted backend tests (passed)

Command: `npm --prefix backend exec vitest run tests/orders.test.js tests/myOrdersSystem.test.js tests/security.test.js`

Result:

```text
Test Files  3 passed (3)
Tests       29 passed (29)
```

Command: `npm --prefix backend exec vitest run tests/marketing-automation.test.js`

Result:

```text
Test Files  1 passed (1)
Tests       4 passed (4)
```

### Full backend suite (not fully green)

Command: `npm --prefix backend test`

Result:

```text
Test Files  6 failed | 17 passed (23)
Tests       6 failed | 125 passed | 50 skipped (181)
```

Remaining failures:
- `tests/auth.test.js` — 4 failures: admin seed login/settings fixture mismatch (`401`) and `sinceYear` fixture expecting `2015` while DB has `2002`.
- `tests/aboutCms.test.js` — fixture expects 9 CMS items, DB has 5.
- `tests/homepage-sections.test.js` — bestseller/trending sync fixture mismatch.
- `tests/admin-modules.test.js`, `tests/admin-products.test.js`, `tests/homepage-hero-products.test.js` — suite-level failures caused by admin fixture login `401` / local DB state.

These failures are in fixture/seed/data-alignment areas and were not modified to avoid changing business logic or mutating database records. I do not claim the full backend suite is green.

### Frontend production build (passed)

Command: `npm --prefix frontend run build`

Result:

```text
✓ Compiled successfully
✓ Generating static pages (82/82)
```

### Dependency audit

Commands: `npm --prefix backend audit --json`, `npm --prefix frontend audit --json`

Backend after non-breaking `npm audit fix`:

```text
critical 2, high 6, moderate 1, total 9
Packages: @prisma/config, @vitest/mocker, deepmerge-ts, effect, nodemailer,
prisma, tinypool, vitest, zod
```

Frontend after non-breaking `npm audit fix` (reduced from 17 to 11):

```text
critical 1, high 5, moderate 5, total 11
Packages: @next/eslint-plugin-next, eslint, eslint-config-next, file-entry-cache,
flat-cache, glob, minimatch, next, postcss, rimraf, zod
```

Remaining fixes require major-version upgrades (`next@16.5.3`, `zod@4.6.7`, `vitest@5.1.2`, `nodemailer@10.6.8`, `eslint@10.17.0`, etc.). I did not run `npm audit fix --force` because that would be a blind breaking upgrade. These require a separate compatibility/test pass.

---

## Remaining risks / required production actions

1. **Rotate all exposed credentials immediately** (Supabase service-role key, JWT/cookie secrets, Cloudinary secret/API key, Razorpay keys) and scrub Git history. Working-tree redaction is not sufficient.
2. Configure production secrets: `JWT_SECRET`, `AUTH_COOKIE_SECRET`, `ENCRYPTION_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `NIMBUSPOST_WEBHOOK_SECRET` or `COURIER_WEBHOOK_SECRET`, `EMAIL_WEBHOOK_SECRET`/Svix secret, `WHATSAPP_APP_SECRET`.
3. Align `FRONTEND_URL` allowlist with all production frontend origins; CSRF checks depend on it.
4. If `COOKIE_SAMESITE=none` is required, keep `secure: true` and enforce HTTPS everywhere.
5. Complete dependency major upgrades in a dedicated branch with full regression testing.
6. Resolve the remaining non-security full-suite test fixture failures before release.
7. Review Supabase dashboard policies/roles manually; no RLS policy changes were applied here.
8. Commit these changes only after review; the worktree contains pre-existing unrelated modifications.

---

## Summary

Critical/high issues confirmed and fixed in source: exposed credentials, webhook authentication bypasses, frontend role-cookie fail-open, customer account takeover via phone, payment order/ownership binding, CSRF, admin route authorization gaps, and hardcoded signing secrets. Medium issues addressed: stored XSS/JSON-LD injection and payment input validation/rate limits.

Verification is partial: targeted security/payment/customer/build checks pass, but the full backend suite still has 6 fixture/data-related failures and dependency audits still report vulnerabilities requiring major upgrades. No fix in this report is claimed to be production-verified beyond the exact commands and results listed above.
