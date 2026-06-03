# Ayur Vriksh — Ayurvedic E-commerce Platform

## Original Problem Statement
User wants a full-stack web app for selling Ayurvedic medicines for an existing brand. Stack: React + Express/Node + MongoDB (built with FastAPI due to env constraint — functionally identical). Trust + purity theme with earthy tones (forest green, cream, brown), Playfair Display + Poppins fonts.

## Architecture
- **Frontend**: React 19 + React Router 7 + Tailwind + SWR + sonner toasts + lucide-react icons
- **Backend**: FastAPI (Python) + Motor (async MongoDB) + JWT auth (bcrypt) at port 8001
- **Database**: MongoDB (`MONGO_URL`, `DB_NAME` from env)
- **State**: AppContext (auth + cart) — JWT in localStorage, cart in localStorage

## User Personas
1. **Customer (Guest/Logged-in)**: Browses remedies, filters by Health Concern / Dosha, adds to cart, checks out (COD or Razorpay-mock), books doctor consult.
2. **Admin**: Manages product catalog, views all orders + consultations, sees dashboard stats.

## Core Requirements (Static)
1. Earthy/organic visual identity (forest green #2C5E3B, cream #FDFBF7, bark #8C5A35)
2. Playfair Display (headings) + Poppins (body)
3. Trust badges visible site-wide
4. "Shop by Health Concern" + "Shop by Dosha" filters
5. Ingredient transparency on product pages
6. Floating Doctor Consultation CTA
7. Guest checkout supported
8. Hindi/Hinglish search keywords supported

## Completed (Jan 2026)
### Backend (FastAPI) — `/app/backend/server.py`
- ✅ Auth: `/api/auth/signup`, `/api/auth/login`, `/api/auth/me` (JWT + bcrypt, 30-day expiry)
- ✅ Products: `/api/products` (list + filter by concern/dosha/q/featured), `/api/products/{slug}`
- ✅ Categories: `/api/categories` (6 health concerns + 3 doshas with images)
- ✅ Checkout: `/api/checkout` (guest + auth, COD + razorpay-mock), `/api/orders/{id}/mock-pay`, `/api/orders/{id}`, `/api/my/orders`
- ✅ Consultations: `/api/consultations`
- ✅ Admin: stats, products CRUD, orders list, consultations list (RBAC enforced 403/401)
- ✅ Seed: 10 Ayurvedic products + admin user (idempotent on lifespan)

### Frontend (React) — `/app/frontend/src/`
- ✅ Home (hero, trust badges, concerns grid, doshas grid, featured products, consult CTA)
- ✅ Navbar (logo, search, shop links, cart badge, login/user, admin link, mobile menu)
- ✅ Products listing with sidebar filters
- ✅ Product detail (image, price, ingredients, benefits, dosage, badges, qty +/-, Add to Cart, Buy Now)
- ✅ Cart (qty +/-, remove, totals, free shipping ≥ ₹499)
- ✅ Checkout (guest checkout, address form, COD + Razorpay-mock)
- ✅ Order success page
- ✅ Auth (login + signup toggle)
- ✅ Doctor consultation FAB (floating button + modal)
- ✅ Standalone /consultation page
- ✅ Admin dashboard (stats cards, products table with create/edit/delete modal, orders tab, consultations tab)
- ✅ Footer

## Testing
- **Backend**: 26/26 pytest cases passed (iter 1) — all endpoints, RBAC, auth, checkout flows
- **Frontend**: 25/26 e2e scenarios passed (iter 2) — only LOW priority FAB z-index nit, now fixed

## Backlog (Prioritized)
### P0 (next session, when user gives real credentials)
- Real Razorpay integration (keys: RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET, webhook secret)
- Stripe integration for international payments
- Emergent-managed Google OAuth (social login)

### P1
- Order tracking / status updates for users (`/my/orders` page in UI)
- Email transactional notifications (order confirmation, shipping)
- Product image upload (currently URL-based)
- Razorpay webhook handler with signature verification

### P2
- Wishlist / Saved items
- Product reviews + rating submission flow
- Coupon codes / discounts
- Multi-image product gallery zoom
- Blog / Ayurveda knowledge articles for SEO
- WhatsApp order updates

## Credentials
See `/app/memory/test_credentials.md`
