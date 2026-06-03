import React from "react";
import { ShieldCheck, Leaf, HeartHandshake, Sparkles } from "lucide-react";

const BADGES = [
  { icon: Leaf, label: "100% Natural", desc: "Pure plant-based" },
  { icon: ShieldCheck, label: "AYUSH Certified", desc: "Govt. approved" },
  { icon: HeartHandshake, label: "No Side Effects", desc: "Safe for daily use" },
  { icon: Sparkles, label: "Cruelty-Free", desc: "No animal testing" },
];

export default function TrustBadges() {
  return (
    <section className="bg-cream border-y border-soft" data-testid="trust-badges">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-2 md:grid-cols-4 gap-6">
        {BADGES.map(({ icon: Icon, label, desc }) => (
          <div key={label} className="flex items-center gap-3" data-testid={`trust-badge-${label.toLowerCase().replace(/\s+/g, "-")}`}>
            <div className="w-11 h-11 rounded-full bg-white border border-soft flex items-center justify-center shrink-0">
              <Icon className="w-5 h-5 text-leaf" />
            </div>
            <div>
              <div className="font-medium text-sm">{label}</div>
              <div className="text-xs text-gray-500">{desc}</div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
