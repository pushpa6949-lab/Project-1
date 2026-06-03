import React, { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";

/* REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH */
export default function AuthCallback() {
  const navigate = useNavigate();
  const { refreshUser } = useApp();
  const processed = useRef(false);

  useEffect(() => {
    if (processed.current) return;
    processed.current = true;

    const hash = window.location.hash;
    const m = hash.match(/session_id=([^&]+)/);
    if (!m) {
      navigate("/auth", { replace: true });
      return;
    }
    const session_id = decodeURIComponent(m[1]);

    (async () => {
      try {
        const { data } = await api.post(
          "/auth/google/session",
          { session_id },
          { withCredentials: true }
        );
        // Also store as bearer token fallback so existing axios interceptor flow works
        if (data.session_token) localStorage.setItem("ayur_token_session", data.session_token);
        await refreshUser();
        toast.success(`Welcome, ${data.user.name.split(" ")[0]}!`);
        navigate(data.user.role === "admin" ? "/admin" : "/", { replace: true });
      } catch (err) {
        toast.error("Google login failed");
        navigate("/auth", { replace: true });
      }
    })();
  }, [navigate, refreshUser]);

  return (
    <div className="min-h-[60vh] flex items-center justify-center" data-testid="auth-callback">
      <div className="text-center">
        <div className="w-10 h-10 border-2 border-leaf border-t-transparent rounded-full animate-spin mx-auto mb-3" />
        <p className="text-gray-500">Signing you in...</p>
      </div>
    </div>
  );
}
