import React, { useState } from "react";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Stethoscope, CheckCircle2 } from "lucide-react";

export default function Consultation() {
  const [form, setForm] = useState({ name: "", phone: "", email: "", concern: "", preferred_time: "Morning (9 AM - 12 PM)", notes: "" });
  const [done, setDone] = useState(false);
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/consultations", form);
      setDone(true);
      toast.success("Consultation booked!");
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed");
    } finally {
      setLoading(false);
    }
  };

  if (done) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center" data-testid="consult-success">
        <div className="w-16 h-16 mx-auto bg-leaf/10 rounded-full flex items-center justify-center mb-4">
          <CheckCircle2 className="w-9 h-9 text-leaf" />
        </div>
        <h1 className="font-heading text-3xl mb-2">Booking Confirmed</h1>
        <p className="text-gray-500">Our Ayurvedic doctor will call you at <strong>{form.phone}</strong> during your preferred slot.</p>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 py-12" data-testid="consult-page">
      <div className="grid md:grid-cols-2 gap-8 items-center">
        <div>
          <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Free of Cost</p>
          <h1 className="font-heading text-4xl mb-4 text-leaf">Consult Our Ayurvedic Doctor</h1>
          <p className="text-gray-600 mb-6">Talk to a certified BAMS doctor about your health concerns. Get a personalized remedy plan rooted in 5000-year-old Ayurvedic science.</p>
          <div className="space-y-2 text-sm">
            <div className="flex items-center gap-2"><Stethoscope className="w-4 h-4 text-leaf" /> 15-minute call</div>
            <div className="flex items-center gap-2"><Stethoscope className="w-4 h-4 text-leaf" /> Custom remedy suggestions</div>
            <div className="flex items-center gap-2"><Stethoscope className="w-4 h-4 text-leaf" /> Dosha analysis</div>
          </div>
        </div>
        <form onSubmit={submit} className="card-soft p-6 space-y-3">
          <input className="input-soft" required placeholder="Full Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="consult-name" />
          <input className="input-soft" required placeholder="Phone (10 digit)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="consult-phone" />
          <input type="email" className="input-soft" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="consult-email" />
          <input className="input-soft" required placeholder="Health Concern (e.g. Stress, Hair fall)" value={form.concern} onChange={(e) => setForm({ ...form, concern: e.target.value })} data-testid="consult-concern" />
          <select className="input-soft" value={form.preferred_time} onChange={(e) => setForm({ ...form, preferred_time: e.target.value })} data-testid="consult-time">
            <option>Morning (9 AM - 12 PM)</option>
            <option>Afternoon (12 PM - 4 PM)</option>
            <option>Evening (4 PM - 8 PM)</option>
          </select>
          <textarea rows={3} className="input-soft" placeholder="Tell us more (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="consult-notes" />
          <button disabled={loading} className="btn-primary w-full justify-center" data-testid="consult-submit">
            {loading ? "Booking..." : "Book Free Consultation"}
          </button>
        </form>
      </div>
    </div>
  );
}
