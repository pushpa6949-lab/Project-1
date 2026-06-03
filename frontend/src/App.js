import React from "react";
import { BrowserRouter, Routes, Route, useLocation } from "react-router-dom";
import { Toaster } from "sonner";
import { AppProvider } from "@/context/AppContext";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import DoctorFAB from "@/components/DoctorFAB";
import Home from "@/pages/Home";
import Products from "@/pages/Products";
import ProductDetail from "@/pages/ProductDetail";
import Cart from "@/pages/Cart";
import Checkout from "@/pages/Checkout";
import Auth from "@/pages/Auth";
import AuthCallback from "@/pages/AuthCallback";
import OrderSuccess from "@/pages/OrderSuccess";
import Admin from "@/pages/Admin";
import Consultation from "@/pages/Consultation";
import MyOrders from "@/pages/MyOrders";
import StripeReturn from "@/pages/StripeReturn";
import Wishlist from "@/pages/Wishlist";
import { BlogList, BlogPost } from "@/pages/Blog";

function Shell() {
  const loc = useLocation();
  const hideFab = loc.pathname.startsWith("/admin") || loc.pathname.startsWith("/auth");

  // Handle OAuth callback in URL hash (Emergent flow returns #session_id=...)
  if (loc.hash?.includes("session_id=")) {
    return (
      <>
        <Navbar />
        <AuthCallback />
        <Toaster position="top-center" richColors />
      </>
    );
  }

  return (
    <>
      <Navbar />
      <main className="min-h-[60vh]">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/products" element={<Products />} />
          <Route path="/product/:slug" element={<ProductDetail />} />
          <Route path="/cart" element={<Cart />} />
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/auth" element={<Auth />} />
          <Route path="/auth/callback" element={<AuthCallback />} />
          <Route path="/order/:id" element={<OrderSuccess />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/consultation" element={<Consultation />} />
          <Route path="/my/orders" element={<MyOrders />} />
          <Route path="/stripe-return" element={<StripeReturn />} />
          <Route path="/wishlist" element={<Wishlist />} />
          <Route path="/blog" element={<BlogList />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
        </Routes>
      </main>
      <Footer />
      {!hideFab && <DoctorFAB />}
      <Toaster position="top-center" richColors />
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Shell />
      </BrowserRouter>
    </AppProvider>
  );
}
