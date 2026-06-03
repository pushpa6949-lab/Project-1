# Ayur Vriksh — Ayurvedic E-commerce Platform

## Original Problem Statement
User wanted a full-stack Ayurvedic medicine e-commerce site for an existing brand. Trust + purity theme (forest green, cream, brown). React + (Express was requested → built with FastAPI due to env supervisor constraint, functionally identical) + MongoDB.

## Architecture
- **Frontend**: React 19 + React Router 7 + Tailwind + SWR + sonner + lucide-react
- **Backend**: FastAPI + Motor (async MongoDB) at port 8001
- **Auth**: Dual — JWT (email/password, bcrypt) + Cookie-based session (Emergent Google OAuth)
- **Payments**: COD + Razorpay (mock until real keys) + Stripe (test mode via STRIPE_API_KEY=sk_test_emergent)
- **DB**: MongoDB collections: users, user_sessions, products, orders, consultations, payment_transactions

## Completed (Jan 2026)

### Iteration 1 (MVP)
- Backend: Auth (signup/login/me), Products (list/filter/slug/categories), Checkout (COD + Razorpay mock), Orders, Consultations, Admin CRUD + stats
- Frontend: Home (hero + Health Concern + Dosha grids + Trust Badges + Featured + Consult CTA), Products listing+filters, Product detail (ingredients/benefits/dosage), Cart, Checkout, Auth, Order Success, Admin Dashboard, Doctor Consultation FAB + page
- Seed: 10 Ayurvedic products + admin user (auto on startup)
- Tests: **26/26 backend pass, 25/26 frontend pass (LOW issue fixed)**

### Iteration 2 (Stripe + Google Auth + My Orders)
- **Customer `/my/orders` page** with status badges, item thumbnails, total, click-to-detail
- **Stripe checkout** real test-mode integration via `emergentintegrations` library — creates pending order + payment_transactions row, server-side authoritative pricing, polling-based status confirmation, webhook handler with signature, idempotent paid-marking
- **Emergent Google OAuth**: `Continue with Google` button → redirect to auth.emergentagent.com → callback → session-exchange → httpOnly cookie + DB session record → unified with existing JWT auth via dual-mode `get_current_user` (cookie OR bearer)
- **errMsg() helper** added to gracefully handle FastAPI 422 detail arrays in toasts (HIGH bug fixed)
- Tests: **39/39 backend pass, 100% frontend retest pass**, full Stripe redirect to checkout.stripe.com verified

## Backlog (Prioritized)

### P0 (waiting on user)
- **Razorpay real integration** — user is purchasing test keys from https://dashboard.razorpay.com/signup; will swap mock for real once `rzp_test_xxx` + secret provided

### P1 (next session)
- **Wishlist** — heart icon on product cards, /wishlist page
- **Product reviews + ratings** submission (currently display-only)
- **Coupon codes / promo discounts** at checkout
- **Multi-image product gallery zoom** (currently single image)
- **Blog / Ayurveda Knowledge articles** for SEO
- **WhatsApp order update notifications**
- **Email notifications** (order confirmation, shipping) via SendGrid/Resend

### P2 (later)
- Customer profile/address book management
- Product import via CSV in admin
- Inventory alerts when stock low
- Multi-language (Hindi UI toggle)
- Free Dosha Quiz (engagement booster — was suggested as 30-40% AOV uplift)

## Credentials
See `/app/memory/test_credentials.md`

## Test Reports
- `/app/test_reports/iteration_1.json` — Backend MVP ✅
- `/app/test_reports/iteration_2.json` — Frontend MVP ✅
- `/app/test_reports/iteration_3.json` — Stripe + Google Auth + My Orders ✅ (bug found)
- `/app/test_reports/iteration_4.json` — 422 toast crash bug fixed ✅
