import React from "react";
import { Heart } from "lucide-react";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";

export default function WishlistButton({ product, className = "", size = 18 }) {
  const { user, wishlistIds, toggleWishlist } = useApp();
  const isIn = wishlistIds.includes(product.id);

  const onClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!user) {
      toast.error("Please log in to use Wishlist");
      return;
    }
    const next = await toggleWishlist(product.id);
    toast.success(next ? "Added to wishlist ❤" : "Removed from wishlist");
  };

  return (
    <button
      onClick={onClick}
      type="button"
      aria-label={isIn ? "Remove from wishlist" : "Add to wishlist"}
      data-testid={`wishlist-toggle-${product.slug}`}
      className={`p-2 rounded-full bg-white/90 backdrop-blur border border-soft shadow-sm hover:scale-110 transition-transform ${className}`}
    >
      <Heart
        className={isIn ? "text-red-500 fill-red-500" : "text-gray-500"}
        style={{ width: size, height: size }}
      />
    </button>
  );
}
