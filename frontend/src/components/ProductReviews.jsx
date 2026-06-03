import React, { useState } from "react";
import useSWR, { mutate } from "swr";
import { Star } from "lucide-react";
import { api, errMsg } from "@/lib/api";
import { useApp } from "@/context/AppContext";
import { toast } from "sonner";

const fetcher = (url) => api.get(url).then((r) => r.data);

function Stars({ value, size = 14, onSelect }) {
  return (
    <div className="flex items-center gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type={onSelect ? "button" : undefined}
          onClick={onSelect ? () => onSelect(n) : undefined}
          disabled={!onSelect}
          className={onSelect ? "transition-transform hover:scale-110" : ""}
          data-testid={onSelect ? `review-star-${n}` : undefined}
        >
          <Star
            className={n <= value ? "text-bark fill-bark" : "text-gray-300"}
            style={{ width: size, height: size }}
          />
        </button>
      ))}
    </div>
  );
}

export default function ProductReviews({ productId }) {
  const { user } = useApp();
  const { data: reviews } = useSWR(`/products/${productId}/reviews`, fetcher);
  const [form, setForm] = useState({ rating: 5, title: "", body: "" });
  const [submitting, setSubmitting] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!user) { toast.error("Please log in to write a review"); return; }
    if (!form.body.trim()) { toast.error("Please write your review"); return; }
    setSubmitting(true);
    try {
      await api.post(`/products/${productId}/reviews`, form);
      toast.success("Review submitted, thank you!");
      setForm({ rating: 5, title: "", body: "" });
      mutate(`/products/${productId}/reviews`);
    } catch (err) {
      toast.error(errMsg(err, "Failed to submit"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="mt-10" data-testid="reviews-section">
      <h2 className="font-heading text-2xl mb-5">Customer Reviews</h2>

      <form onSubmit={submit} className="card-soft p-5 mb-6 space-y-3" data-testid="review-form">
        <div className="flex items-center gap-3">
          <span className="text-sm">Your rating:</span>
          <Stars value={form.rating} size={22} onSelect={(n) => setForm({ ...form, rating: n })} />
        </div>
        <input
          className="input-soft"
          placeholder="Review title (optional)"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          data-testid="review-title-input"
        />
        <textarea
          className="input-soft"
          rows={3}
          placeholder={user ? "Share your experience with this product..." : "Please log in to write a review"}
          value={form.body}
          onChange={(e) => setForm({ ...form, body: e.target.value })}
          disabled={!user}
          data-testid="review-body-input"
        />
        <button type="submit" disabled={submitting || !user} className="btn-primary" data-testid="review-submit-btn">
          {submitting ? "Submitting..." : "Post Review"}
        </button>
      </form>

      <div className="space-y-3" data-testid="reviews-list">
        {(reviews || []).length === 0 && (
          <p className="text-sm text-gray-500" data-testid="reviews-empty">No reviews yet. Be the first!</p>
        )}
        {(reviews || []).map((r) => (
          <div key={r.id} className="card-soft p-4" data-testid={`review-item-${r.id}`}>
            <div className="flex items-center justify-between mb-1">
              <div className="flex items-center gap-2">
                <Stars value={r.rating} />
                <span className="font-medium text-sm">{r.user_name}</span>
              </div>
              <span className="text-xs text-gray-400">
                {new Date(r.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
              </span>
            </div>
            {r.title && <div className="font-medium text-sm mb-1">{r.title}</div>}
            <p className="text-sm text-gray-700 whitespace-pre-line">{r.body}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
