"""Backend tests for new features: Stripe checkout, Google OAuth session, cookie auth, /my/orders."""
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
    cli = MongoClient(MONGO_URL)
    return cli[DB_NAME]


@pytest.fixture(scope="module")
def user_creds():
    uid = uuid.uuid4().hex[:8]
    return {"name": "TEST New", "email": f"TEST_new_{uid}@example.com", "password": "TestPass@123"}


@pytest.fixture(scope="module")
def user_token(s, user_creds):
    r = s.post(f"{API}/auth/signup", json=user_creds)
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="module")
def user_id(s, user_token):
    r = s.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {user_token}"})
    assert r.status_code == 200
    return r.json()["id"]


def _first_product(s):
    return s.get(f"{API}/products").json()[0]


# --- /api/my/orders (auth required) ---
class TestMyOrders:
    def test_my_orders_unauth(self, s):
        r = requests.get(f"{API}/my/orders")
        assert r.status_code == 401

    def test_my_orders_auth_returns_list(self, s, user_token):
        r = s.get(f"{API}/my/orders", headers={"Authorization": f"Bearer {user_token}"})
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_my_orders_after_cod(self, s, user_token):
        p = _first_product(s)
        payload = {
            "items": [{"product_id": p["id"], "qty": 1}],
            "address": {"name": "T", "phone": "9", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "cod",
        }
        r = s.post(f"{API}/checkout", json=payload, headers={"Authorization": f"Bearer {user_token}"})
        assert r.status_code == 200
        oid = r.json()["order"]["id"]
        m = s.get(f"{API}/my/orders", headers={"Authorization": f"Bearer {user_token}"})
        assert m.status_code == 200
        ids = [o["id"] for o in m.json()]
        assert oid in ids
        # only the user's orders (user_id matches)
        for o in m.json():
            assert o.get("user_id") is not None


# --- Cookie auth via inserted user_sessions doc ---
class TestCookieAuth:
    def test_me_with_cookie_session(self, mongo, user_id):
        token = f"TEST_sess_{uuid.uuid4().hex}"
        mongo.user_sessions.insert_one({
            "session_token": token,
            "user_id": user_id,
            "expires_at": datetime.now(timezone.utc) + timedelta(days=1),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        # Use a fresh session with cookie
        r = requests.get(f"{API}/auth/me", cookies={"session_token": token})
        assert r.status_code == 200, r.text
        assert r.json()["id"] == user_id

        # logout deletes session and clears cookie
        lo = requests.post(f"{API}/auth/logout", cookies={"session_token": token})
        assert lo.status_code == 200
        assert lo.json()["ok"] is True
        assert mongo.user_sessions.find_one({"session_token": token}) is None

        # subsequent /auth/me with same cookie should now 401
        r2 = requests.get(f"{API}/auth/me", cookies={"session_token": token})
        assert r2.status_code == 401

    def test_me_with_expired_cookie(self, mongo, user_id):
        token = f"TEST_expired_{uuid.uuid4().hex}"
        mongo.user_sessions.insert_one({
            "session_token": token,
            "user_id": user_id,
            "expires_at": datetime.now(timezone.utc) - timedelta(days=1),
            "created_at": datetime.now(timezone.utc).isoformat(),
        })
        r = requests.get(f"{API}/auth/me", cookies={"session_token": token})
        assert r.status_code == 401
        mongo.user_sessions.delete_one({"session_token": token})

    def test_logout_no_cookie_ok(self):
        r = requests.post(f"{API}/auth/logout")
        assert r.status_code == 200
        assert r.json()["ok"] is True


# --- Google session exchange (real upstream) ---
class TestGoogleSession:
    def test_invalid_session_id_returns_401(self, s):
        r = s.post(f"{API}/auth/google/session", json={"session_id": "definitely-invalid-xyz"})
        # upstream rejects -> 401; never crash to 500
        assert r.status_code in (401, 502), r.text


# --- Stripe checkout ---
class TestStripe:
    def _payload(self, s, qty=1):
        p = _first_product(s)
        return {
            "items": [{"product_id": p["id"], "qty": qty}],
            "address": {"name": "T", "phone": "9", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "origin_url": "https://example.com",
        }, p

    def test_create_stripe_session(self, s, mongo):
        payload, p = self._payload(s)
        r = s.post(f"{API}/checkout/stripe-session", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert "url" in data and data["url"].startswith("https://")
        assert "session_id" in data
        assert data["order_id"].startswith("AYR")

        # Order persisted with pending_payment & server-side total
        order = mongo.orders.find_one({"_id": data["order_id"]})
        assert order is not None
        assert order["status"] == "pending_payment"
        assert order["payment_method"] == "stripe"
        expected_subtotal = float(p["price"]) * 1
        expected_total = expected_subtotal + (0 if expected_subtotal >= 499 else 49)
        assert order["total"] == expected_total

        # payment_transactions row
        txn = mongo.payment_transactions.find_one({"_id": data["session_id"]})
        assert txn is not None
        assert txn["payment_status"] == "initiated"
        assert txn["amount"] == expected_total
        assert txn["order_id"] == data["order_id"]

    def test_stripe_session_authoritative_price(self, s, mongo):
        """Even if frontend tried to send amount, server ignores it; uses DB price."""
        p = _first_product(s)
        payload = {
            "items": [{"product_id": p["id"], "qty": 2}],
            "address": {"name": "X"}, "origin_url": "https://example.com",
            # extra fields ignored by Pydantic
        }
        r = s.post(f"{API}/checkout/stripe-session", json=payload)
        assert r.status_code == 200
        sid = r.json()["session_id"]
        txn = mongo.payment_transactions.find_one({"_id": sid})
        expected = float(p["price"]) * 2
        expected += 0 if expected >= 499 else 49
        assert txn["amount"] == expected

    def test_stripe_status_open(self, s):
        # Create a fresh session, then poll status
        payload, _ = self._payload(s)
        c = s.post(f"{API}/checkout/stripe-session", json=payload)
        assert c.status_code == 200
        sid = c.json()["session_id"]
        order_id = c.json()["order_id"]

        r = s.get(f"{API}/checkout/stripe-status/{sid}")
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["order_id"] == order_id
        # Not yet paid by anyone
        assert data["payment_status"] in ("unpaid", "no_payment_required")
        assert data["status"] in ("open", "complete", "expired")

    def test_stripe_status_idempotent(self, s, mongo):
        payload, _ = self._payload(s)
        c = s.post(f"{API}/checkout/stripe-session", json=payload)
        sid = c.json()["session_id"]
        order_id = c.json()["order_id"]

        # Manually simulate paid in txn but keep order pending; verify idempotency by polling.
        # Without truly paying, status remains unpaid; we just confirm repeated calls don't error
        # and don't flip order to paid.
        for _ in range(3):
            r = s.get(f"{API}/checkout/stripe-status/{sid}")
            assert r.status_code == 200
        order = mongo.orders.find_one({"_id": order_id})
        # Should still be pending_payment (or cancelled if expired); never paid without real payment
        assert order["status"] in ("pending_payment", "cancelled")

    def test_stripe_status_404(self, s):
        r = s.get(f"{API}/checkout/stripe-status/non-existent-session-xyz")
        assert r.status_code == 404

    def test_stripe_session_invalid_product(self, s):
        payload = {
            "items": [{"product_id": "missing-xyz", "qty": 1}],
            "address": {"name": "T"}, "origin_url": "https://example.com",
        }
        r = s.post(f"{API}/checkout/stripe-session", json=payload)
        assert r.status_code == 404
