import React from "react";
import { Link, Navigate } from "react-router-dom";
import useSWR from "swr";
import { Package, ChevronRight } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, formatINR } from "@/lib/api";

const fetcher = (url) => api.get(url).then((r) => r.data);

const STATUS_STYLES = {
  confirmed: "bg-leaf/10 text-leaf",
  paid: "bg-leaf/10 text-leaf",
  pending_payment: "bg-yellow-100 text-yellow-800",
  shipped: "bg-blue-100 text-blue-800",
  delivered: "bg-emerald-100 text-emerald-800",
  cancelled: "bg-red-100 text-red-800",
};

export default function MyOrders() {
  const { user, authReady } = useApp();
  const { data: orders, isLoading } = useSWR(user ? "/my/orders" : null, fetcher);

  if (!authReady) return <div className="text-center py-20 text-gray-500">Loading...</div>;
  if (!user) return <Navigate to="/auth" state={{ from: "/my/orders" }} replace />;

  return (
    <div className="max-w-4xl mx-auto px-4 py-10" data-testid="my-orders-page">
      <h1 className="font-heading text-3xl sm:text-4xl mb-2">My Orders</h1>
      <p className="text-sm text-gray-500 mb-8">Track and manage your past purchases</p>

      {isLoading ? (
        <div className="text-center py-16 text-gray-500" data-testid="my-orders-loading">Loading orders...</div>
      ) : (orders?.length || 0) === 0 ? (
        <div className="card-soft p-12 text-center" data-testid="my-orders-empty">
          <Package className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <h2 className="font-heading text-xl mb-2">No orders yet</h2>
          <p className="text-gray-500 mb-5">When you place orders, they'll show up here.</p>
          <Link to="/products" className="btn-primary" data-testid="my-orders-shop-btn">Browse Remedies</Link>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <Link
              key={o.id}
              to={`/order/${o.id}`}
              className="card-soft p-5 block"
              data-testid={`order-row-${o.id}`}
            >
              <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
                <div>
                  <div className="text-xs text-gray-500">Order ID</div>
                  <div className="font-mono text-sm text-leaf">{o.id}</div>
                </div>
                <span className={`text-xs px-3 py-1 rounded-full capitalize ${STATUS_STYLES[o.status] || "bg-cream"}`} data-testid={`order-status-${o.id}`}>
                  {o.status.replace("_", " ")}
                </span>
              </div>
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {o.items.slice(0, 4).map((it) => (
                  <img key={it.product_id} src={it.image} alt={it.name} className="w-14 h-14 rounded-xl object-cover shrink-0" />
                ))}
                {o.items.length > 4 && (
                  <span className="text-xs text-gray-500 shrink-0">+{o.items.length - 4} more</span>
                )}
              </div>
              <div className="border-t border-soft mt-4 pt-3 flex justify-between items-center text-sm">
                <div className="text-gray-500">
                  {new Date(o.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
                  <span className="mx-2">·</span>
                  {o.payment_method.toUpperCase()}
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-heading text-lg text-leaf">{formatINR(o.total)}</span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
