"""Backend API tests for Ayur Vriksh e-commerce."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://node-react-lab.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@ayurvriksh.com"
ADMIN_PASSWORD = "Admin@123"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


@pytest.fixture(scope="session")
def admin_token(s):
    r = s.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASSWORD})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["user"]["role"] == "admin"
    return data["token"]


@pytest.fixture(scope="session")
def user_credentials():
    uid = uuid.uuid4().hex[:8]
    return {"name": "TEST User", "email": f"TEST_user_{uid}@example.com", "password": "TestPass@123", "phone": "9999999999"}


@pytest.fixture(scope="session")
def user_token(s, user_credentials):
    r = s.post(f"{API}/auth/signup", json=user_credentials)
    assert r.status_code == 200, f"Signup failed: {r.status_code} {r.text}"
    data = r.json()
    assert data["user"]["email"] == user_credentials["email"].lower()
    assert data["user"]["role"] == "user"
    return data["token"]


# --- Root / Health ---
def test_root(s):
    r = s.get(f"{API}/")
    assert r.status_code == 200
    assert r.json()["status"] == "ok"


# --- Products ---
class TestProducts:
    def test_list_products(self, s):
        r = s.get(f"{API}/products")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 10, f"Expected >=10 seeded products, got {len(data)}"
        assert "id" in data[0] and "slug" in data[0] and "_id" not in data[0]

    def test_filter_concern(self, s):
        r = s.get(f"{API}/products", params={"concern": "stress"})
        assert r.status_code == 200
        data = r.json()
        assert len(data) > 0
        for p in data:
            assert "stress" in p["health_concerns"]

    def test_filter_dosha(self, s):
        r = s.get(f"{API}/products", params={"dosha": "vata"})
        assert r.status_code == 200
        for p in r.json():
            assert "vata" in p["doshas"]

    def test_search_query(self, s):
        r = s.get(f"{API}/products", params={"q": "ashwagandha"})
        assert r.status_code == 200
        data = r.json()
        assert len(data) >= 1
        assert any("ashwagandha" in p["name"].lower() for p in data)

    def test_get_by_slug(self, s):
        r = s.get(f"{API}/products/ashwagandha-root-powder")
        assert r.status_code == 200
        p = r.json()
        assert p["slug"] == "ashwagandha-root-powder"
        assert p["price"] == 449

    def test_get_by_slug_404(self, s):
        r = s.get(f"{API}/products/non-existent-slug-xyz")
        assert r.status_code == 404


def test_categories(s):
    r = s.get(f"{API}/categories")
    assert r.status_code == 200
    data = r.json()
    assert len(data["health_concerns"]) == 6
    assert len(data["doshas"]) == 3
    assert {d["key"] for d in data["doshas"]} == {"vata", "pitta", "kapha"}


# --- Auth ---
class TestAuth:
    def test_signup_creates_user(self, s, user_token, user_credentials):
        assert user_token  # session fixture exercises signup
        # duplicate signup
        r = s.post(f"{API}/auth/signup", json=user_credentials)
        assert r.status_code == 400

    def test_login_user(self, s, user_credentials):
        r = s.post(f"{API}/auth/login", json={"email": user_credentials["email"], "password": user_credentials["password"]})
        assert r.status_code == 200
        assert r.json()["user"]["role"] == "user"

    def test_login_invalid(self, s):
        r = s.post(f"{API}/auth/login", json={"email": "nobody@nowhere.com", "password": "x"})
        assert r.status_code == 401

    def test_me_with_token(self, s, user_token):
        r = s.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {user_token}"})
        assert r.status_code == 200
        assert r.json()["role"] == "user"

    def test_me_no_token(self, s):
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_admin_login(self, s, admin_token):
        assert admin_token
        r = s.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        assert r.json()["role"] == "admin"
        assert r.json()["email"] == ADMIN_EMAIL


# --- Checkout / Orders ---
class TestCheckout:
    def _items(self, s):
        prods = s.get(f"{API}/products").json()
        p = prods[0]
        return [{"product_id": p["id"], "qty": 2}], p

    def test_checkout_cod_guest(self, s):
        items, _ = self._items(s)
        payload = {
            "items": items,
            "address": {"name": "Guest", "phone": "9999", "line1": "1 Test St", "city": "X", "state": "Y", "pincode": "110001"},
            "payment_method": "cod",
            "guest_email": "guest@test.com",
            "guest_name": "Guest",
        }
        r = s.post(f"{API}/checkout", json=payload)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["order"]["status"] == "confirmed"
        assert data["order"]["payment_method"] == "cod"
        assert data["razorpay"] is None
        assert data["order"]["id"].startswith("AYR")
        # Verify persistence
        oid = data["order"]["id"]
        g = s.get(f"{API}/orders/{oid}")
        assert g.status_code == 200
        assert g.json()["id"] == oid

    def test_checkout_cod_authenticated(self, s, user_token):
        items, _ = self._items(s)
        payload = {
            "items": items,
            "address": {"name": "AuthUser", "phone": "8888", "line1": "L1", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "cod",
        }
        r = s.post(f"{API}/checkout", json=payload, headers={"Authorization": f"Bearer {user_token}"})
        assert r.status_code == 200
        order = r.json()["order"]
        assert order["user_id"] is not None
        # my orders
        m = s.get(f"{API}/my/orders", headers={"Authorization": f"Bearer {user_token}"})
        assert m.status_code == 200
        assert any(o["id"] == order["id"] for o in m.json())

    def test_checkout_razorpay_mock(self, s):
        items, _ = self._items(s)
        payload = {
            "items": items,
            "address": {"name": "G", "phone": "1", "line1": "L", "city": "C", "state": "S", "pincode": "110001"},
            "payment_method": "razorpay",
            "guest_email": "g@t.com",
        }
        r = s.post(f"{API}/checkout", json=payload)
        assert r.status_code == 200
        data = r.json()
        assert data["razorpay"] is not None
        assert data["razorpay"]["razorpay_order_id"].startswith("order_mock_")
        assert data["order"]["status"] == "pending_payment"
        oid = data["order"]["id"]
        # mock pay
        pay = s.post(f"{API}/orders/{oid}/mock-pay")
        assert pay.status_code == 200
        assert pay.json()["status"] == "paid"
        # verify persistence
        g = s.get(f"{API}/orders/{oid}")
        assert g.json()["status"] == "paid"

    def test_checkout_invalid_product(self, s):
        payload = {
            "items": [{"product_id": "does-not-exist", "qty": 1}],
            "address": {"name": "g"},
            "payment_method": "cod",
        }
        r = s.post(f"{API}/checkout", json=payload)
        assert r.status_code == 404


# --- Consultations ---
def test_book_consultation(s):
    payload = {"name": "TEST Patient", "phone": "9876543210", "email": "TEST_p@e.com",
               "concern": "Stress", "preferred_time": "Morning", "notes": "n/a"}
    r = s.post(f"{API}/consultations", json=payload)
    assert r.status_code == 200
    data = r.json()
    assert "id" in data
    assert "message" in data


# --- Admin endpoints ---
class TestAdmin:
    def test_admin_stats(self, s, admin_token):
        r = s.get(f"{API}/admin/stats", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        d = r.json()
        assert d["products"] >= 10
        assert d["users"] >= 1

    def test_admin_products_list(self, s, admin_token):
        r = s.get(f"{API}/admin/products", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        assert len(r.json()) >= 10

    def test_admin_product_crud(self, s, admin_token):
        h = {"Authorization": f"Bearer {admin_token}"}
        slug = f"test-prod-{uuid.uuid4().hex[:6]}"
        payload = {
            "name": "TEST Product", "slug": slug, "description": "desc",
            "price": 100, "mrp": 150, "image": "https://example.com/x.jpg",
            "health_concerns": ["digestion"], "doshas": ["vata"],
        }
        c = s.post(f"{API}/admin/products", json=payload, headers=h)
        assert c.status_code == 200, c.text
        pid = c.json()["id"]

        # verify via GET
        g = s.get(f"{API}/products/{slug}")
        assert g.status_code == 200
        assert g.json()["price"] == 100

        # update
        payload["price"] = 199
        u = s.put(f"{API}/admin/products/{pid}", json=payload, headers=h)
        assert u.status_code == 200
        assert u.json()["price"] == 199

        # verify persisted
        g2 = s.get(f"{API}/products/{slug}")
        assert g2.json()["price"] == 199

        # delete
        d = s.delete(f"{API}/admin/products/{pid}", headers=h)
        assert d.status_code == 200
        assert d.json()["deleted"] == 1

        # confirm 404
        g3 = s.get(f"{API}/products/{slug}")
        assert g3.status_code == 404

    def test_admin_orders_list(self, s, admin_token):
        r = s.get(f"{API}/admin/orders", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_consultations_list(self, s, admin_token):
        r = s.get(f"{API}/admin/consultations", headers={"Authorization": f"Bearer {admin_token}"})
        assert r.status_code == 200
        assert isinstance(r.json(), list)

    def test_admin_forbidden_for_user(self, s, user_token):
        h = {"Authorization": f"Bearer {user_token}"}
        for path in ["/admin/stats", "/admin/products", "/admin/orders", "/admin/consultations"]:
            r = s.get(f"{API}{path}", headers=h)
            assert r.status_code == 403, f"{path} expected 403 got {r.status_code}"

    def test_admin_no_auth(self, s):
        r = s.get(f"{API}/admin/stats")
        assert r.status_code == 401
