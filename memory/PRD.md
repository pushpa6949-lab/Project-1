# Ayur Vriksh — Ayurvedic E-commerce Platform

## Original Problem Statement
User wanted a full-stack Ayurvedic medicine e-commerce site for an existing brand. Trust + purity theme (forest green, cream, brown). React + (Express requested → built FastAPI due to env supervisor constraint, functionally identical) + MongoDB.

## Architecture
- **Frontend**: React 19 + React Router 7 + Tailwind + SWR + react-markdown + sonner + lucide-react
- **Backend**: FastAPI + Motor (async MongoDB) at port 8001
- **Auth**: Dual — JWT email/password (bcrypt) + Bearer session_token (Emergent Google OAuth, cookie-fallback for envs without ingress CORS limits)
- **Payments**: COD + Razorpay (mock) + Stripe (real test mode via sk_test_emergent)
- **Notifications**: Email + WhatsApp (mock-logged to admin dashboard)
- **DB Collections**: users, user_sessions, products, orders, payment_transactions, consultations, wishlist, reviews, coupons, blog_posts, notifications

## Completed (Jan 2026)

### Iteration 1 — MVP
Auth, Products list/filter/detail, COD checkout, Cart, Admin CRUD, Consultations FAB+page, Trust badges, Home (Hero + Health Concerns + Doshas + Featured), 10 seeded products.

### Iteration 2 — Stripe + Google + My Orders + 422 toast fix
- Customer `/my/orders` with status badges
- Stripe real-mode checkout (server-authoritative pricing, polling status, idempotent paid-marking, webhook)
- Emergent Google OAuth with dual cookie/Bearer auth model
- `errMsg()` helper for FastAPI 422 toast crash fix

### Iteration 3 — 6 Major Features + CORS fix
- **Wishlist** — heart icon on all product cards + /wishlist page
- **Reviews & ratings** — auto-publish, recompute product aggregate, upsert per user
- **Coupons** — 3 seeded (WELCOME10, AYUSH50, WELLNESS20); validate+apply at checkout (COD & Stripe); admin CRUD
- **Multi-image gallery** — main + thumbnails + click-to-zoom modal on product detail
- **Blog / Ayurveda Journal** — 4 seeded SEO-rich articles, react-markdown rendering with custom styled h2/lists/bold/links
- **Mock Email + WhatsApp notifications** — fire on every order; admin dashboard "Notifications" tab; real send no-op until SENDGRID/RESEND/TWILIO keys provided
- **CRITICAL CORS fix** — removed withCredentials globally; ingress wildcard origin compatible now; Google session_token via Bearer fallback
- **Mobile responsive audit** — all pages verified on 390px viewport

## Test Status (cumulative)
- Backend: **80/80 pytest pass** across all features
- Frontend: **All 6+ flows verified** end-to-end via Playwright + screenshots; blog markdown rendering fixed (h2=3, strong=2, li=16 on flagship post)

## Backlog (Prioritized)

### P0 (waiting on user keys to enable real flows)
- **Razorpay real keys** — flow built, swap `rzp_test_MOCK_KEY` constant + add signature verification when user provides `rzp_test_xxx`+secret
- **SendGrid/Resend API key** — wire `_log_notification` real-send branch (~5 min once key provided)
- **Twilio Account SID+Auth Token** — wire WhatsApp branch (~10 min once provided)

### P1
- Customer profile + address book
- Order tracking timeline (shipped, out for delivery, delivered)
- Product image upload via admin (replace URL field with file uploader)
- Real Razorpay webhook signature verification

### P2
- Free Dosha Quiz engagement feature (AOV uplift)
- Subscription / repeat order
- Multi-language Hindi UI toggle
- Inventory low-stock alerts
- CSV product import

## Credentials
See `/app/memory/test_credentials.md`

## Test Reports
- iteration_1 — Backend MVP ✅
- iteration_2 — Frontend MVP ✅
- iteration_3 — Stripe + Google + MyOrders + Bug found ✅
- iteration_4 — 422 toast fix ✅
- iteration_5 — 6 new features + CORS fix; 80/80 backend, 1 markdown UI bug (now fixed) ✅
