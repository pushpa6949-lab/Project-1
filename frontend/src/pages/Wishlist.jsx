import React from "react";
import { Link, Navigate } from "react-router-dom";
import { Heart, ShoppingBag } from "lucide-react";
import useSWR from "swr";
import { api, formatINR } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";

const fetcher = (url) => api.get(url).then((r) => r.data);

export default function Wishlist() {
  const { user, authReady, addToCart, toggleWishlist } = useApp();
  const { data: items, mutate: refetch } = useSWR(user ? "/wishlist" : null, fetcher);

  if (!authReady) return <div className="text-center py-20 text-gray-500">Loading...</div>;
  if (!user) return <Navigate to="/auth" state={{ from: "/wishlist" }} replace />;

  const remove = async (id) => {
    await toggleWishlist(id);
    refetch();
  };

  const moveToCart = (p) => {
    addToCart(p, 1);
    toast.success(`${p.name} added to cart`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10" data-testid="wishlist-page">
      <h1 className="font-heading text-3xl sm:text-4xl mb-1">My Wishlist</h1>
      <p className="text-sm text-gray-500 mb-8">Save your favourite remedies for later</p>

      {(items || []).length === 0 ? (
        <div className="card-soft p-12 text-center" data-testid="wishlist-empty">
          <Heart className="w-12 h-12 mx-auto text-gray-300 mb-3" />
          <h2 className="font-heading text-xl mb-2">Your wishlist is empty</h2>
          <p className="text-gray-500 mb-5">Tap the heart on any product to save it here.</p>
          <Link to="/products" className="btn-primary">Browse Remedies</Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {items.map((p) => (
            <div key={p.id} className="card-soft overflow-hidden flex flex-col" data-testid={`wishlist-item-${p.slug}`}>
              <Link to={`/product/${p.slug}`} className="block relative">
                <div className="aspect-square overflow-hidden bg-cream">
                  <img src={p.image} alt={p.name} className="w-full h-full object-cover" />
                </div>
              </Link>
              <div className="p-3 flex-1 flex flex-col gap-2">
                <Link to={`/product/${p.slug}`} className="font-heading text-sm line-clamp-2">{p.name}</Link>
                <div className="font-medium text-leaf text-sm mt-auto">{formatINR(p.price)}</div>
                <div className="flex gap-1.5">
                  <button onClick={() => moveToCart(p)} className="btn-primary !py-1.5 !px-3 text-xs flex-1 justify-center" data-testid={`wishlist-add-cart-${p.slug}`}>
                    <ShoppingBag className="w-3.5 h-3.5" /> Add
                  </button>
                  <button onClick={() => remove(p.id)} className="p-2 border border-soft rounded-full hover:bg-red-50" data-testid={`wishlist-remove-${p.slug}`}>
                    <Heart className="w-4 h-4 text-red-500 fill-red-500" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
