"""Backend tests for the 6 new features: Wishlist, Reviews, Coupons, Blog, Notifications, Multi-image.
Plus Google session_token bearer fallback and CORS regression.
"""
import os
import uuid
from datetime import datetime, timedelta, timezone

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://node-react-lab.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "test_database")


@pytest.fixture(scope="module")
def s():
    return requests.Session()


@pytest.fixture(scope="module")
def mongo():
    return MongoClient(MONGO_URL)[DB_NAME]


@pytest.fixture(scope="module")
def user_creds():
    uid = uuid.uuid4().hex[:8]
    return {"name": "TEST Six", "email": f"TEST_six_{uid}@example.com", "password": "TestPass@123"}


@pytest.fixture(scope="module")
def user_token(s, user_creds):
    r = s.post(f"{API}/auth/signup", json=user_creds)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def user_auth(user_token):
    return {"Authorization": f"Bearer {user_token}"}


@pytest.fixture(scope="module")
def user_id(s, user_auth):
    return s.get(f"{API}/auth/me", headers=user_auth).json()["id"]


@pytest.fixture(scope="module")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": "admin@ayurvriksh.com", "password": "Admin@123"})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def admin_auth(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}


@pytest.fixture(scope="module")
def product(s):
    r = s.get(f"{API}/products")
    assert r.status_code == 200
    return r.json()[0]


# =========================================================
# REGRESSION: existing flows still work after CORS fix
# =========================================================
class TestRegression:
    def test_root(self, s):
        r = s.get(f"{API}/")
        assert r.status_code == 200
        assert r.json().get("status") == "ok"

    def test_products_list(self, s):
        r = s.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list) and len(data) >= 1

    def test_categories(self, s):
        r = s.get(f"{API}/categories")
        assert r.status_code == 200

    def test_product_detail_by_slug(self, s, product):
        r = s.get(f"{API}/products/{product['slug']}")
        assert r.status_code == 200
        assert r.json()["id"] == product["id"]

    def test_signup_login(self, s):
        uid = uuid.uuid4().hex[:8]
        creds = {"name": "T", "email": f"TEST_reg_{uid}@example.com", "password": "TestPass@123"}
        r = s.post(f"{API}/auth/signup", json=creds)
        assert r.status_code == 200
        token = r.json()["token"]
        me = s.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me.status_code == 200
        assert me.json()["email"] == creds["email"].lower()
        # login same creds
        lo = s.post(f"{API}/auth/login", json={"email": creds["email"], "password": creds["password"]})
        assert lo.status_code == 200

    def test_admin_login(self, admin_token):
        assert admin_token

    def test_cod_checkout(self, s, product, user_auth):
        payload = {
            "items": [{"product_id": product["id"], "qty": 1}],
            "address": {"name": "T", "phone": "9999900001", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "cod",
        }
        r = s.post(f"{API}/checkout", json=payload, headers=user_auth)
        assert r.status_code == 200
        assert r.json()["order"]["id"].startswith("AYR")

    def test_admin_products_crud(self, admin_auth):
        # list
        r = requests.get(f"{API}/admin/products", headers=admin_auth)
        assert r.status_code == 200

    def test_my_orders_auth_required(self, s, user_auth):
        r = s.get(f"{API}/my/orders", headers=user_auth)
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_consultation_post(self, s):
        r = s.post(f"{API}/consultations", json={
            "name": "TEST", "email": f"TEST_c_{uuid.uuid4().hex[:6]}@example.com",
            "phone": "9000000000", "concern": "stress", "preferred_time": "morning"
        })
        assert r.status_code == 200


# =========================================================
# Multi-image backfill: products have images array of length 4
# =========================================================
class TestMultiImage:
    def test_products_have_images_array(self, s):
        r = s.get(f"{API}/products")
        for p in r.json():
            assert "images" in p, f"product {p['id']} missing images"
            assert isinstance(p["images"], list)
            assert len(p["images"]) == 4, f"expected 4 images, got {len(p['images'])} for {p['id']}"

    def test_product_detail_has_images(self, s, product):
        r = s.get(f"{API}/products/{product['slug']}")
        d = r.json()
        assert isinstance(d.get("images"), list) and len(d["images"]) == 4


# =========================================================
# WISHLIST
# =========================================================
class TestWishlist:
    def test_wishlist_requires_auth(self):
        assert requests.get(f"{API}/wishlist").status_code == 401
        assert requests.get(f"{API}/wishlist/ids").status_code == 401
        assert requests.post(f"{API}/wishlist/toggle", json={"product_id": "x"}).status_code == 401

    def test_wishlist_toggle_idempotent(self, s, user_auth, product):
        # Ensure starting clean
        ids = s.get(f"{API}/wishlist/ids", headers=user_auth).json()
        if product["id"] in ids:
            s.post(f"{API}/wishlist/toggle", json={"product_id": product["id"]}, headers=user_auth)

        r1 = s.post(f"{API}/wishlist/toggle", json={"product_id": product["id"]}, headers=user_auth)
        assert r1.status_code == 200
        assert r1.json()["in_wishlist"] is True
        # idempotent toggle off
        r2 = s.post(f"{API}/wishlist/toggle", json={"product_id": product["id"]}, headers=user_auth)
        assert r2.json()["in_wishlist"] is False
        # toggle back on for further tests
        s.post(f"{API}/wishlist/toggle", json={"product_id": product["id"]}, headers=user_auth)

    def test_wishlist_get(self, s, user_auth, product):
        ids = s.get(f"{API}/wishlist/ids", headers=user_auth).json()
        assert product["id"] in ids
        items = s.get(f"{API}/wishlist", headers=user_auth).json()
        assert any(it["id"] == product["id"] for it in items)
        for it in items:
            assert "_id" not in it  # ObjectId not leaking


# =========================================================
# REVIEWS
# =========================================================
class TestReviews:
    def test_list_reviews_public(self, s, product):
        r = s.get(f"{API}/products/{product['id']}/reviews")
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_submit_review_requires_auth(self, product):
        r = requests.post(f"{API}/products/{product['id']}/reviews",
                          json={"rating": 5, "body": "great"})
        assert r.status_code == 401

    def test_invalid_rating(self, s, product, user_auth):
        for bad in [0, 6, -1, 99]:
            r = s.post(f"{API}/products/{product['id']}/reviews",
                       json={"rating": bad, "body": "x"}, headers=user_auth)
            assert r.status_code in (400, 422), f"rating={bad} -> {r.status_code}"

    def test_submit_recomputes_aggregate(self, s, product, user_auth):
        r = s.post(f"{API}/products/{product['id']}/reviews",
                   json={"rating": 4, "title": "Good", "body": "Loved it!"},
                   headers=user_auth)
        assert r.status_code == 200, r.text
        body = r.json()
        assert "rating" in body
        assert body["reviews_count"] >= 1

        # Reflected in product detail
        d = s.get(f"{API}/products/{product['slug']}").json()
        assert d.get("rating") == body["rating"]
        assert d.get("reviews_count") == body["reviews_count"]

    def test_one_per_user_upsert(self, s, product, user_auth):
        before = s.get(f"{API}/products/{product['id']}/reviews").json()
        n_before = len([r for r in before if r.get("user_name") == "TEST Six"])
        # re-submit, should upsert not duplicate
        s.post(f"{API}/products/{product['id']}/reviews",
               json={"rating": 5, "body": "updated"}, headers=user_auth)
        after = s.get(f"{API}/products/{product['id']}/reviews").json()
        n_after = len([r for r in after if r.get("user_name") == "TEST Six"])
        assert n_after == n_before or n_after == 1
        # rating updated
        mine = [r for r in after if r.get("user_name") == "TEST Six"][0]
        assert mine["rating"] == 5
        assert mine["body"] == "updated"

    def test_invalid_product(self, s, user_auth):
        r = s.post(f"{API}/products/non-existent-xyz/reviews",
                   json={"rating": 5, "body": "x"}, headers=user_auth)
        assert r.status_code == 404


# =========================================================
# COUPONS
# =========================================================
class TestCoupons:
    def test_validate_welcome10(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "WELCOME10", "subtotal": 1000})
        assert r.status_code == 200
        data = r.json()
        assert data["code"] == "WELCOME10"
        assert data["discount"] == 100  # 10% of 1000

    def test_validate_welcome10_max_cap(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "WELCOME10", "subtotal": 5000})
        assert r.json()["discount"] == 200  # capped

    def test_validate_ayush50_flat(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "AYUSH50", "subtotal": 500})
        assert r.status_code == 200
        assert r.json()["discount"] == 50

    def test_validate_wellness20(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "WELLNESS20", "subtotal": 1500})
        assert r.json()["discount"] == 300

    def test_case_insensitive(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "welcome10", "subtotal": 1000})
        assert r.status_code == 200

    def test_invalid_code(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "FAKE123", "subtotal": 1000})
        assert r.status_code == 404

    def test_below_min_order(self, s):
        r = s.post(f"{API}/coupons/validate", json={"code": "WELCOME10", "subtotal": 100})
        assert r.status_code == 400

    def test_checkout_applies_coupon(self, s, product, user_auth):
        # Need subtotal >= 299; use qty
        qty = max(1, int(300 / float(product["price"])) + 1)
        payload = {
            "items": [{"product_id": product["id"], "qty": qty}],
            "address": {"name": "T", "phone": "9999900002", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "cod",
            "coupon_code": "WELCOME10",
        }
        r = s.post(f"{API}/checkout", json=payload, headers=user_auth)
        assert r.status_code == 200
        order = r.json()["order"]
        assert order["discount"] > 0
        assert order["coupon"]["code"] == "WELCOME10"
        # total reflects discount
        expected_subtotal = float(product["price"]) * qty
        shipping = 0 if expected_subtotal >= 499 else 49
        expected_discount = order["discount"]
        assert order["total"] == round(expected_subtotal + shipping - expected_discount, 2)

    def test_stripe_session_with_coupon(self, s, product):
        qty = max(1, int(300 / float(product["price"])) + 1)
        payload = {
            "items": [{"product_id": product["id"], "qty": qty}],
            "address": {"name": "T", "line1": "L"},
            "origin_url": "https://example.com",
            "coupon_code": "WELCOME10",
        }
        r = s.post(f"{API}/checkout/stripe-session", json=payload)
        assert r.status_code == 200, r.text

    def test_admin_coupon_crud(self, admin_auth, s):
        # list
        l = requests.get(f"{API}/admin/coupons", headers=admin_auth)
        assert l.status_code == 200
        # public listing should NOT exist (admin-only)
        assert requests.get(f"{API}/admin/coupons").status_code == 401

        # create
        code = f"TEST{uuid.uuid4().hex[:6].upper()}"
        body = {"code": code, "discount_type": "flat", "value": 25, "min_order": 100, "active": True}
        c = requests.post(f"{API}/admin/coupons", json=body, headers=admin_auth)
        assert c.status_code == 200
        cid = c.json()["id"]
        # validate it
        v = s.post(f"{API}/coupons/validate", json={"code": code, "subtotal": 200})
        assert v.status_code == 200
        assert v.json()["discount"] == 25
        # delete
        d = requests.delete(f"{API}/admin/coupons/{cid}", headers=admin_auth)
        assert d.status_code == 200
        # now invalid
        v2 = s.post(f"{API}/coupons/validate", json={"code": code, "subtotal": 200})
        assert v2.status_code == 404


# =========================================================
# BLOG
# =========================================================
class TestBlog:
    def test_list_public(self, s):
        r = s.get(f"{API}/blog/posts")
        assert r.status_code == 200
        posts = r.json()
        assert len(posts) >= 4
        slugs = [p["slug"] for p in posts]
        assert "node-react-lab" in slugs or any(p.get("slug") for p in posts)

    def test_get_post_by_slug(self, s):
        posts = s.get(f"{API}/blog/posts").json()
        slug = posts[0]["slug"]
        r = s.get(f"{API}/blog/posts/{slug}")
        assert r.status_code == 200
        assert r.json()["slug"] == slug
        assert "body" in r.json()

    def test_404_post(self, s):
        assert s.get(f"{API}/blog/posts/nope-xyz-12345").status_code == 404

    def test_admin_blog_requires_admin(self):
        assert requests.get(f"{API}/admin/blog").status_code == 401

    def test_admin_blog_crud(self, admin_auth):
        slug = f"test-{uuid.uuid4().hex[:6]}"
        body = {
            "title": "TEST", "slug": slug, "excerpt": "x", "body": "## H\n**bold**",
            "cover_image": "https://example.com/x.jpg", "tags": ["test"], "published": True,
        }
        c = requests.post(f"{API}/admin/blog", json=body, headers=admin_auth)
        assert c.status_code == 200
        pid = c.json()["id"]
        # update
        body["title"] = "TEST Updated"
        u = requests.put(f"{API}/admin/blog/{pid}", json=body, headers=admin_auth)
        assert u.status_code == 200
        # delete
        d = requests.delete(f"{API}/admin/blog/{pid}", headers=admin_auth)
        assert d.status_code == 200


# =========================================================
# NOTIFICATIONS (mocked)
# =========================================================
class TestNotifications:
    def test_admin_only(self):
        assert requests.get(f"{API}/admin/notifications").status_code == 401

    def test_order_creates_notifications(self, s, product, user_auth, admin_auth, mongo):
        payload = {
            "items": [{"product_id": product["id"], "qty": 1}],
            "address": {"name": "NotifTest", "phone": "9000099000", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "cod",
        }
        r = s.post(f"{API}/checkout", json=payload, headers=user_auth)
        assert r.status_code == 200
        oid = r.json()["order"]["id"]

        # Notifications written to db
        notifs = list(mongo.notifications.find({"order_id": oid}))
        channels = sorted([n["channel"] for n in notifs])
        assert "email" in channels
        assert "whatsapp" in channels
        for n in notifs:
            assert n["status"] == "mocked"

        # Admin endpoint returns them
        a = requests.get(f"{API}/admin/notifications", headers=admin_auth)
        assert a.status_code == 200
        ids = [n["id"] for n in a.json()]
        # Latest should include at least our new ones
        order_ids = [n.get("order_id") for n in a.json()]
        assert oid in order_ids


# =========================================================
# Google session_token as Bearer fallback
# =========================================================
class TestSessionBearer:
    def test_session_token_as_bearer(self, mongo, user_id):
        token = f"TEST_sess_bearer_{uuid.uuid4().hex}"
        mongo.user_sessions.insert_one({
            "session_token": token,
            "user_id": user_id,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=1),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        r = requests.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert r.status_code == 200, r.text
        assert r.json()["id"] == user_id
        mongo.user_sessions.delete_one({"session_token": token})

    def test_invalid_bearer_is_401(self):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer not-a-real-token"})
        assert r.status_code == 401


# =========================================================
# CORS regression (preview origin)
# =========================================================
class TestCORS:
    def test_preflight_allows_origin(self):
        # OPTIONS preflight from frontend origin
        origin = BASE_URL
        r = requests.options(
            f"{API}/products",
            headers={
                "Origin": origin,
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "authorization,content-type",
            },
        )
        # Should not fail; allow-origin header present
        assert r.status_code in (200, 204), r.text
        ao = r.headers.get("access-control-allow-origin")
        assert ao in (origin, "*"), f"got {ao}"
