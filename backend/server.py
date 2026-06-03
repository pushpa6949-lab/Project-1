"""Ayurvedic E-commerce Backend (FastAPI + MongoDB)."""
import os
import uuid
import jwt
import bcrypt
import httpx
from datetime import datetime, timedelta, timezone
from typing import Optional, List, Annotated
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Depends, status, Request, Response, Cookie, Header
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field, EmailStr, BeforeValidator, ConfigDict
from motor.motor_asyncio import AsyncIOMotorClient
from bson import ObjectId
from dotenv import load_dotenv

from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionRequest,
)

load_dotenv()

MONGO_URL = os.environ.get("MONGO_URL")
DB_NAME = os.environ.get("DB_NAME")
JWT_SECRET = os.environ.get("JWT_SECRET", "ayur-secret-change-in-prod-2026")
JWT_ALGO = "HS256"
JWT_EXP_DAYS = 30

# --- DB Setup ---
mongo_client = AsyncIOMotorClient(MONGO_URL)
db = mongo_client[DB_NAME]


def now_utc():
    return datetime.now(timezone.utc).isoformat()


# --- Helpers / Schemas ---
def to_oid_str(v):
    if isinstance(v, ObjectId):
        return str(v)
    return v


PyObjectId = Annotated[str, BeforeValidator(to_oid_str)]


class BaseDoc(BaseModel):
    model_config = ConfigDict(populate_by_name=True, arbitrary_types_allowed=True)


# Auth
class SignupReq(BaseModel):
    name: str
    email: EmailStr
    password: str
    phone: Optional[str] = None


class LoginReq(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    name: str
    email: str
    phone: Optional[str] = None
    role: str = "user"


# Product
class Product(BaseModel):
    id: Optional[str] = None
    name: str
    slug: str
    description: str
    price: float
    mrp: float
    image: str
    images: List[str] = []
    health_concerns: List[str] = []  # ["digestion", "immunity", "hair_fall", "joint_pain", "stress", "skin"]
    doshas: List[str] = []  # ["vata", "pitta", "kapha"]
    ingredients: List[dict] = []  # [{name, benefit}]
    benefits: List[str] = []
    dosage: str = ""
    stock: int = 100
    rating: float = 4.5
    reviews_count: int = 0
    badges: List[str] = []  # ["100% Natural", "Ayush Certified"]
    featured: bool = False


class CartItem(BaseModel):
    product_id: str
    qty: int


class AddToCartReq(BaseModel):
    product_id: str
    qty: int = 1


class CheckoutReq(BaseModel):
    items: List[CartItem]
    address: dict  # {name, phone, line1, city, state, pincode}
    payment_method: str  # "cod" | "razorpay"
    guest_email: Optional[EmailStr] = None
    guest_name: Optional[str] = None
    coupon_code: Optional[str] = None


class ConsultationReq(BaseModel):
    name: str
    phone: str
    email: Optional[EmailStr] = None
    concern: str
    preferred_time: str
    notes: Optional[str] = None


# --- App / Lifecycle ---
@asynccontextmanager
async def lifespan(app: FastAPI):
    await seed_products()
    await seed_admin()
    await seed_coupons()
    await seed_blog()
    await backfill_product_galleries()
    yield
    mongo_client.close()


app = FastAPI(title="Ayur Vriksh API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=".*",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

security = HTTPBearer(auto_error=False)


# --- Auth Helpers ---
def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def create_token(user_id: str, role: str) -> str:
    payload = {
        "sub": user_id,
        "role": role,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    session_token: Optional[str] = Cookie(default=None),
) -> dict:
    """Resolve current user from:
    - Cookie 'session_token' (Google Emergent Auth flow — if cookies usable)
    - Authorization Bearer JWT (email/password flow)
    - Authorization Bearer = session_token (Google fallback when cookies blocked by CORS/ingress)
    """
    # 1) Cookie-based session (Google) — may not work in some preview envs
    if session_token:
        sess = await db.user_sessions.find_one({"session_token": session_token})
        if sess:
            exp = sess.get("expires_at")
            if isinstance(exp, str):
                exp = datetime.fromisoformat(exp)
            if exp and exp.tzinfo is None:
                exp = exp.replace(tzinfo=timezone.utc)
            if not exp or exp >= datetime.now(timezone.utc):
                user = await db.users.find_one({"_id": sess["user_id"]})
                if user:
                    return user
    # 2) Bearer header — try JWT first, then session_token fallback
    if credentials:
        token = credentials.credentials
        # JWT
        try:
            payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
            user = await db.users.find_one({"_id": payload["sub"]})
            if user:
                return user
        except jwt.PyJWTError:
            pass
        # Session token (Google OAuth) sent as Bearer fallback
        sess = await db.user_sessions.find_one({"session_token": token})
        if sess:
            user = await db.users.find_one({"_id": sess["user_id"]})
            if user:
                return user
    raise HTTPException(status_code=401, detail="Not authenticated")


async def get_optional_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    session_token: Optional[str] = Cookie(default=None),
) -> Optional[dict]:
    try:
        return await get_current_user(credentials, session_token)
    except HTTPException:
        return None


async def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Admin access required")
    return user


def user_to_out(u: dict) -> UserOut:
    return UserOut(
        id=u["_id"], name=u["name"], email=u["email"],
        phone=u.get("phone"), role=u.get("role", "user"),
    )


def serialize(doc: dict) -> dict:
    if not doc:
        return doc
    doc = dict(doc)
    if "_id" in doc:
        doc["id"] = doc.pop("_id")
    return doc


# --- Routes ---
@app.get("/api/")
async def root():
    return {"app": "Ayur Vriksh", "status": "ok"}


# Auth
@app.post("/api/auth/signup")
async def signup(req: SignupReq):
    existing = await db.users.find_one({"email": req.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    user_doc = {
        "_id": user_id,
        "name": req.name,
        "email": req.email.lower(),
        "phone": req.phone,
        "password_hash": hash_password(req.password),
        "role": "user",
        "created_at": now_utc(),
    }
    await db.users.insert_one(user_doc)
    token = create_token(user_id, "user")
    return {"token": token, "user": user_to_out(user_doc).model_dump()}


@app.post("/api/auth/login")
async def login(req: LoginReq):
    user = await db.users.find_one({"email": req.email.lower()})
    if not user or not verify_password(req.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["_id"], user.get("role", "user"))
    return {"token": token, "user": user_to_out(user).model_dump()}


@app.get("/api/auth/me")
async def me(user=Depends(get_current_user)):
    return user_to_out(user).model_dump()


# Products
@app.get("/api/products")
async def list_products(
    concern: Optional[str] = None,
    dosha: Optional[str] = None,
    q: Optional[str] = None,
    featured: Optional[bool] = None,
    limit: int = 100,
):
    query = {}
    if concern:
        query["health_concerns"] = concern
    if dosha:
        query["doshas"] = dosha
    if featured is not None:
        query["featured"] = featured
    if q:
        # Hindi/Hinglish friendly: substring case-insensitive on name + description + ingredients
        regex = {"$regex": q, "$options": "i"}
        query["$or"] = [
            {"name": regex}, {"description": regex},
            {"slug": regex}, {"keywords": regex},
        ]
    cursor = db.products.find(query).limit(limit)
    return [serialize(p) async for p in cursor]


@app.get("/api/products/{slug}")
async def get_product(slug: str):
    p = await db.products.find_one({"slug": slug})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    return serialize(p)


# Categories
@app.get("/api/categories")
async def categories():
    return {
        "health_concerns": [
            {"key": "digestion", "label": "Digestion", "icon": "Leaf",
             "image": "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "immunity", "label": "Immunity", "icon": "Shield",
             "image": "https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "hair_fall", "label": "Hair Fall", "icon": "Sparkles",
             "image": "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "joint_pain", "label": "Joint Pain", "icon": "Activity",
             "image": "https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "stress", "label": "Stress & Sleep", "icon": "Moon",
             "image": "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "skin", "label": "Skin Care", "icon": "Flower",
             "image": "https://images.pexels.com/photos/6978215/pexels-photo-6978215.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
        ],
        "doshas": [
            {"key": "vata", "label": "Vata", "desc": "Air & Space — Balance with grounding herbs",
             "image": "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "pitta", "label": "Pitta", "desc": "Fire & Water — Cooling and calming herbs",
             "image": "https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
            {"key": "kapha", "label": "Kapha", "desc": "Earth & Water — Energizing herbs",
             "image": "https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"},
        ],
    }


# Checkout / Orders
@app.post("/api/checkout")
async def checkout(req: CheckoutReq, user: Optional[dict] = Depends(get_optional_user)):
    # Compute total
    total = 0.0
    items_detail = []
    for item in req.items:
        p = await db.products.find_one({"_id": item.product_id})
        if not p:
            raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found")
        subtotal = float(p["price"]) * item.qty
        total += subtotal
        items_detail.append({
            "product_id": item.product_id,
            "name": p["name"],
            "image": p["image"],
            "price": p["price"],
            "qty": item.qty,
            "subtotal": subtotal,
        })

    shipping = 0 if total >= 499 else 49

    # Coupon discount
    discount = 0.0
    coupon_applied = None
    if req.coupon_code:
        c = await db.coupons.find_one({"code": req.coupon_code.upper().strip()})
        if c and c.get("active", True) and total >= c.get("min_order", 0):
            if c["discount_type"] == "percent":
                discount = total * (c["value"] / 100)
                if c.get("max_discount"):
                    discount = min(discount, c["max_discount"])
            else:
                discount = c["value"]
            discount = round(min(discount, total), 2)
            coupon_applied = {"code": c["code"], "discount": discount}

    grand_total = round(total + shipping - discount, 2)

    order_id = "AYR" + uuid.uuid4().hex[:10].upper()
    order_doc = {
        "_id": order_id,
        "user_id": user["_id"] if user else None,
        "guest_email": req.guest_email,
        "guest_name": req.guest_name,
        "items": items_detail,
        "address": req.address,
        "payment_method": req.payment_method,
        "subtotal": total,
        "shipping": shipping,
        "discount": discount,
        "coupon": coupon_applied,
        "total": grand_total,
        "status": "confirmed" if req.payment_method == "cod" else "pending_payment",
        "created_at": now_utc(),
    }
    await db.orders.insert_one(order_doc)

    # Fire notifications (mocked log until real keys provided)
    notify_email = (user["email"] if user else req.guest_email) or ""
    notify_phone = req.address.get("phone")
    notify_name = req.address.get("name") or (user["name"] if user else req.guest_name) or "Customer"
    if notify_email:
        await _log_notification(
            "email", notify_email,
            f"Order Confirmed · Ayur Vriksh · {order_id}",
            f"Hi {notify_name},\n\nThank you for your order! Your order {order_id} for ₹{grand_total} has been confirmed.\nPayment: {req.payment_method.upper()}\n\nWith gratitude,\nAyur Vriksh",
            order_id=order_id,
        )
    if notify_phone:
        await _log_notification(
            "whatsapp", notify_phone,
            "Order Confirmation",
            f"🌿 Ayur Vriksh: Hi {notify_name}, your order {order_id} (₹{grand_total}) is confirmed. We'll ship soon.",
            order_id=order_id,
        )

    # Mock Razorpay order id if needed
    razorpay = None
    if req.payment_method == "razorpay":
        razorpay = {
            "razorpay_order_id": "order_mock_" + uuid.uuid4().hex[:12],
            "key_id": "rzp_test_MOCK_KEY",
            "amount": int(grand_total * 100),
            "currency": "INR",
            "demo_mode": True,
        }

    return {"order": serialize(order_doc), "razorpay": razorpay}


@app.post("/api/orders/{order_id}/mock-pay")
async def mock_pay(order_id: str):
    """Mock Razorpay payment confirmation (demo mode)."""
    o = await db.orders.find_one({"_id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="Order not found")
    await db.orders.update_one({"_id": order_id}, {"$set": {"status": "paid", "paid_at": now_utc()}})
    return {"status": "paid", "order_id": order_id}


@app.get("/api/orders/{order_id}")
async def get_order(order_id: str):
    o = await db.orders.find_one({"_id": order_id})
    if not o:
        raise HTTPException(status_code=404, detail="Order not found")
    return serialize(o)


@app.get("/api/my/orders")
async def my_orders(user=Depends(get_current_user)):
    cursor = db.orders.find({"user_id": user["_id"]}).sort("created_at", -1)
    return [serialize(o) async for o in cursor]


# Doctor Consultation
@app.post("/api/consultations")
async def book_consultation(req: ConsultationReq):
    cid = str(uuid.uuid4())
    doc = {
        "_id": cid,
        "name": req.name,
        "phone": req.phone,
        "email": req.email,
        "concern": req.concern,
        "preferred_time": req.preferred_time,
        "notes": req.notes,
        "status": "pending",
        "created_at": now_utc(),
    }
    await db.consultations.insert_one(doc)
    return {"id": cid, "message": "Consultation booked. Our Ayurvedic doctor will contact you shortly."}


# --- Admin Endpoints ---
@app.get("/api/admin/products")
async def admin_list_products(admin=Depends(require_admin)):
    return [serialize(p) async for p in db.products.find()]


@app.post("/api/admin/products")
async def admin_create_product(p: Product, admin=Depends(require_admin)):
    if not p.id:
        p.id = str(uuid.uuid4())
    doc = p.model_dump()
    doc["_id"] = doc.pop("id")
    await db.products.insert_one(doc)
    return serialize(doc)


@app.put("/api/admin/products/{product_id}")
async def admin_update_product(product_id: str, p: Product, admin=Depends(require_admin)):
    doc = p.model_dump(exclude={"id"})
    res = await db.products.update_one({"_id": product_id}, {"$set": doc})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Not found")
    updated = await db.products.find_one({"_id": product_id})
    return serialize(updated)


@app.delete("/api/admin/products/{product_id}")
async def admin_delete_product(product_id: str, admin=Depends(require_admin)):
    res = await db.products.delete_one({"_id": product_id})
    return {"deleted": res.deleted_count}


@app.get("/api/admin/orders")
async def admin_list_orders(admin=Depends(require_admin)):
    return [serialize(o) async for o in db.orders.find().sort("created_at", -1)]


@app.get("/api/admin/consultations")
async def admin_list_consultations(admin=Depends(require_admin)):
    return [serialize(c) async for c in db.consultations.find().sort("created_at", -1)]


@app.get("/api/admin/stats")
async def admin_stats(admin=Depends(require_admin)):
    return {
        "products": await db.products.count_documents({}),
        "orders": await db.orders.count_documents({}),
        "users": await db.users.count_documents({}),
        "consultations": await db.consultations.count_documents({}),
    }


# =========================
# Google Auth (Emergent)
# =========================
class SessionExchangeReq(BaseModel):
    session_id: str


@app.post("/api/auth/google/session")
async def google_session(req: SessionExchangeReq, response: Response):
    """Exchange Emergent session_id for our user + cookie session."""
    async with httpx.AsyncClient(timeout=15) as client:
        try:
            r = await client.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": req.session_id},
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Auth upstream error: {e}")
    if r.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_id")
    data = r.json()
    email = (data.get("email") or "").lower()
    name = data.get("name") or email.split("@")[0]
    picture = data.get("picture")
    session_token = data.get("session_token")
    if not email or not session_token:
        raise HTTPException(status_code=400, detail="Incomplete session data")

    # Upsert user
    user = await db.users.find_one({"email": email})
    if not user:
        user_id = str(uuid.uuid4())
        user = {
            "_id": user_id, "name": name, "email": email,
            "picture": picture, "password_hash": None, "role": "user",
            "auth_provider": "google", "created_at": now_utc(),
        }
        await db.users.insert_one(user)
    else:
        await db.users.update_one(
            {"_id": user["_id"]},
            {"$set": {"name": name, "picture": picture, "last_login": now_utc()}}
        )
        user["name"] = name

    # Create session record (7 days)
    expires_at = datetime.now(timezone.utc) + timedelta(days=7)
    await db.user_sessions.insert_one({
        "session_token": session_token,
        "user_id": user["_id"],
        "expires_at": expires_at,
        "created_at": now_utc(),
    })

    # Set httpOnly cookie
    response.set_cookie(
        key="session_token", value=session_token,
        max_age=7 * 24 * 3600, httponly=True,
        secure=True, samesite="none", path="/",
    )
    return {"user": user_to_out(user).model_dump(), "session_token": session_token}


@app.post("/api/auth/logout")
async def logout(response: Response, session_token: Optional[str] = Cookie(default=None)):
    if session_token:
        await db.user_sessions.delete_one({"session_token": session_token})
    response.delete_cookie("session_token", path="/", samesite="none", secure=True)
    return {"ok": True}


# =========================
# Stripe Checkout
# =========================
class StripeSessionReq(BaseModel):
    items: List[CartItem]
    address: dict
    origin_url: str
    guest_email: Optional[EmailStr] = None
    guest_name: Optional[str] = None
    coupon_code: Optional[str] = None


def _compute_order_totals(items_detail):
    subtotal = sum(i["subtotal"] for i in items_detail)
    shipping = 0 if subtotal >= 499 else 49
    return subtotal, shipping, subtotal + shipping


@app.post("/api/checkout/stripe-session")
async def create_stripe_session(
    req: StripeSessionReq,
    request: Request,
    user: Optional[dict] = Depends(get_optional_user),
):
    # Server-side authoritative price compute
    items_detail = []
    for item in req.items:
        p = await db.products.find_one({"_id": item.product_id})
        if not p:
            raise HTTPException(status_code=404, detail=f"Product {item.product_id} not found")
        items_detail.append({
            "product_id": item.product_id, "name": p["name"], "image": p["image"],
            "price": p["price"], "qty": item.qty, "subtotal": float(p["price"]) * item.qty,
        })
    subtotal, shipping, _ = _compute_order_totals(items_detail)

    # Apply coupon if present
    discount = 0.0
    coupon_applied = None
    if req.coupon_code:
        c = await db.coupons.find_one({"code": req.coupon_code.upper().strip()})
        if c and c.get("active", True) and subtotal >= c.get("min_order", 0):
            if c["discount_type"] == "percent":
                discount = subtotal * (c["value"] / 100)
                if c.get("max_discount"):
                    discount = min(discount, c["max_discount"])
            else:
                discount = c["value"]
            discount = round(min(discount, subtotal), 2)
            coupon_applied = {"code": c["code"], "discount": discount}
    total = round(subtotal + shipping - discount, 2)

    # Create order with pending status first
    order_id = "AYR" + uuid.uuid4().hex[:10].upper()
    order_doc = {
        "_id": order_id,
        "user_id": user["_id"] if user else None,
        "guest_email": req.guest_email,
        "guest_name": req.guest_name,
        "items": items_detail, "address": req.address,
        "payment_method": "stripe",
        "subtotal": subtotal, "shipping": shipping,
        "discount": discount, "coupon": coupon_applied,
        "total": total,
        "status": "pending_payment", "created_at": now_utc(),
    }
    await db.orders.insert_one(order_doc)

    # Initialize Stripe checkout
    origin = req.origin_url.rstrip("/")
    success_url = f"{origin}/stripe-return?session_id={{CHECKOUT_SESSION_ID}}&order_id={order_id}"
    cancel_url = f"{origin}/checkout"
    host_url = str(request.base_url)
    webhook_url = f"{host_url.rstrip('/')}/api/webhook/stripe"
    stripe = StripeCheckout(api_key=os.environ["STRIPE_API_KEY"], webhook_url=webhook_url)

    co_req = CheckoutSessionRequest(
        amount=float(total),
        currency="inr",
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={"order_id": order_id, "user_email": (user or {}).get("email", req.guest_email or "guest")},
    )
    session = await stripe.create_checkout_session(co_req)

    # Persist payment transaction (mandatory)
    await db.payment_transactions.insert_one({
        "_id": session.session_id,
        "order_id": order_id,
        "amount": float(total),
        "currency": "inr",
        "metadata": {"order_id": order_id},
        "payment_status": "initiated",
        "status": "open",
        "created_at": now_utc(),
    })

    return {"url": session.url, "session_id": session.session_id, "order_id": order_id}


@app.get("/api/checkout/stripe-status/{session_id}")
async def stripe_status(session_id: str, request: Request):
    txn = await db.payment_transactions.find_one({"_id": session_id})
    if not txn:
        raise HTTPException(status_code=404, detail="Session not found")
    # If already finalized, return cached
    if txn["payment_status"] in ("paid", "expired", "failed"):
        return {
            "payment_status": txn["payment_status"], "status": txn["status"],
            "order_id": txn["order_id"], "amount": txn["amount"],
        }
    # Poll Stripe
    host_url = str(request.base_url)
    webhook_url = f"{host_url.rstrip('/')}/api/webhook/stripe"
    stripe = StripeCheckout(api_key=os.environ["STRIPE_API_KEY"], webhook_url=webhook_url)
    s = await stripe.get_checkout_status(session_id)

    update = {"status": s.status, "payment_status": s.payment_status, "updated_at": now_utc()}
    await db.payment_transactions.update_one({"_id": session_id}, {"$set": update})

    # Only mark order paid once
    if s.payment_status == "paid" and txn["payment_status"] != "paid":
        await db.orders.update_one(
            {"_id": txn["order_id"]},
            {"$set": {"status": "paid", "paid_at": now_utc()}}
        )
    elif s.status == "expired":
        await db.orders.update_one(
            {"_id": txn["order_id"]},
            {"$set": {"status": "cancelled"}}
        )

    return {
        "payment_status": s.payment_status, "status": s.status,
        "order_id": txn["order_id"], "amount": s.amount_total / 100 if s.amount_total else txn["amount"],
    }


@app.post("/api/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    host_url = str(request.base_url)
    webhook_url = f"{host_url.rstrip('/')}/api/webhook/stripe"
    stripe = StripeCheckout(api_key=os.environ["STRIPE_API_KEY"], webhook_url=webhook_url)
    try:
        evt = await stripe.handle_webhook(body, signature)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Invalid webhook: {e}")
    if evt and evt.session_id:
        txn = await db.payment_transactions.find_one({"_id": evt.session_id})
        if txn and txn.get("payment_status") != "paid" and evt.payment_status == "paid":
            await db.payment_transactions.update_one(
                {"_id": evt.session_id},
                {"$set": {"payment_status": "paid", "status": "complete"}}
            )
            await db.orders.update_one(
                {"_id": txn["order_id"]},
                {"$set": {"status": "paid", "paid_at": now_utc()}}
            )
    return {"received": True}


# =========================
# Wishlist (auth required)
# =========================
class WishlistToggleReq(BaseModel):
    product_id: str


@app.get("/api/wishlist")
async def list_wishlist(user=Depends(get_current_user)):
    cursor = db.wishlist.find({"user_id": user["_id"]})
    items = [w async for w in cursor]
    if not items:
        return []
    pids = [w["product_id"] for w in items]
    prods = {p["_id"]: p async for p in db.products.find({"_id": {"$in": pids}})}
    return [serialize(prods[w["product_id"]]) for w in items if w["product_id"] in prods]


@app.post("/api/wishlist/toggle")
async def toggle_wishlist(req: WishlistToggleReq, user=Depends(get_current_user)):
    existing = await db.wishlist.find_one({"user_id": user["_id"], "product_id": req.product_id})
    if existing:
        await db.wishlist.delete_one({"_id": existing["_id"]})
        return {"in_wishlist": False}
    await db.wishlist.insert_one({
        "_id": str(uuid.uuid4()),
        "user_id": user["_id"],
        "product_id": req.product_id,
        "created_at": now_utc(),
    })
    return {"in_wishlist": True}


@app.get("/api/wishlist/ids")
async def wishlist_ids(user=Depends(get_current_user)):
    cursor = db.wishlist.find({"user_id": user["_id"]}, {"product_id": 1})
    return [w["product_id"] async for w in cursor]


# =========================
# Reviews (auth required to submit; public to read)
# =========================
class ReviewReq(BaseModel):
    rating: int  # 1-5
    title: Optional[str] = None
    body: str


@app.get("/api/products/{product_id}/reviews")
async def list_reviews(product_id: str):
    cursor = db.reviews.find({"product_id": product_id}).sort("created_at", -1)
    return [serialize(r) async for r in cursor]


@app.post("/api/products/{product_id}/reviews")
async def submit_review(product_id: str, req: ReviewReq, user=Depends(get_current_user)):
    if not (1 <= req.rating <= 5):
        raise HTTPException(status_code=400, detail="Rating must be 1-5")
    p = await db.products.find_one({"_id": product_id})
    if not p:
        raise HTTPException(status_code=404, detail="Product not found")
    # One review per user per product — upsert
    rid = str(uuid.uuid4())
    existing = await db.reviews.find_one({"product_id": product_id, "user_id": user["_id"]})
    doc = {
        "product_id": product_id,
        "user_id": user["_id"],
        "user_name": user["name"],
        "rating": req.rating,
        "title": req.title,
        "body": req.body,
        "created_at": now_utc(),
    }
    if existing:
        await db.reviews.update_one({"_id": existing["_id"]}, {"$set": doc})
        rid = existing["_id"]
    else:
        doc["_id"] = rid
        await db.reviews.insert_one(doc)

    # Recompute product aggregate
    agg = [r async for r in db.reviews.find({"product_id": product_id}, {"rating": 1})]
    avg = round(sum(r["rating"] for r in agg) / len(agg), 1) if agg else 0
    await db.products.update_one(
        {"_id": product_id},
        {"$set": {"rating": avg, "reviews_count": len(agg)}}
    )
    return {"id": rid, "rating": avg, "reviews_count": len(agg)}


# =========================
# Coupons
# =========================
class CouponReq(BaseModel):
    code: str
    discount_type: str  # "flat" | "percent"
    value: float
    min_order: float = 0
    max_discount: Optional[float] = None
    active: bool = True
    expires_at: Optional[str] = None


class CouponValidateReq(BaseModel):
    code: str
    subtotal: float


@app.post("/api/coupons/validate")
async def validate_coupon(req: CouponValidateReq):
    c = await db.coupons.find_one({"code": req.code.upper().strip()})
    if not c or not c.get("active", True):
        raise HTTPException(status_code=404, detail="Invalid or expired coupon")
    if req.subtotal < c.get("min_order", 0):
        raise HTTPException(status_code=400, detail=f"Minimum order ₹{c['min_order']} required")
    if c.get("discount_type") == "percent":
        discount = req.subtotal * (c["value"] / 100)
        if c.get("max_discount"):
            discount = min(discount, c["max_discount"])
    else:
        discount = c["value"]
    discount = round(min(discount, req.subtotal), 2)
    return {
        "code": c["code"], "discount": discount,
        "discount_type": c["discount_type"], "value": c["value"],
        "message": f"Coupon applied! You save ₹{discount}.",
    }


@app.get("/api/admin/coupons")
async def admin_list_coupons(admin=Depends(require_admin)):
    return [serialize(c) async for c in db.coupons.find().sort("created_at", -1)]


@app.post("/api/admin/coupons")
async def admin_create_coupon(req: CouponReq, admin=Depends(require_admin)):
    cid = str(uuid.uuid4())
    doc = req.model_dump()
    doc["code"] = doc["code"].upper().strip()
    doc["_id"] = cid
    doc["created_at"] = now_utc()
    try:
        await db.coupons.insert_one(doc)
    except Exception:
        raise HTTPException(status_code=400, detail="Coupon code already exists")
    return serialize(doc)


@app.delete("/api/admin/coupons/{cid}")
async def admin_delete_coupon(cid: str, admin=Depends(require_admin)):
    await db.coupons.delete_one({"_id": cid})
    return {"deleted": True}


# =========================
# Blog
# =========================
class BlogPostReq(BaseModel):
    title: str
    slug: str
    excerpt: str
    body: str  # markdown / html
    cover_image: str
    tags: List[str] = []
    published: bool = True


@app.get("/api/blog/posts")
async def list_blog_posts(limit: int = 50):
    cursor = db.blog_posts.find({"published": True}).sort("created_at", -1).limit(limit)
    return [serialize(p) async for p in cursor]


@app.get("/api/blog/posts/{slug}")
async def get_blog_post(slug: str):
    p = await db.blog_posts.find_one({"slug": slug, "published": True})
    if not p:
        raise HTTPException(status_code=404, detail="Post not found")
    return serialize(p)


@app.get("/api/admin/blog")
async def admin_list_blog(admin=Depends(require_admin)):
    return [serialize(p) async for p in db.blog_posts.find().sort("created_at", -1)]


@app.post("/api/admin/blog")
async def admin_create_blog(req: BlogPostReq, admin=Depends(require_admin)):
    doc = req.model_dump()
    doc["_id"] = str(uuid.uuid4())
    doc["created_at"] = now_utc()
    await db.blog_posts.insert_one(doc)
    return serialize(doc)


@app.put("/api/admin/blog/{pid}")
async def admin_update_blog(pid: str, req: BlogPostReq, admin=Depends(require_admin)):
    await db.blog_posts.update_one({"_id": pid}, {"$set": req.model_dump()})
    return {"updated": True}


@app.delete("/api/admin/blog/{pid}")
async def admin_delete_blog(pid: str, admin=Depends(require_admin)):
    await db.blog_posts.delete_one({"_id": pid})
    return {"deleted": True}


# =========================
# Notifications (MOCKED — Email + WhatsApp logger)
# Real send is wired but no-op until SENDGRID_API_KEY / TWILIO creds are set.
# =========================
async def _log_notification(channel: str, to: str, subject: str, body: str, order_id: Optional[str] = None):
    """Persist a notification record. Mock until real keys provided."""
    SEND_KEY_PRESENT = bool(os.environ.get("SENDGRID_API_KEY") or os.environ.get("RESEND_API_KEY"))
    TWILIO_PRESENT = bool(os.environ.get("TWILIO_ACCOUNT_SID") and os.environ.get("TWILIO_AUTH_TOKEN"))
    sent = False
    err = None
    # Place real send here in future iterations — currently mocked
    if channel == "email" and SEND_KEY_PRESENT:
        sent = False  # real-send wiring TBD
    if channel == "whatsapp" and TWILIO_PRESENT:
        sent = False  # real-send wiring TBD
    await db.notifications.insert_one({
        "_id": str(uuid.uuid4()),
        "channel": channel,
        "to": to,
        "subject": subject,
        "body": body,
        "order_id": order_id,
        "status": "sent" if sent else "mocked",
        "error": err,
        "created_at": now_utc(),
    })


@app.get("/api/admin/notifications")
async def admin_notifications(admin=Depends(require_admin)):
    cursor = db.notifications.find().sort("created_at", -1).limit(100)
    return [serialize(n) async for n in cursor]


# --- Seeders ---
async def seed_admin():
    existing = await db.users.find_one({"email": "admin@ayurvriksh.com"})
    if existing:
        return
    await db.users.insert_one({
        "_id": str(uuid.uuid4()),
        "name": "Admin",
        "email": "admin@ayurvriksh.com",
        "password_hash": hash_password("Admin@123"),
        "role": "admin",
        "created_at": now_utc(),
    })


async def seed_products():
    if await db.products.count_documents({}) > 0:
        return

    products = [
        {
            "name": "Ashwagandha Root Powder",
            "slug": "ashwagandha-root-powder",
            "description": "Pure organic Ashwagandha powder to relieve stress, boost energy and improve sleep. Sourced from Rajasthan farms.",
            "price": 449, "mrp": 599,
            "image": "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["stress", "immunity"],
            "doshas": ["vata", "kapha"],
            "ingredients": [
                {"name": "Ashwagandha (Withania somnifera)", "benefit": "Adaptogen, reduces cortisol & stress"},
                {"name": "Organic Rajasthan Sourced", "benefit": "Pure, no fillers"},
            ],
            "benefits": ["Reduces stress & anxiety", "Improves sleep quality", "Boosts stamina", "Supports immunity"],
            "dosage": "1 tsp (3g) with warm milk twice daily after meals.",
            "stock": 80, "rating": 4.7, "reviews_count": 312,
            "badges": ["100% Natural", "Ayush Certified", "No Side Effects"],
            "featured": True,
            "keywords": "ashwagandha stress anxiety neend ki dawa tension",
        },
        {
            "name": "Triphala Churna",
            "slug": "triphala-churna",
            "description": "Classical Triphala blend of Amalaki, Bibhitaki & Haritaki. Supports digestion, detox, and gut health.",
            "price": 249, "mrp": 349,
            "image": "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["digestion", "immunity"],
            "doshas": ["vata", "pitta", "kapha"],
            "ingredients": [
                {"name": "Amalaki (Amla)", "benefit": "Vitamin C, cooling"},
                {"name": "Bibhitaki", "benefit": "Cleanses respiratory tract"},
                {"name": "Haritaki", "benefit": "Mild laxative, gut cleanser"},
            ],
            "benefits": ["Improves digestion", "Detoxifies the body", "Promotes healthy bowel", "Rich in antioxidants"],
            "dosage": "1 tsp with warm water at bedtime.",
            "stock": 150, "rating": 4.6, "reviews_count": 521,
            "badges": ["100% Natural", "Ayush Certified", "Cruelty-Free"],
            "featured": True,
            "keywords": "triphala digestion kabz ki dawa pet saaf detox",
        },
        {
            "name": "Brahmi Hair Oil",
            "slug": "brahmi-hair-oil",
            "description": "Cold-pressed Brahmi & Bhringraj infused hair oil for hair fall control & scalp nourishment.",
            "price": 379, "mrp": 499,
            "image": "https://images.pexels.com/photos/6978215/pexels-photo-6978215.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/6978215/pexels-photo-6978215.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["hair_fall"],
            "doshas": ["pitta", "vata"],
            "ingredients": [
                {"name": "Brahmi", "benefit": "Strengthens hair roots"},
                {"name": "Bhringraj", "benefit": "Prevents premature greying"},
                {"name": "Coconut Oil", "benefit": "Deep nourishment"},
            ],
            "benefits": ["Controls hair fall", "Promotes growth", "Reduces dandruff", "Cools the scalp"],
            "dosage": "Massage 1 tsp into scalp 2-3 times a week. Leave overnight.",
            "stock": 60, "rating": 4.5, "reviews_count": 198,
            "badges": ["100% Natural", "Cruelty-Free", "No Side Effects"],
            "featured": True,
            "keywords": "brahmi bhringraj hair oil baal jhadne ki dawa hair fall",
        },
        {
            "name": "Joint Care Capsules",
            "slug": "joint-care-capsules",
            "description": "Shallaki, Ashwagandha & Turmeric capsules for joint comfort and mobility.",
            "price": 549, "mrp": 749,
            "image": "https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["joint_pain"],
            "doshas": ["vata", "kapha"],
            "ingredients": [
                {"name": "Shallaki (Boswellia)", "benefit": "Anti-inflammatory"},
                {"name": "Turmeric (Curcumin)", "benefit": "Joint comfort"},
                {"name": "Ashwagandha", "benefit": "Strength"},
            ],
            "benefits": ["Eases joint stiffness", "Improves flexibility", "Supports cartilage", "Natural anti-inflammatory"],
            "dosage": "1 capsule twice daily after meals.",
            "stock": 100, "rating": 4.4, "reviews_count": 142,
            "badges": ["100% Natural", "Ayush Certified"],
            "featured": False,
            "keywords": "joint pain ghutne ka dard shallaki haldi capsules",
        },
        {
            "name": "Chyawanprash Premium",
            "slug": "chyawanprash-premium",
            "description": "Traditional Chyawanprash with 40+ herbs, pure Amla & cow ghee. Family immunity formula.",
            "price": 599, "mrp": 799,
            "image": "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["immunity"],
            "doshas": ["vata", "pitta", "kapha"],
            "ingredients": [
                {"name": "Amla", "benefit": "Vitamin C powerhouse"},
                {"name": "40+ Ayurvedic Herbs", "benefit": "Holistic wellness"},
                {"name": "Cow Ghee", "benefit": "Nourishing base"},
            ],
            "benefits": ["Boosts immunity", "Improves stamina", "Anti-aging", "Respiratory health"],
            "dosage": "1-2 tsp daily with warm milk in morning.",
            "stock": 200, "rating": 4.8, "reviews_count": 743,
            "badges": ["100% Natural", "Ayush Certified", "No Side Effects"],
            "featured": True,
            "keywords": "chyawanprash immunity badhane ki dawa amla",
        },
        {
            "name": "Kumkumadi Face Serum",
            "slug": "kumkumadi-face-serum",
            "description": "Saffron-infused Kumkumadi oil for radiant, even-toned skin. 100% pure.",
            "price": 899, "mrp": 1199,
            "image": "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["skin"],
            "doshas": ["pitta", "vata"],
            "ingredients": [
                {"name": "Saffron (Kesar)", "benefit": "Brightening"},
                {"name": "Sandalwood", "benefit": "Cooling, healing"},
                {"name": "Sesame Oil Base", "benefit": "Nourishment"},
            ],
            "benefits": ["Brightens skin", "Fades dark spots", "Anti-aging", "Even skin tone"],
            "dosage": "Apply 3-4 drops to clean face every night. Massage gently.",
            "stock": 50, "rating": 4.7, "reviews_count": 256,
            "badges": ["100% Natural", "Cruelty-Free"],
            "featured": True,
            "keywords": "kumkumadi face oil glow chehre ki chamak saffron",
        },
        {
            "name": "Shatavari Powder",
            "slug": "shatavari-powder",
            "description": "Pure Shatavari for women's hormonal balance, vitality and reproductive health.",
            "price": 379, "mrp": 499,
            "image": "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["stress", "immunity"],
            "doshas": ["pitta", "vata"],
            "ingredients": [
                {"name": "Shatavari (Asparagus racemosus)", "benefit": "Female tonic"},
            ],
            "benefits": ["Hormonal balance", "Improves vitality", "Cooling", "Lactation support"],
            "dosage": "1 tsp with warm milk twice daily.",
            "stock": 90, "rating": 4.6, "reviews_count": 178,
            "badges": ["100% Natural", "Ayush Certified"],
            "featured": False,
            "keywords": "shatavari women hormonal balance",
        },
        {
            "name": "Tulsi Drops",
            "slug": "tulsi-drops",
            "description": "Concentrated 5-Tulsi drops for cold, cough & immunity. Easy to consume.",
            "price": 199, "mrp": 299,
            "image": "https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["immunity", "stress"],
            "doshas": ["kapha", "vata"],
            "ingredients": [
                {"name": "5 Types of Tulsi", "benefit": "Holistic immunity"},
            ],
            "benefits": ["Fights cold & cough", "Boosts immunity", "Respiratory health", "Stress relief"],
            "dosage": "2-3 drops in warm water or tea, twice daily.",
            "stock": 250, "rating": 4.5, "reviews_count": 432,
            "badges": ["100% Natural", "Ayush Certified", "Cruelty-Free"],
            "featured": False,
            "keywords": "tulsi drops khasi cold cough immunity",
        },
        {
            "name": "Manjishtha Tablets",
            "slug": "manjishtha-tablets",
            "description": "Blood purifier Manjishtha tablets for clear skin and detoxification.",
            "price": 329, "mrp": 449,
            "image": "https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/14463591/pexels-photo-14463591.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["skin", "digestion"],
            "doshas": ["pitta", "kapha"],
            "ingredients": [
                {"name": "Manjishtha (Rubia cordifolia)", "benefit": "Blood purifier"},
            ],
            "benefits": ["Clears skin", "Detoxifies blood", "Reduces acne", "Improves complexion"],
            "dosage": "1 tablet twice daily after meals.",
            "stock": 110, "rating": 4.3, "reviews_count": 89,
            "badges": ["100% Natural", "Ayush Certified"],
            "featured": False,
            "keywords": "manjishtha skin pimples acne blood purifier",
        },
        {
            "name": "Brahmi Memory Capsules",
            "slug": "brahmi-memory-capsules",
            "description": "Brahmi & Mandukaparni capsules to enhance memory, focus and mental clarity.",
            "price": 469, "mrp": 599,
            "image": "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "images": ["https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"],
            "health_concerns": ["stress"],
            "doshas": ["vata", "pitta"],
            "ingredients": [
                {"name": "Brahmi", "benefit": "Memory enhancer"},
                {"name": "Mandukaparni (Gotu Kola)", "benefit": "Brain tonic"},
            ],
            "benefits": ["Improves memory", "Boosts focus", "Reduces anxiety", "Better sleep"],
            "dosage": "1 capsule twice daily.",
            "stock": 70, "rating": 4.5, "reviews_count": 167,
            "badges": ["100% Natural", "Ayush Certified", "No Side Effects"],
            "featured": False,
            "keywords": "brahmi memory yaadasht focus mental clarity",
        },
    ]

    for p in products:
        p["_id"] = str(uuid.uuid4())
        # Multi-image gallery: derive 3 variants from existing image set
        if not p.get("images"):
            p["images"] = [p["image"]]
        # Add 2 more themed images for gallery zoom
        gallery_pool = [
            "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
            "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
            "https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
            "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
        ]
        p["images"] = list(dict.fromkeys([p["image"]] + gallery_pool[:3]))
        await db.products.insert_one(p)


async def seed_coupons():
    if await db.coupons.count_documents({}) > 0:
        return
    coupons = [
        {"code": "WELCOME10", "discount_type": "percent", "value": 10, "min_order": 299, "max_discount": 200, "active": True},
        {"code": "AYUSH50", "discount_type": "flat", "value": 50, "min_order": 499, "active": True},
        {"code": "WELLNESS20", "discount_type": "percent", "value": 20, "min_order": 999, "max_discount": 500, "active": True},
    ]
    for c in coupons:
        c["_id"] = str(uuid.uuid4())
        c["created_at"] = now_utc()
        await db.coupons.insert_one(c)


async def seed_blog():
    # Force reseed: blog body markdown needs proper blank-line formatting
    sample = await db.blog_posts.find_one({"slug": "ashwagandha-stress-anxiety-guide"})
    if sample and "## Why It Works\n\nModern" in sample.get("body", ""):
        return  # already in good format
    if sample:
        await db.blog_posts.delete_many({})
    posts = [
        {
            "slug": "ashwagandha-stress-anxiety-guide",
            "title": "Ashwagandha: The Ancient Herb for Modern Stress",
            "excerpt": "Discover how 3000-year-old Ashwagandha can lower cortisol, improve sleep, and restore calm in your daily life.",
            "cover_image": "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "tags": ["stress", "adaptogen", "ashwagandha"],
            "body": "Ashwagandha (Withania somnifera) is one of the most revered herbs in Ayurveda. Known as the 'King of Adaptogens', it has been used for over 3000 years to reduce stress and anxiety, increase energy, and improve concentration.\n\n## Why It Works\n\nModern research shows Ashwagandha can reduce cortisol (the stress hormone) by up to 30%. It works by regulating the HPA axis — your body's primary stress-response system.\n\n## How To Use\n\n- **Powder**: 1 tsp with warm milk before bed\n- **Capsules**: 1-2 daily after meals\n- Best taken consistently for 8-12 weeks for full benefit\n\n## Who Should Avoid\n\n- Pregnant or breastfeeding women\n- People on thyroid medication (consult doctor first)\n\nAyurveda is a journey, not a quick fix. Combine Ashwagandha with adequate sleep, meditation, and mindful eating for lasting calm.",
            "published": True,
        },
        {
            "slug": "triphala-daily-detox-benefits",
            "title": "Triphala: Why This Trio Belongs in Your Morning Routine",
            "excerpt": "Three sacred fruits — Amalaki, Bibhitaki, Haritaki — combine to gently cleanse, balance, and rejuvenate.",
            "cover_image": "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "tags": ["digestion", "detox", "triphala"],
            "body": "Triphala is a classical Ayurvedic formula combining three powerhouse fruits: **Amalaki** (Amla), **Bibhitaki**, and **Haritaki**. Each pacifies a different dosha — making Triphala the rare formula safe for everyone.\n\n## Benefits\n\n- Gentle daily detoxification\n- Supports regular bowel movement without dependency\n- Rich in Vitamin C and antioxidants\n- Promotes healthy gut microbiome\n\n## How to Take\n\nMix 1 tsp Triphala churna in warm water at bedtime. Consistency matters — give it 4-6 weeks for noticeable results.\n\n## Pro Tip\n\nAvoid taking with hot tea/coffee within 1 hour, as caffeine interferes with absorption.",
            "published": True,
        },
        {
            "slug": "know-your-dosha-vata-pitta-kapha",
            "title": "Vata, Pitta, Kapha: Understanding Your Body Type",
            "excerpt": "Your dosha is your unique constitution. Discover yours to unlock personalized wellness.",
            "cover_image": "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "tags": ["dosha", "ayurveda-basics"],
            "body": "Ayurveda recognizes three fundamental energies — **Vata** (air + space), **Pitta** (fire + water), and **Kapha** (earth + water). Everyone has all three, but in unique proportions.\n\n## Vata\n\nLight, dry, mobile. Thin build, creative mind, quick to act but quick to tire. When imbalanced: anxiety, insomnia, constipation. Balance with: warm, oily, grounding foods + Ashwagandha.\n\n## Pitta\n\nSharp, hot, focused. Medium build, strong digestion, leadership traits. When imbalanced: anger, acidity, skin rashes. Balance with: cooling foods + Shatavari, Manjishtha.\n\n## Kapha\n\nHeavy, cool, steady. Solid build, calm temperament, slow metabolism. When imbalanced: weight gain, lethargy, congestion. Balance with: spicy/warm foods + Trikatu, Tulsi.\n\n## Take The Quiz\n\nUnsure? Our free Doctor Consultation includes a quick dosha analysis. Book now!",
            "published": True,
        },
        {
            "slug": "hair-fall-ayurvedic-solutions",
            "title": "Stop Hair Fall the Ayurvedic Way",
            "excerpt": "Forget harsh chemicals. These time-tested herbs nourish your scalp and bring back strength.",
            "cover_image": "https://images.pexels.com/photos/6978215/pexels-photo-6978215.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940",
            "tags": ["hair-fall", "brahmi", "bhringraj"],
            "body": "Ayurveda views hair fall not as a localized problem, but as a sign of internal imbalance — usually Pitta excess or Vata aggravation.\n\n## Top Herbs for Hair Health\n\n- **Bhringraj** — 'King of Hair'. Prevents premature greying, promotes growth.\n- **Brahmi** — Strengthens follicles, reduces stress-induced fall.\n- **Amla** — Vitamin C rich; thickens hair.\n- **Methi (Fenugreek)** — Anti-dandruff, nourishing.\n\n## Daily Routine\n\n1. Massage scalp with warm Brahmi/Bhringraj oil 2-3x/week\n2. Drink Amla juice on empty stomach\n3. Avoid shampoos with sulfates\n4. Sleep 7-8 hours — hair regenerates during sleep\n\n## Diet\n\nReduce spicy/oily food. Add sesame seeds, almonds, coconut water, ghee.",
            "published": True,
        },
    ]
    for p in posts:
        p["_id"] = str(uuid.uuid4())
        p["created_at"] = now_utc()
        await db.blog_posts.insert_one(p)


async def backfill_product_galleries():
    """Add multi-image gallery to existing products that only have 1 image."""
    gallery_pool = [
        "https://images.pexels.com/photos/7795850/pexels-photo-7795850.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
        "https://images.pexels.com/photos/11485121/pexels-photo-11485121.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
        "https://images.pexels.com/photos/34698421/pexels-photo-34698421.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
        "https://images.pexels.com/photos/37415986/pexels-photo-37415986.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=900&w=900",
    ]
    async for p in db.products.find({}):
        if len(p.get("images") or []) < 2:
            imgs = list(dict.fromkeys([p["image"]] + gallery_pool[:3]))
            await db.products.update_one({"_id": p["_id"]}, {"$set": {"images": imgs}})
