import React, { createContext, useContext, useEffect, useState, useCallback } from "react";
import { api } from "@/lib/api";
import axios from "axios";

const AppCtx = createContext(null);

export function AppProvider({ children }) {
  const [user, setUser] = useState(null);
  const [cart, setCart] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem("ayur_cart") || "[]");
    } catch {
      return [];
    }
  });
  const [authReady, setAuthReady] = useState(false);
  const [wishlistIds, setWishlistIds] = useState([]);

  const fetchWishlistIds = useCallback(async () => {
    try {
      const r = await api.get("/wishlist/ids");
      setWishlistIds(r.data || []);
    } catch {
      setWishlistIds([]);
    }
  }, []);

  const checkAuth = useCallback(async () => {
    const token = localStorage.getItem("ayur_token_session") || localStorage.getItem("ayur_token");
    if (!token) {
      setUser(null);
      setWishlistIds([]);
      return null;
    }
    try {
      const r = await api.get("/auth/me");
      setUser(r.data);
      fetchWishlistIds();
      return r.data;
    } catch {
      localStorage.removeItem("ayur_token");
      localStorage.removeItem("ayur_token_session");
      setUser(null);
      setWishlistIds([]);
      return null;
    }
  }, [fetchWishlistIds]);

  useEffect(() => {
    // CRITICAL: If returning from OAuth callback, skip - AuthCallback handles it
    if (window.location.hash?.includes("session_id=")) {
      setAuthReady(true);
      return;
    }
    checkAuth().finally(() => setAuthReady(true));
  }, [checkAuth]);

  useEffect(() => {
    localStorage.setItem("ayur_cart", JSON.stringify(cart));
  }, [cart]);

  const login = useCallback(async (email, password) => {
    const { data } = await api.post("/auth/login", { email, password });
    localStorage.setItem("ayur_token", data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const signup = useCallback(async (payload) => {
    const { data } = await api.post("/auth/signup", payload);
    localStorage.setItem("ayur_token", data.token);
    setUser(data.user);
    return data.user;
  }, []);

  const logout = useCallback(async () => {
    try { await api.post("/auth/logout"); } catch {}
    localStorage.removeItem("ayur_token");
    localStorage.removeItem("ayur_token_session");
    setUser(null);
    setWishlistIds([]);
  }, []);

  const toggleWishlist = useCallback(async (product_id) => {
    const { data } = await api.post("/wishlist/toggle", { product_id });
    setWishlistIds((prev) => data.in_wishlist
      ? [...new Set([...prev, product_id])]
      : prev.filter((id) => id !== product_id)
    );
    return data.in_wishlist;
  }, []);

  const googleLogin = useCallback(() => {
    /* REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH */
    const redirectUrl = window.location.origin + "/auth/callback";
    window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
  }, []);

  const addToCart = useCallback((product, qty = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.product_id === product.id);
      if (existing) return prev.map((i) => i.product_id === product.id ? { ...i, qty: i.qty + qty } : i);
      return [...prev, { product_id: product.id, qty, name: product.name, price: product.price, image: product.image, slug: product.slug }];
    });
  }, []);
  const updateQty = useCallback((product_id, qty) => {
    setCart((prev) => qty <= 0 ? prev.filter((i) => i.product_id !== product_id) : prev.map((i) => i.product_id === product_id ? { ...i, qty } : i));
  }, []);
  const removeFromCart = useCallback((product_id) => setCart((prev) => prev.filter((i) => i.product_id !== product_id)), []);
  const clearCart = useCallback(() => setCart([]), []);

  const cartTotal = cart.reduce((s, i) => s + i.price * i.qty, 0);
  const cartCount = cart.reduce((s, i) => s + i.qty, 0);

  return (
    <AppCtx.Provider value={{
      user, authReady, login, signup, logout, googleLogin, refreshUser: checkAuth,
      cart, addToCart, updateQty, removeFromCart, clearCart, cartTotal, cartCount,
      wishlistIds, toggleWishlist, refreshWishlist: fetchWishlistIds,
    }}>
      {children}
    </AppCtx.Provider>
  );
}

export const useApp = () => useContext(AppCtx);
