import React, { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";
import { Mail, Lock, User as UserIcon, Phone } from "lucide-react";

export default function Auth() {
  const { login, signup } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [mode, setMode] = useState("login");
  const [form, setForm] = useState({ name: "", email: "", password: "", phone: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === "login") {
        const u = await login(form.email, form.password);
        toast.success(`Welcome back, ${u.name.split(" ")[0]}!`);
        navigate(u.role === "admin" ? "/admin" : (location.state?.from || "/"));
      } else {
        const u = await signup(form);
        toast.success(`Welcome to Ayur Vriksh, ${u.name.split(" ")[0]}!`);
        navigate("/");
      }
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-12" data-testid="auth-page">
      <div className="card-soft p-8">
        <div className="text-center mb-6">
          <h1 className="font-heading text-3xl text-leaf">{mode === "login" ? "Welcome Back" : "Join Ayur Vriksh"}</h1>
          <p className="text-sm text-gray-500 mt-1">{mode === "login" ? "Sign in to continue" : "Begin your wellness journey"}</p>
        </div>
        <div className="flex bg-cream rounded-full p-1 mb-6">
          <button onClick={() => setMode("login")} className={`flex-1 py-2 text-sm rounded-full transition-colors ${mode === "login" ? "bg-white shadow-sm" : ""}`} data-testid="auth-tab-login">Login</button>
          <button onClick={() => setMode("signup")} className={`flex-1 py-2 text-sm rounded-full transition-colors ${mode === "signup" ? "bg-white shadow-sm" : ""}`} data-testid="auth-tab-signup">Sign Up</button>
        </div>
        <form onSubmit={submit} className="space-y-3">
          {mode === "signup" && (
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input className="input-soft pl-9" required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="auth-name" />
            </div>
          )}
          <div className="relative">
            <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="email" className="input-soft pl-9" required placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="auth-email" />
          </div>
          {mode === "signup" && (
            <div className="relative">
              <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <input className="input-soft pl-9" placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="auth-phone" />
            </div>
          )}
          <div className="relative">
            <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input type="password" className="input-soft pl-9" required minLength={6} placeholder="Password (min 6 chars)" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} data-testid="auth-password" />
          </div>
          <button disabled={loading} type="submit" className="btn-primary w-full justify-center" data-testid="auth-submit">
            {loading ? "Please wait..." : mode === "login" ? "Sign In" : "Create Account"}
          </button>
        </form>
        <p className="text-xs text-gray-400 text-center mt-5">
          By continuing, you agree to Ayur Vriksh's Terms & Privacy Policy.
        </p>
        <div className="mt-6 text-center text-sm">
          <Link to="/" className="text-leaf hover:underline">← Back to home</Link>
        </div>
      </div>
    </div>
  );
}
