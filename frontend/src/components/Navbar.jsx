import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ShoppingBag, Search, User, LogOut, Menu, X, ShieldCheck, Heart, BookOpen } from "lucide-react";
import { useApp } from "@/context/AppContext";

export default function Navbar() {
  const { user, logout, cartCount } = useApp();
  const [q, setQ] = useState("");
  const [openMenu, setOpenMenu] = useState(false);
  const navigate = useNavigate();

  const onSearch = (e) => {
    e.preventDefault();
    if (!q.trim()) return;
    navigate(`/products?q=${encodeURIComponent(q.trim())}`);
    setOpenMenu(false);
  };

  return (
    <header className="sticky top-0 z-40 bg-app/95 backdrop-blur border-b border-soft" data-testid="navbar">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center gap-4">
        <Link to="/" data-testid="navbar-logo" className="flex items-center gap-2 shrink-0">
          <div className="w-9 h-9 rounded-full bg-leaf flex items-center justify-center">
            <span className="font-heading text-white text-xl leading-none">A</span>
          </div>
          <span className="font-heading text-xl text-leaf">Ayur Vriksh</span>
        </Link>

        <form onSubmit={onSearch} className="hidden md:flex flex-1 max-w-md mx-4 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            data-testid="navbar-search-input"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            type="text"
            placeholder="Search 'ashwagandha', 'baal jhadne ki dawa'..."
            className="input-soft pl-9"
          />
        </form>

        <nav className="hidden md:flex items-center gap-6 text-sm">
          <Link to="/products" data-testid="navbar-shop-link" className="hover:text-leaf transition-colors">Shop</Link>
          <Link to="/products?dosha=vata" data-testid="navbar-dosha-link" className="hover:text-leaf transition-colors">By Dosha</Link>
          <Link to="/blog" data-testid="navbar-blog-link" className="hover:text-leaf transition-colors">Journal</Link>
          <Link to="/consultation" data-testid="navbar-consult-link" className="hover:text-leaf transition-colors">Consult</Link>
          {user?.role === "admin" && (
            <Link to="/admin" data-testid="navbar-admin-link" className="text-bark hover:underline flex items-center gap-1">
              <ShieldCheck className="w-4 h-4" /> Admin
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 ml-auto">
          {user && (
            <Link to="/wishlist" data-testid="navbar-wishlist-link" className="hidden sm:inline-flex p-2 rounded-full hover:bg-cream transition-colors" title="Wishlist">
              <Heart className="w-5 h-5" />
            </Link>
          )}
          <Link to="/cart" data-testid="navbar-cart-link" className="relative p-2 rounded-full hover:bg-cream transition-colors">
            <ShoppingBag className="w-5 h-5" />
            {cartCount > 0 && (
              <span data-testid="navbar-cart-count" className="absolute -top-0.5 -right-0.5 bg-leaf text-white text-[10px] rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center font-medium">
                {cartCount}
              </span>
            )}
          </Link>
          {user ? (
            <div className="flex items-center gap-1">
              <Link to="/my/orders" data-testid="navbar-my-orders-link" className="hidden sm:inline text-sm text-gray-700 hover:text-leaf transition-colors px-2">My Orders</Link>
              <span className="hidden sm:inline text-sm text-gray-700" data-testid="navbar-username">Hi, {user.name.split(" ")[0]}</span>
              <button onClick={logout} data-testid="navbar-logout-btn" className="p-2 rounded-full hover:bg-cream transition-colors" title="Logout">
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link to="/auth" data-testid="navbar-login-link" className="btn-outline !py-2 !px-4 text-sm">
              <User className="w-4 h-4" /> Login
            </Link>
          )}
          <button className="md:hidden p-2" onClick={() => setOpenMenu(!openMenu)} data-testid="navbar-mobile-toggle">
            {openMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>
      {openMenu && (
        <div className="md:hidden border-t border-soft px-4 py-4 space-y-3 bg-app">
          <form onSubmit={onSearch} className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input value={q} onChange={(e) => setQ(e.target.value)} className="input-soft pl-9" placeholder="Search..." data-testid="navbar-mobile-search-input" />
          </form>
          <Link to="/products" className="block py-1" onClick={() => setOpenMenu(false)}>Shop</Link>
          <Link to="/blog" className="block py-1" onClick={() => setOpenMenu(false)}>Journal</Link>
          <Link to="/consultation" className="block py-1" onClick={() => setOpenMenu(false)}>Consult Doctor</Link>
          {user && <Link to="/wishlist" className="block py-1" onClick={() => setOpenMenu(false)}>Wishlist</Link>}
          {user && <Link to="/my/orders" className="block py-1" onClick={() => setOpenMenu(false)}>My Orders</Link>}
          {user?.role === "admin" && <Link to="/admin" className="block py-1 text-bark" onClick={() => setOpenMenu(false)}>Admin</Link>}
        </div>
      )}
    </header>
  );
}
