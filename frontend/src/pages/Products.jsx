import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import useSWR from "swr";
import { Star, Filter } from "lucide-react";
import { api, formatINR } from "@/lib/api";
import WishlistButton from "@/components/WishlistButton";

const fetcher = (url) => api.get(url).then((r) => r.data);

const CONCERN_OPTIONS = [
  { key: "", label: "All" },
  { key: "digestion", label: "Digestion" },
  { key: "immunity", label: "Immunity" },
  { key: "hair_fall", label: "Hair Fall" },
  { key: "joint_pain", label: "Joint Pain" },
  { key: "stress", label: "Stress & Sleep" },
  { key: "skin", label: "Skin" },
];
const DOSHA_OPTIONS = [
  { key: "", label: "All" },
  { key: "vata", label: "Vata" },
  { key: "pitta", label: "Pitta" },
  { key: "kapha", label: "Kapha" },
];

export default function Products() {
  const [params, setParams] = useSearchParams();
  const concern = params.get("concern") || "";
  const dosha = params.get("dosha") || "";
  const q = params.get("q") || "";

  const qs = new URLSearchParams();
  if (concern) qs.set("concern", concern);
  if (dosha) qs.set("dosha", dosha);
  if (q) qs.set("q", q);
  const { data: products, isLoading } = useSWR(`/products?${qs.toString()}`, fetcher);

  const setFilter = (key, val) => {
    const next = new URLSearchParams(params);
    if (val) next.set(key, val);
    else next.delete(key);
    setParams(next);
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10" data-testid="products-page">
      <div className="mb-8">
        <p className="text-bark text-xs uppercase tracking-[0.25em] mb-1">Apothecary</p>
        <h1 className="font-heading text-3xl sm:text-4xl">All Remedies {q && <span className="text-gray-400 text-2xl">· "{q}"</span>}</h1>
      </div>

      <div className="grid md:grid-cols-[220px_1fr] gap-8">
        <aside className="space-y-6 md:sticky md:top-20 md:self-start" data-testid="filters-sidebar">
          <div>
            <h3 className="font-medium text-sm mb-3 flex items-center gap-2"><Filter className="w-4 h-4" /> Health Concern</h3>
            <div className="space-y-1.5">
              {CONCERN_OPTIONS.map((c) => (
                <button
                  key={c.key || "all"}
                  onClick={() => setFilter("concern", c.key)}
                  data-testid={`filter-concern-${c.key || "all"}`}
                  className={`block text-sm w-full text-left px-3 py-1.5 rounded-lg transition-colors ${
                    concern === c.key ? "bg-leaf text-white" : "hover:bg-cream text-gray-700"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <h3 className="font-medium text-sm mb-3">Dosha</h3>
            <div className="space-y-1.5">
              {DOSHA_OPTIONS.map((d) => (
                <button
                  key={d.key || "all"}
                  onClick={() => setFilter("dosha", d.key)}
                  data-testid={`filter-dosha-${d.key || "all"}`}
                  className={`block text-sm w-full text-left px-3 py-1.5 rounded-lg transition-colors ${
                    dosha === d.key ? "bg-leaf text-white" : "hover:bg-cream text-gray-700"
                  }`}
                >
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </aside>

        <div>
          {isLoading ? (
            <div className="text-center py-20 text-gray-500" data-testid="products-loading">Loading remedies...</div>
          ) : (products?.length === 0 ? (
            <div className="text-center py-20 text-gray-500" data-testid="products-empty">No products match your filters.</div>
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-5" data-testid="products-grid">
              {(products || []).map((p) => (
                <Link key={p.id} to={`/product/${p.slug}`} className="card-soft overflow-hidden block relative" data-testid={`product-card-${p.slug}`}>
                  <div className="absolute top-2 right-2 z-10">
                    <WishlistButton product={p} size={16} />
                  </div>
                  <div className="aspect-square overflow-hidden bg-cream">
                    <img src={p.image} alt={p.name} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" />
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-1 text-xs text-bark mb-1">
                      <Star className="w-3 h-3 fill-current" /> {p.rating} <span className="text-gray-400">({p.reviews_count})</span>
                    </div>
                    <h3 className="font-heading text-base leading-snug mb-1 line-clamp-2">{p.name}</h3>
                    <div className="flex items-baseline gap-2">
                      <span className="font-medium text-leaf">{formatINR(p.price)}</span>
                      {p.mrp > p.price && <span className="text-xs text-gray-400 line-through">{formatINR(p.mrp)}</span>}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
