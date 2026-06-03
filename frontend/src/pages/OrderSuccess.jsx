import React from "react";
import { useParams, Link } from "react-router-dom";
import useSWR from "swr";
import { CheckCircle2, Package } from "lucide-react";
import { api, formatINR } from "@/lib/api";

const fetcher = (url) => api.get(url).then((r) => r.data);

export default function OrderSuccess() {
  const { id } = useParams();
  const { data: o } = useSWR(`/orders/${id}`, fetcher);

  if (!o) return <div className="text-center py-20" data-testid="order-loading">Loading order...</div>;

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 text-center" data-testid="order-success-page">
      <div className="w-16 h-16 mx-auto bg-leaf/10 rounded-full flex items-center justify-center mb-4">
        <CheckCircle2 className="w-9 h-9 text-leaf" />
      </div>
      <h1 className="font-heading text-3xl mb-2">Thank you for your order!</h1>
      <p className="text-gray-500 mb-6">Order <span className="font-mono text-leaf" data-testid="order-id">{o.id}</span> · {o.status}</p>

      <div className="card-soft p-6 text-left mb-6">
        <h3 className="font-heading text-lg mb-3 flex items-center gap-2"><Package className="w-5 h-5" /> Items</h3>
        <div className="space-y-2">
          {o.items.map((i) => (
            <div key={i.product_id} className="flex justify-between text-sm">
              <span>{i.name} × {i.qty}</span>
              <span>{formatINR(i.subtotal)}</span>
            </div>
          ))}
        </div>
        <div className="border-t border-soft mt-3 pt-3 flex justify-between font-medium">
          <span>Total Paid</span><span className="text-leaf">{formatINR(o.total)}</span>
        </div>
        <div className="mt-4 text-xs text-gray-500">
          <p>Shipping to: {o.address.name}, {o.address.line1}, {o.address.city}, {o.address.state} - {o.address.pincode}</p>
          <p className="mt-1">Payment: {o.payment_method.toUpperCase()}</p>
        </div>
      </div>

      <Link to="/products" className="btn-primary" data-testid="continue-shopping-btn">Continue Shopping</Link>
    </div>
  );
}
