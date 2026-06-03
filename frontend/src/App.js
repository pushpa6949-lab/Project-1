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
import OrderSuccess from "@/pages/OrderSuccess";
import Admin from "@/pages/Admin";
import Consultation from "@/pages/Consultation";

function Shell() {
  const loc = useLocation();
  const hideFab = loc.pathname.startsWith("/admin") || loc.pathname.startsWith("/auth");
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
          <Route path="/order/:id" element={<OrderSuccess />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/consultation" element={<Consultation />} />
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
