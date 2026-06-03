import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { CreditCard, Banknote, ShieldCheck, Globe } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, formatINR, errMsg } from "@/lib/api";
import { toast } from "sonner";

export default function Checkout() {
  const { cart, cartTotal, clearCart, user } = useApp();
  const navigate = useNavigate();
  const shipping = cartTotal >= 499 ? 0 : 49;

  const [addr, setAddr] = useState({
    name: user?.name || "", phone: user?.phone || "",
    line1: "", city: "", state: "", pincode: "",
  });
  const [guestEmail, setGuestEmail] = useState("");
  const [payment, setPayment] = useState("cod");
  const [loading, setLoading] = useState(false);
  const [couponInput, setCouponInput] = useState("");
  const [coupon, setCoupon] = useState(null); // { code, discount }
  const [applying, setApplying] = useState(false);

  const discount = coupon?.discount || 0;
  const grand = Math.max(0, cartTotal + shipping - discount);

  const applyCoupon = async () => {
    if (!couponInput.trim()) return;
    setApplying(true);
    try {
      const { data } = await api.post("/coupons/validate", {
        code: couponInput.trim(),
        subtotal: cartTotal,
      });
      setCoupon({ code: data.code, discount: data.discount });
      toast.success(data.message);
    } catch (err) {
      setCoupon(null);
      toast.error(errMsg(err, "Invalid coupon"));
    } finally {
      setApplying(false);
    }
  };

  const removeCoupon = () => { setCoupon(null); setCouponInput(""); };

  if (cart.length === 0) {
    return <div className="text-center py-20" data-testid="checkout-empty">Your cart is empty. <button onClick={() => navigate("/products")} className="text-leaf underline">Shop now</button></div>;
  }

  const placeOrder = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      // Stripe — separate flow (redirect to Stripe-hosted checkout)
      if (payment === "stripe") {
        const { data } = await api.post("/checkout/stripe-session", {
          items: cart.map((i) => ({ product_id: i.product_id, qty: i.qty })),
          address: addr,
          origin_url: window.location.origin,
          guest_email: user ? undefined : guestEmail,
          guest_name: user ? undefined : addr.name,
          coupon_code: coupon?.code || undefined,
        });
        if (data.url) {
          window.location.href = data.url;
          return;
        }
        throw new Error("No Stripe URL");
      }

      const payload = {
        items: cart.map((i) => ({ product_id: i.product_id, qty: i.qty })),
        address: addr,
        payment_method: payment,
        guest_email: user ? undefined : guestEmail,
        guest_name: user ? undefined : addr.name,
        coupon_code: coupon?.code || undefined,
      };
      const { data } = await api.post("/checkout", payload);
      const orderId = data.order.id;

      if (payment === "razorpay") {
        // Mock Razorpay - in real, you'd open Razorpay checkout. Here we mock-pay.
        toast.info("Demo Razorpay: simulating payment...");
        await new Promise((r) => setTimeout(r, 1200));
        await api.post(`/orders/${orderId}/mock-pay`);
      }

      clearCart();
      toast.success("Order placed successfully!");
      navigate(`/order/${orderId}`);
    } catch (err) {
      toast.error(errMsg(err, "Checkout failed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10" data-testid="checkout-page">
      <h1 className="font-heading text-3xl sm:text-4xl mb-8">Checkout</h1>
      <form onSubmit={placeOrder} className="grid lg:grid-cols-[1fr_360px] gap-8">
        <div className="space-y-6">
          {!user && (
            <div className="card-soft p-5">
              <h3 className="font-heading text-lg mb-3">Guest Checkout</h3>
              <input type="email" required className="input-soft" placeholder="Email (for order updates)" value={guestEmail} onChange={(e) => setGuestEmail(e.target.value)} data-testid="checkout-guest-email" />
            </div>
          )}
          <div className="card-soft p-5 space-y-3">
            <h3 className="font-heading text-lg">Shipping Address</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <input required className="input-soft" placeholder="Full Name" value={addr.name} onChange={(e) => setAddr({ ...addr, name: e.target.value })} data-testid="checkout-name" />
              <input required className="input-soft" placeholder="Phone (10 digit)" value={addr.phone} onChange={(e) => setAddr({ ...addr, phone: e.target.value })} data-testid="checkout-phone" />
            </div>
            <input required className="input-soft" placeholder="Address Line (House, Street, Area)" value={addr.line1} onChange={(e) => setAddr({ ...addr, line1: e.target.value })} data-testid="checkout-address" />
            <div className="grid sm:grid-cols-3 gap-3">
              <input required className="input-soft" placeholder="City" value={addr.city} onChange={(e) => setAddr({ ...addr, city: e.target.value })} data-testid="checkout-city" />
              <input required className="input-soft" placeholder="State" value={addr.state} onChange={(e) => setAddr({ ...addr, state: e.target.value })} data-testid="checkout-state" />
              <input required className="input-soft" placeholder="Pincode" value={addr.pincode} onChange={(e) => setAddr({ ...addr, pincode: e.target.value })} data-testid="checkout-pincode" />
            </div>
          </div>
          <div className="card-soft p-5">
            <h3 className="font-heading text-lg mb-3">Payment Method</h3>
            <div className="space-y-2">
              <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${payment === "cod" ? "border-leaf bg-cream" : "border-soft"}`}>
                <input type="radio" name="pay" value="cod" checked={payment === "cod"} onChange={(e) => setPayment(e.target.value)} data-testid="payment-cod" />
                <Banknote className="w-5 h-5 text-leaf" />
                <div><div className="font-medium">Cash on Delivery</div><div className="text-xs text-gray-500">Pay when your order arrives</div></div>
              </label>
              <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${payment === "razorpay" ? "border-leaf bg-cream" : "border-soft"}`}>
                <input type="radio" name="pay" value="razorpay" checked={payment === "razorpay"} onChange={(e) => setPayment(e.target.value)} data-testid="payment-razorpay" />
                <CreditCard className="w-5 h-5 text-leaf" />
                <div className="flex-1">
                  <div className="font-medium">Razorpay (UPI / Cards / Netbanking) <span className="text-xs text-bark ml-2">Demo</span></div>
                  <div className="text-xs text-gray-500">Mock checkout — connect real Razorpay keys later.</div>
                </div>
              </label>
              <label className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${payment === "stripe" ? "border-leaf bg-cream" : "border-soft"}`}>
                <input type="radio" name="pay" value="stripe" checked={payment === "stripe"} onChange={(e) => setPayment(e.target.value)} data-testid="payment-stripe" />
                <Globe className="w-5 h-5 text-leaf" />
                <div className="flex-1">
                  <div className="font-medium">Stripe (International Cards)</div>
                  <div className="text-xs text-gray-500">Secure card payments via Stripe checkout (test mode).</div>
                </div>
              </label>
            </div>
          </div>
        </div>

        <div className="card-soft p-6 h-fit lg:sticky lg:top-20" data-testid="checkout-summary">
          <h3 className="font-heading text-xl mb-4">Order Summary</h3>
          <div className="space-y-2 text-sm mb-4 max-h-48 overflow-y-auto">
            {cart.map((i) => (
              <div key={i.product_id} className="flex justify-between gap-2">
                <span className="truncate">{i.name} × {i.qty}</span>
                <span className="shrink-0">{formatINR(i.price * i.qty)}</span>
              </div>
            ))}
          </div>
          <div className="border-t border-soft pt-3 space-y-1 text-sm">
            <div className="flex justify-between"><span>Subtotal</span><span>{formatINR(cartTotal)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{shipping === 0 ? "FREE" : formatINR(shipping)}</span></div>
            {discount > 0 && (
              <div className="flex justify-between text-leaf" data-testid="checkout-discount-row">
                <span>Discount ({coupon.code})</span><span>− {formatINR(discount)}</span>
              </div>
            )}
          </div>

          <div className="border-t border-soft pt-3 mt-3">
            {coupon ? (
              <div className="flex items-center justify-between bg-cream px-3 py-2 rounded-lg text-sm" data-testid="coupon-applied">
                <span className="text-leaf font-medium">✓ {coupon.code} applied</span>
                <button type="button" onClick={removeCoupon} className="text-xs text-gray-500 hover:text-red-500" data-testid="coupon-remove-btn">Remove</button>
              </div>
            ) : (
              <div className="flex gap-2">
                <input
                  className="input-soft !py-2 text-sm flex-1"
                  placeholder="Coupon code (try WELCOME10)"
                  value={couponInput}
                  onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                  data-testid="coupon-input"
                />
                <button type="button" onClick={applyCoupon} disabled={applying} className="btn-outline !py-2 !px-4 text-sm" data-testid="coupon-apply-btn">
                  {applying ? "..." : "Apply"}
                </button>
              </div>
            )}
          </div>

          <div className="border-t border-soft pt-3 mt-3 flex justify-between font-heading text-lg mb-4">
            <span>Total</span><span className="text-leaf" data-testid="checkout-total">{formatINR(grand)}</span>
          </div>
          <button type="submit" disabled={loading} className="btn-primary w-full justify-center" data-testid="place-order-btn">
            {loading ? "Processing..." : payment === "stripe" ? `Pay with Stripe · ${formatINR(grand)}` : `Place Order · ${formatINR(grand)}`}
          </button>
          <p className="text-xs text-gray-500 text-center mt-3 flex items-center justify-center gap-1">
            <ShieldCheck className="w-3 h-3" /> Secure checkout
          </p>
        </div>
      </form>
    </div>
  );
}
