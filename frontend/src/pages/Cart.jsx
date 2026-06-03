import React from "react";
import { Link } from "react-router-dom";
import { Trash2, Plus, Minus, ShoppingBag } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { formatINR } from "@/lib/api";

export default function Cart() {
  const { cart, updateQty, removeFromCart, cartTotal } = useApp();
  const shipping = cartTotal === 0 ? 0 : cartTotal >= 499 ? 0 : 49;

  if (cart.length === 0) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center" data-testid="cart-empty">
        <ShoppingBag className="w-12 h-12 mx-auto text-gray-300 mb-3" />
        <h2 className="font-heading text-2xl mb-2">Your cart is empty</h2>
        <p className="text-gray-500 mb-6">Begin your wellness journey with our remedies.</p>
        <Link to="/products" className="btn-primary" data-testid="cart-empty-shop-btn">Browse Remedies</Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10" data-testid="cart-page">
      <h1 className="font-heading text-3xl sm:text-4xl mb-8">Your Cart</h1>
      <div className="grid lg:grid-cols-[1fr_360px] gap-8">
        <div className="space-y-3">
          {cart.map((i) => (
            <div key={i.product_id} className="card-soft p-4 flex gap-4 items-center" data-testid={`cart-item-${i.product_id}`}>
              <img src={i.image} alt={i.name} className="w-20 h-20 rounded-xl object-cover" />
              <div className="flex-1 min-w-0">
                <h3 className="font-heading text-lg leading-snug truncate">{i.name}</h3>
                <div className="text-leaf font-medium">{formatINR(i.price)}</div>
              </div>
              <div className="flex items-center border border-soft rounded-full">
                <button onClick={() => updateQty(i.product_id, i.qty - 1)} className="p-2" data-testid={`cart-decrement-${i.product_id}`}><Minus className="w-3.5 h-3.5" /></button>
                <span className="w-8 text-center text-sm font-medium">{i.qty}</span>
                <button onClick={() => updateQty(i.product_id, i.qty + 1)} className="p-2" data-testid={`cart-increment-${i.product_id}`}><Plus className="w-3.5 h-3.5" /></button>
              </div>
              <button onClick={() => removeFromCart(i.product_id)} className="p-2 text-gray-400 hover:text-red-500" data-testid={`cart-remove-${i.product_id}`}>
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>

        <div className="card-soft p-6 h-fit lg:sticky lg:top-20" data-testid="cart-summary">
          <h3 className="font-heading text-xl mb-4">Order Summary</h3>
          <div className="space-y-2 text-sm mb-4">
            <div className="flex justify-between"><span>Subtotal</span><span data-testid="cart-subtotal">{formatINR(cartTotal)}</span></div>
            <div className="flex justify-between"><span>Shipping</span><span>{shipping === 0 ? "FREE" : formatINR(shipping)}</span></div>
            {cartTotal < 499 && <p className="text-xs text-bark">Add {formatINR(499 - cartTotal)} more for free shipping.</p>}
          </div>
          <div className="border-t border-soft pt-4 flex justify-between font-heading text-lg mb-5">
            <span>Total</span><span className="text-leaf" data-testid="cart-total">{formatINR(cartTotal + shipping)}</span>
          </div>
          <Link to="/checkout" className="btn-primary w-full justify-center" data-testid="checkout-btn">Proceed to Checkout</Link>
        </div>
      </div>
    </div>
  );
}
