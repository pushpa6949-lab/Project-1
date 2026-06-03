import React, { useState } from "react";
import useSWR, { mutate } from "swr";
import { Plus, Trash2, Edit2, X, Package, Users, ShoppingBag, Stethoscope } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { api, formatINR, errMsg } from "@/lib/api";
import { toast } from "sonner";
import { Navigate } from "react-router-dom";

const fetcher = (url) => api.get(url).then((r) => r.data);
const EMPTY = {
  name: "", slug: "", description: "", price: 0, mrp: 0,
  image: "", images: [],
  health_concerns: [], doshas: [],
  ingredients: [], benefits: [], dosage: "",
  stock: 100, rating: 4.5, reviews_count: 0,
  badges: ["100% Natural", "Ayush Certified"], featured: false,
};

export default function Admin() {
  const { user, authReady } = useApp();
  const [tab, setTab] = useState("products");
  const [editing, setEditing] = useState(null);

  const { data: stats } = useSWR(user?.role === "admin" ? "/admin/stats" : null, fetcher);
  const { data: products } = useSWR(user?.role === "admin" ? "/admin/products" : null, fetcher);
  const { data: orders } = useSWR(user?.role === "admin" && tab === "orders" ? "/admin/orders" : null, fetcher);
  const { data: cons } = useSWR(user?.role === "admin" && tab === "consultations" ? "/admin/consultations" : null, fetcher);
  const { data: coupons } = useSWR(user?.role === "admin" && tab === "coupons" ? "/admin/coupons" : null, fetcher);
  const { data: notifs } = useSWR(user?.role === "admin" && tab === "notifications" ? "/admin/notifications" : null, fetcher);

  if (!authReady) return <div className="text-center py-20 text-gray-500">Loading...</div>;
  if (!user || user.role !== "admin") return <Navigate to="/auth" replace />;

  const refresh = () => {
    mutate("/admin/stats");
    mutate("/admin/products");
  };

  const save = async (form) => {
    try {
      if (form.id) {
        await api.put(`/admin/products/${form.id}`, form);
        toast.success("Product updated");
      } else {
        await api.post("/admin/products", form);
        toast.success("Product created");
      }
      setEditing(null);
      refresh();
    } catch (err) {
      toast.error(errMsg(err, "Save failed"));
    }
  };

  const remove = async (id) => {
    if (!window.confirm("Delete this product?")) return;
    await api.delete(`/admin/products/${id}`);
    toast.success("Deleted");
    refresh();
  };

  return (
    <div className="max-w-7xl mx-auto px-4 py-10" data-testid="admin-page">
      <h1 className="font-heading text-3xl mb-6">Admin Dashboard</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <StatCard icon={Package} label="Products" value={stats?.products} />
        <StatCard icon={ShoppingBag} label="Orders" value={stats?.orders} />
        <StatCard icon={Users} label="Users" value={stats?.users} />
        <StatCard icon={Stethoscope} label="Consultations" value={stats?.consultations} />
      </div>

      <div className="flex gap-2 border-b border-soft mb-6 overflow-x-auto">
        {["products", "orders", "consultations", "coupons", "notifications"].map((t) => (
          <button key={t} onClick={() => setTab(t)} data-testid={`admin-tab-${t}`}
            className={`px-4 py-2 text-sm capitalize border-b-2 transition-colors whitespace-nowrap ${tab === t ? "border-leaf text-leaf" : "border-transparent text-gray-500 hover:text-leaf"}`}>
            {t}
          </button>
        ))}
      </div>

      {tab === "products" && (
        <div>
          <div className="flex justify-between mb-4">
            <h2 className="font-heading text-xl">All Products</h2>
            <button className="btn-primary !py-2 !px-4 text-sm" onClick={() => setEditing(EMPTY)} data-testid="admin-new-product">
              <Plus className="w-4 h-4" /> New Product
            </button>
          </div>
          <div className="card-soft overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-cream text-left">
                <tr><th className="p-3">Name</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Featured</th><th className="p-3"></th></tr>
              </thead>
              <tbody>
                {(products || []).map((p) => (
                  <tr key={p.id} className="border-t border-soft" data-testid={`admin-product-row-${p.slug}`}>
                    <td className="p-3 flex items-center gap-2">
                      <img src={p.image} alt="" className="w-8 h-8 rounded-md object-cover" />
                      <span>{p.name}</span>
                    </td>
                    <td className="p-3">{formatINR(p.price)}</td>
                    <td className="p-3">{p.stock}</td>
                    <td className="p-3">{p.featured ? "Yes" : "—"}</td>
                    <td className="p-3 flex gap-2">
                      <button onClick={() => setEditing(p)} className="p-1.5 hover:bg-cream rounded" data-testid={`admin-edit-${p.slug}`}><Edit2 className="w-4 h-4" /></button>
                      <button onClick={() => remove(p.id)} className="p-1.5 hover:bg-red-50 text-red-500 rounded" data-testid={`admin-delete-${p.slug}`}><Trash2 className="w-4 h-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === "orders" && (
        <div className="card-soft overflow-x-auto" data-testid="admin-orders-table">
          <table className="w-full text-sm">
            <thead className="bg-cream text-left">
              <tr><th className="p-3">Order ID</th><th className="p-3">Customer</th><th className="p-3">Total</th><th className="p-3">Status</th><th className="p-3">Date</th></tr>
            </thead>
            <tbody>
              {(orders || []).map((o) => (
                <tr key={o.id} className="border-t border-soft">
                  <td className="p-3 font-mono text-xs">{o.id}</td>
                  <td className="p-3">{o.address?.name || o.guest_name} <br /><span className="text-xs text-gray-500">{o.address?.phone}</span></td>
                  <td className="p-3">{formatINR(o.total)}</td>
                  <td className="p-3"><span className="text-xs bg-cream px-2 py-1 rounded-full">{o.status}</span></td>
                  <td className="p-3 text-xs text-gray-500">{new Date(o.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {!orders?.length && <tr><td colSpan={5} className="p-6 text-center text-gray-400">No orders yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "consultations" && (
        <div className="card-soft overflow-x-auto" data-testid="admin-consultations-table">
          <table className="w-full text-sm">
            <thead className="bg-cream text-left">
              <tr><th className="p-3">Name</th><th className="p-3">Phone</th><th className="p-3">Concern</th><th className="p-3">Time</th><th className="p-3">Date</th></tr>
            </thead>
            <tbody>
              {(cons || []).map((c) => (
                <tr key={c.id} className="border-t border-soft">
                  <td className="p-3">{c.name}</td><td className="p-3">{c.phone}</td>
                  <td className="p-3">{c.concern}</td><td className="p-3">{c.preferred_time}</td>
                  <td className="p-3 text-xs text-gray-500">{new Date(c.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {!cons?.length && <tr><td colSpan={5} className="p-6 text-center text-gray-400">No consultations yet</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === "coupons" && (
        <CouponManager coupons={coupons} />
      )}

      {tab === "notifications" && (
        <div className="card-soft overflow-x-auto" data-testid="admin-notifs-table">
          <table className="w-full text-sm">
            <thead className="bg-cream text-left">
              <tr><th className="p-3">Channel</th><th className="p-3">To</th><th className="p-3">Subject / Body</th><th className="p-3">Status</th><th className="p-3">Date</th></tr>
            </thead>
            <tbody>
              {(notifs || []).map((n) => (
                <tr key={n.id} className="border-t border-soft">
                  <td className="p-3 capitalize">{n.channel}</td>
                  <td className="p-3 font-mono text-xs">{n.to}</td>
                  <td className="p-3 text-xs"><div className="font-medium">{n.subject}</div><div className="text-gray-500 line-clamp-2 max-w-md">{n.body}</div></td>
                  <td className="p-3"><span className={`text-xs px-2 py-1 rounded-full ${n.status === "sent" ? "bg-leaf/10 text-leaf" : "bg-yellow-100 text-yellow-800"}`}>{n.status}</span></td>
                  <td className="p-3 text-xs text-gray-500">{new Date(n.created_at).toLocaleString()}</td>
                </tr>
              ))}
              {!notifs?.length && <tr><td colSpan={5} className="p-6 text-center text-gray-400">No notifications yet. Place an order to test!</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {editing && <ProductEditor product={editing} onSave={save} onClose={() => setEditing(null)} />}
    </div>
  );
}

function CouponManager({ coupons }) {
  const [form, setForm] = useState({ code: "", discount_type: "percent", value: 10, min_order: 0, max_discount: "", active: true });
  const create = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...form, max_discount: form.max_discount ? +form.max_discount : null };
      await api.post("/admin/coupons", payload);
      toast.success("Coupon created");
      setForm({ code: "", discount_type: "percent", value: 10, min_order: 0, max_discount: "", active: true });
      mutate("/admin/coupons");
    } catch (err) {
      toast.error(errMsg(err, "Failed to create"));
    }
  };
  const remove = async (id) => {
    if (!window.confirm("Delete coupon?")) return;
    await api.delete(`/admin/coupons/${id}`);
    mutate("/admin/coupons");
  };
  return (
    <div className="grid lg:grid-cols-[1fr_360px] gap-6" data-testid="admin-coupons">
      <div className="card-soft overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-cream text-left">
            <tr><th className="p-3">Code</th><th className="p-3">Type</th><th className="p-3">Value</th><th className="p-3">Min Order</th><th className="p-3"></th></tr>
          </thead>
          <tbody>
            {(coupons || []).map((c) => (
              <tr key={c.id} className="border-t border-soft" data-testid={`coupon-row-${c.code}`}>
                <td className="p-3 font-mono">{c.code}</td>
                <td className="p-3 capitalize">{c.discount_type}</td>
                <td className="p-3">{c.discount_type === "percent" ? `${c.value}%` : `₹${c.value}`}</td>
                <td className="p-3">₹{c.min_order}</td>
                <td className="p-3"><button onClick={() => remove(c.id)} className="text-red-500 text-xs hover:underline" data-testid={`coupon-delete-${c.code}`}>Delete</button></td>
              </tr>
            ))}
            {!coupons?.length && <tr><td colSpan={5} className="p-6 text-center text-gray-400">No coupons yet</td></tr>}
          </tbody>
        </table>
      </div>
      <form onSubmit={create} className="card-soft p-4 space-y-2 h-fit" data-testid="coupon-create-form">
        <h3 className="font-heading text-lg">New Coupon</h3>
        <input className="input-soft" required placeholder="CODE (e.g. NEW100)" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} data-testid="coupon-code-input" />
        <select className="input-soft" value={form.discount_type} onChange={(e) => setForm({ ...form, discount_type: e.target.value })} data-testid="coupon-type-select">
          <option value="percent">Percent</option>
          <option value="flat">Flat</option>
        </select>
        <input type="number" className="input-soft" placeholder="Value (10 = 10%/₹10)" value={form.value} onChange={(e) => setForm({ ...form, value: +e.target.value })} data-testid="coupon-value-input" />
        <input type="number" className="input-soft" placeholder="Min order ₹" value={form.min_order} onChange={(e) => setForm({ ...form, min_order: +e.target.value })} data-testid="coupon-min-input" />
        {form.discount_type === "percent" && (
          <input type="number" className="input-soft" placeholder="Max discount ₹ (optional)" value={form.max_discount} onChange={(e) => setForm({ ...form, max_discount: e.target.value })} />
        )}
        <button type="submit" className="btn-primary w-full justify-center" data-testid="coupon-create-btn">Create</button>
      </form>
    </div>
  );
}

function StatCard({ icon: Icon, label, value }) {
  return (
    <div className="card-soft p-4 flex items-center gap-3">
      <div className="w-10 h-10 rounded-full bg-cream flex items-center justify-center"><Icon className="w-5 h-5 text-leaf" /></div>
      <div>
        <div className="text-2xl font-heading text-leaf">{value ?? "—"}</div>
        <div className="text-xs text-gray-500">{label}</div>
      </div>
    </div>
  );
}

function ProductEditor({ product, onSave, onClose }) {
  const [f, setF] = useState({ ...product, health_concerns: product.health_concerns || [], doshas: product.doshas || [], badges: product.badges || [] });
  const toggle = (arr, key) => arr.includes(key) ? arr.filter((x) => x !== key) : [...arr, key];

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-start justify-center p-4 overflow-y-auto" data-testid="admin-editor-modal">
      <div className="bg-white rounded-2xl max-w-2xl w-full p-6 my-8">
        <div className="flex justify-between mb-4">
          <h3 className="font-heading text-2xl">{f.id ? "Edit Product" : "New Product"}</h3>
          <button onClick={onClose}><X className="w-5 h-5" /></button>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} className="space-y-3">
          <div className="grid sm:grid-cols-2 gap-3">
            <input required className="input-soft" placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} data-testid="editor-name" />
            <input required className="input-soft" placeholder="slug (e.g. ashwagandha-powder)" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} data-testid="editor-slug" />
          </div>
          <textarea className="input-soft" rows={2} placeholder="Description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} data-testid="editor-description" />
          <div className="grid sm:grid-cols-3 gap-3">
            <input type="number" required className="input-soft" placeholder="Price" value={f.price} onChange={(e) => setF({ ...f, price: +e.target.value })} data-testid="editor-price" />
            <input type="number" className="input-soft" placeholder="MRP" value={f.mrp} onChange={(e) => setF({ ...f, mrp: +e.target.value })} data-testid="editor-mrp" />
            <input type="number" className="input-soft" placeholder="Stock" value={f.stock} onChange={(e) => setF({ ...f, stock: +e.target.value })} data-testid="editor-stock" />
          </div>
          <input className="input-soft" placeholder="Image URL" value={f.image} onChange={(e) => setF({ ...f, image: e.target.value })} data-testid="editor-image" />
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Health Concerns</label>
            <div className="flex flex-wrap gap-2">
              {["digestion", "immunity", "hair_fall", "joint_pain", "stress", "skin"].map((k) => (
                <button type="button" key={k} onClick={() => setF({ ...f, health_concerns: toggle(f.health_concerns, k) })}
                  className={`text-xs px-3 py-1 rounded-full border ${f.health_concerns.includes(k) ? "bg-leaf text-white border-leaf" : "border-soft"}`}>
                  {k.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="text-xs text-gray-500 mb-1 block">Doshas</label>
            <div className="flex gap-2">
              {["vata", "pitta", "kapha"].map((k) => (
                <button type="button" key={k} onClick={() => setF({ ...f, doshas: toggle(f.doshas, k) })}
                  className={`text-xs px-3 py-1 rounded-full border ${f.doshas.includes(k) ? "bg-leaf text-white border-leaf" : "border-soft"}`}>
                  {k}
                </button>
              ))}
            </div>
          </div>
          <input className="input-soft" placeholder="Dosage / How to use" value={f.dosage} onChange={(e) => setF({ ...f, dosage: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={f.featured} onChange={(e) => setF({ ...f, featured: e.target.checked })} data-testid="editor-featured" />
            Featured product (show on home)
          </label>
          <div className="flex gap-2 pt-2">
            <button type="submit" className="btn-primary flex-1 justify-center" data-testid="editor-save">Save</button>
            <button type="button" onClick={onClose} className="btn-outline">Cancel</button>
          </div>
        </form>
      </div>
    </div>
  );
}
