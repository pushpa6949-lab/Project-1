import React, { useEffect, useState, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { api, formatINR } from "@/lib/api";
import { useApp } from "@/context/AppContext";

export default function StripeReturn() {
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const orderId = params.get("order_id");
  const [state, setState] = useState({ status: "checking", payment_status: null, amount: null });
  const { clearCart } = useApp();
  const attempts = useRef(0);
  const cleared = useRef(false);

  useEffect(() => {
    if (!sessionId) {
      setState({ status: "error", payment_status: "missing_session" });
      return;
    }
    let stop = false;
    const poll = async () => {
      if (stop) return;
      attempts.current += 1;
      try {
        const { data } = await api.get(`/checkout/stripe-status/${sessionId}`);
        if (data.payment_status === "paid") {
          if (!cleared.current) { clearCart(); cleared.current = true; }
          setState({ status: "paid", payment_status: "paid", amount: data.amount });
          return;
        }
        if (data.status === "expired") {
          setState({ status: "expired", payment_status: data.payment_status });
          return;
        }
        if (attempts.current >= 8) {
          setState({ status: "pending", payment_status: data.payment_status });
          return;
        }
        setTimeout(poll, 2000);
      } catch {
        setState({ status: "error", payment_status: "error" });
      }
    };
    poll();
    return () => { stop = true; };
  }, [sessionId, clearCart]);

  return (
    <div className="max-w-md mx-auto px-4 py-16 text-center" data-testid="stripe-return-page">
      {state.status === "checking" && (
        <>
          <Loader2 className="w-12 h-12 mx-auto text-leaf animate-spin mb-3" />
          <h1 className="font-heading text-2xl mb-1">Confirming your payment...</h1>
          <p className="text-gray-500 text-sm">Please don't close this window.</p>
        </>
      )}
      {state.status === "paid" && (
        <>
          <CheckCircle2 className="w-14 h-14 mx-auto text-leaf mb-3" />
          <h1 className="font-heading text-3xl mb-2">Payment Successful!</h1>
          <p className="text-gray-600 mb-1">{state.amount && formatINR(state.amount)} paid</p>
          <p className="text-xs text-gray-500 mb-6 font-mono">Order {orderId}</p>
          <Link to={`/order/${orderId}`} className="btn-primary" data-testid="view-order-btn">View Order</Link>
        </>
      )}
      {(state.status === "expired" || state.status === "error") && (
        <>
          <XCircle className="w-14 h-14 mx-auto text-red-500 mb-3" />
          <h1 className="font-heading text-2xl mb-2">Payment {state.status}</h1>
          <p className="text-gray-500 mb-5">Your payment couldn't be completed. Please try again.</p>
          <Link to="/checkout" className="btn-primary">Back to Checkout</Link>
        </>
      )}
      {state.status === "pending" && (
        <>
          <Loader2 className="w-12 h-12 mx-auto text-yellow-500 mb-3" />
          <h1 className="font-heading text-2xl mb-2">Still processing</h1>
          <p className="text-gray-500 mb-5">We'll email you a confirmation once complete.</p>
          <Link to={`/order/${orderId}`} className="btn-outline">View Order</Link>
        </>
      )}
    </div>
  );
}
