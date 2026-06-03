import React, { useState } from "react";
import { Stethoscope, X } from "lucide-react";
import { api } from "@/lib/api";
import { toast } from "sonner";

export default function DoctorFAB() {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: "", phone: "", email: "", concern: "", preferred_time: "Morning", notes: "" });
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await api.post("/consultations", form);
      toast.success("Booked! Our Ayurvedic doctor will call you shortly.");
      setOpen(false);
      setForm({ name: "", phone: "", email: "", concern: "", preferred_time: "Morning", notes: "" });
    } catch (err) {
      toast.error(err?.response?.data?.detail || "Failed. Try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        data-testid="doctor-fab-btn"
        onClick={() => setOpen(true)}
        className="fixed bottom-24 right-6 z-[9999] btn-primary shadow-2xl float-anim !pl-4 !pr-5"
        title="Consult an Ayurvedic Doctor"
      >
        <Stethoscope className="w-5 h-5" />
        <span className="hidden sm:inline">Consult Doctor</span>
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4 fade-up" data-testid="doctor-modal">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-start mb-4">
              <div>
                <h3 className="font-heading text-2xl text-leaf">Free Consultation</h3>
                <p className="text-sm text-gray-500">Talk to a certified Ayurvedic doctor</p>
              </div>
              <button onClick={() => setOpen(false)} className="p-1 hover:bg-gray-100 rounded-full" data-testid="doctor-modal-close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={submit} className="space-y-3">
              <input className="input-soft" placeholder="Full Name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} data-testid="doctor-name-input" />
              <input className="input-soft" placeholder="Phone (10 digit)" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} data-testid="doctor-phone-input" />
              <input type="email" className="input-soft" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} data-testid="doctor-email-input" />
              <input className="input-soft" placeholder="Health Concern (e.g. Sleep, Digestion)" required value={form.concern} onChange={(e) => setForm({ ...form, concern: e.target.value })} data-testid="doctor-concern-input" />
              <select className="input-soft" value={form.preferred_time} onChange={(e) => setForm({ ...form, preferred_time: e.target.value })} data-testid="doctor-time-select">
                <option>Morning (9 AM - 12 PM)</option>
                <option>Afternoon (12 PM - 4 PM)</option>
                <option>Evening (4 PM - 8 PM)</option>
              </select>
              <textarea className="input-soft" rows={3} placeholder="Brief about your concern (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} data-testid="doctor-notes-input" />
              <button type="submit" disabled={loading} className="btn-primary w-full justify-center" data-testid="doctor-submit-btn">
                {loading ? "Booking..." : "Book Consultation"}
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
