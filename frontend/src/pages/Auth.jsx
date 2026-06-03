import React, { useState } from "react";
import { useNavigate, Link, useLocation } from "react-router-dom";
import { useApp } from "@/context/AppContext";
import { errMsg } from "@/lib/api";
import { toast } from "sonner";
import { Mail, Lock, User as UserIcon, Phone } from "lucide-react";

export default function Auth() {
  const { login, signup, googleLogin } = useApp();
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
      toast.error(errMsg(err, "Failed. Try again."));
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

        <button
          type="button"
          onClick={googleLogin}
          data-testid="google-login-btn"
          className="w-full flex items-center justify-center gap-2 border border-soft rounded-full py-2.5 hover:bg-cream transition-colors mb-4 text-sm font-medium"
        >
          <svg width="18" height="18" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.7-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.3 5.8 29.4 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.5-8 19.5-20 0-1.2-.1-2.3-.4-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.6 16 19 13 24 13c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34.3 7.1 29.4 5 24 5c-7.7 0-14.3 4.4-17.7 9.7z"/><path fill="#4CAF50" d="M24 43c5.3 0 10.1-2 13.7-5.3l-6.3-5.3c-2 1.5-4.5 2.5-7.4 2.5-5.3 0-9.7-3.3-11.3-8l-6.6 5.1C9.6 38.6 16.2 43 24 43z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.3 5.7l6.3 5.3c-.4.4 6.7-4.9 6.7-15 0-1.2-.1-2.3-.4-3.5z"/></svg>
          Continue with Google
        </button>

        <div className="flex items-center gap-3 mb-4">
          <div className="flex-1 h-px bg-border" />
          <span className="text-xs text-gray-400">OR</span>
          <div className="flex-1 h-px bg-border" />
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
