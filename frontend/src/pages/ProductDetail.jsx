import React, { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import useSWR from "swr";
import { Star, ShoppingBag, Plus, Minus, Leaf, ShieldCheck, Heart } from "lucide-react";
import { api, formatINR } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";
import ProductGallery from "@/components/ProductGallery";
import ProductReviews from "@/components/ProductReviews";
import WishlistButton from "@/components/WishlistButton";

const fetcher = (url) => api.get(url).then((r) => r.data);

export default function ProductDetail() {
  const { slug } = useParams();
  const { data: p, error } = useSWR(`/products/${slug}`, fetcher);
  const [qty, setQty] = useState(1);
  const { addToCart } = useApp();
  const navigate = useNavigate();

  if (error) return <div className="text-center py-20" data-testid="product-not-found">Product not found.</div>;
  if (!p) return <div className="text-center py-20 text-gray-500" data-testid="product-loading">Loading...</div>;

  const handleAdd = () => {
    addToCart(p, qty);
    toast.success(`${p.name} added to cart`);
  };
  const buyNow = () => {
    addToCart(p, qty);
    navigate("/cart");
  };

  const images = (p.images && p.images.length > 0) ? p.images : [p.image];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10" data-testid="product-detail-page">
      <div className="grid md:grid-cols-2 gap-8 lg:gap-10">
        <div className="relative">
          <div className="absolute top-3 right-3 z-10">
            <WishlistButton product={p} size={22} />
          </div>
          <ProductGallery images={images} name={p.name} />
        </div>
        <div>
          <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Ayurvedic Remedy</p>
          <h1 className="font-heading text-2xl sm:text-3xl lg:text-4xl mb-3" data-testid="product-name">{p.name}</h1>
          <div className="flex items-center gap-2 text-sm mb-4">
            <Star className="w-4 h-4 text-bark fill-current" />
            <span className="font-medium">{p.rating}</span>
            <span className="text-gray-400">({p.reviews_count} reviews)</span>
          </div>
          <div className="flex flex-wrap items-baseline gap-3 mb-5">
            <span className="font-heading text-2xl sm:text-3xl text-leaf" data-testid="product-price">{formatINR(p.price)}</span>
            {p.mrp > p.price && <span className="text-gray-400 line-through">{formatINR(p.mrp)}</span>}
            {p.mrp > p.price && (
              <span className="text-xs bg-bark/10 text-bark px-2 py-0.5 rounded-full">
                {Math.round(((p.mrp - p.price) / p.mrp) * 100)}% OFF
              </span>
            )}
          </div>
          <p className="text-gray-700 leading-relaxed mb-6">{p.description}</p>

          <div className="flex flex-wrap gap-2 mb-6" data-testid="product-badges">
            {p.badges?.map((b) => (
              <span key={b} className="text-xs bg-cream border border-soft px-3 py-1 rounded-full flex items-center gap-1">
                <ShieldCheck className="w-3 h-3 text-leaf" /> {b}
              </span>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 mb-6">
            <div className="flex items-center border border-soft rounded-full">
              <button onClick={() => setQty(Math.max(1, qty - 1))} className="p-2.5" data-testid="qty-decrement"><Minus className="w-4 h-4" /></button>
              <span className="w-10 text-center font-medium" data-testid="qty-value">{qty}</span>
              <button onClick={() => setQty(qty + 1)} className="p-2.5" data-testid="qty-increment"><Plus className="w-4 h-4" /></button>
            </div>
            <button onClick={handleAdd} className="btn-outline" data-testid="add-to-cart-btn">
              <ShoppingBag className="w-4 h-4" /> Add to Cart
            </button>
            <button onClick={buyNow} className="btn-primary" data-testid="buy-now-btn">Buy Now</button>
          </div>

          <div className="space-y-4 border-t border-soft pt-6">
            <div>
              <h3 className="font-heading text-xl mb-2 flex items-center gap-2"><Leaf className="w-4 h-4 text-leaf" /> Ingredient Transparency</h3>
              <div className="space-y-2" data-testid="ingredients-list">
                {p.ingredients?.map((ing, i) => (
                  <div key={i} className="text-sm">
                    <span className="font-medium">{ing.name}</span>
                    <span className="text-gray-500"> — {ing.benefit}</span>
                  </div>
                ))}
              </div>
            </div>
            <div>
              <h3 className="font-heading text-xl mb-2 flex items-center gap-2"><Heart className="w-4 h-4 text-leaf" /> Benefits</h3>
              <ul className="text-sm space-y-1 list-disc list-inside text-gray-700">
                {p.benefits?.map((b, i) => <li key={i}>{b}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="font-heading text-xl mb-2">How to Use</h3>
              <p className="text-sm text-gray-700">{p.dosage}</p>
            </div>
          </div>
        </div>
      </div>

      <ProductReviews productId={p.id} />
    </div>
  );
}
