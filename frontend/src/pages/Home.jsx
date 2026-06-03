import React from "react";
import { Link } from "react-router-dom";
import useSWR from "swr";
import { ArrowRight, Star } from "lucide-react";
import { api, formatINR } from "@/lib/api";
import TrustBadges from "@/components/TrustBadges";
import WishlistButton from "@/components/WishlistButton";

const fetcher = (url) => api.get(url).then((r) => r.data);

function ProductCard({ p }) {
  return (
    <Link to={`/product/${p.slug}`} className="card-soft overflow-hidden block relative" data-testid={`product-card-${p.slug}`}>
      <div className="absolute top-2 right-2 z-10">
        <WishlistButton product={p} size={16} />
      </div>
      <div className="aspect-square overflow-hidden bg-cream">
        <img src={p.image} alt={p.name} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 hover:scale-105" />
      </div>
      <div className="p-4">
        <div className="flex items-center gap-1 text-xs text-bark mb-1">
          <Star className="w-3 h-3 fill-current" /> {p.rating} <span className="text-gray-400">({p.reviews_count})</span>
        </div>
        <h3 className="font-heading text-base leading-snug mb-1 line-clamp-2">{p.name}</h3>
        <div className="flex items-baseline gap-2">
          <span className="font-medium text-leaf">{formatINR(p.price)}</span>
          {p.mrp > p.price && <span className="text-xs text-gray-400 line-through">{formatINR(p.mrp)}</span>}
        </div>
      </div>
    </Link>
  );
}

export default function Home() {
  const { data: products } = useSWR("/products?featured=true", fetcher);
  const { data: cats } = useSWR("/categories", fetcher);

  return (
    <div data-testid="home-page">
      {/* Hero */}
      <section className="relative overflow-hidden bg-cream">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 md:py-24 grid md:grid-cols-2 gap-10 items-center">
          <div>
            <p className="text-bark text-xs uppercase tracking-[0.25em] mb-4 fade-up">Rooted in tradition · Crafted for today</p>
            <h1 className="font-heading text-4xl sm:text-5xl lg:text-6xl leading-[1.05] text-gray-900 mb-5 fade-up-delay-1">
              Ancient herbs, <br />
              <span className="text-leaf italic">modern wellness.</span>
            </h1>
            <p className="text-gray-600 mb-8 max-w-md text-lg fade-up-delay-2">
              Pure, AYUSH-certified Ayurvedic remedies — from Ashwagandha to Triphala — delivered to your door.
            </p>
            <div className="flex flex-wrap gap-3 fade-up-delay-3">
              <Link to="/products" className="btn-primary" data-testid="hero-shop-btn">
                Shop Remedies <ArrowRight className="w-4 h-4" />
              </Link>
              <Link to="/consultation" className="btn-outline" data-testid="hero-consult-btn">
                Free Doctor Consult
              </Link>
            </div>
          </div>
          <div className="relative fade-up-delay-2">
            <div className="absolute -top-6 -left-6 w-48 h-48 bg-leaf/10 rounded-full blur-3xl" />
            <img
              src="https://images.pexels.com/photos/6978215/pexels-photo-6978215.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940"
              alt="Ayurvedic herbs flatlay"
              className="rounded-2xl shadow-2xl w-full aspect-[4/3] object-cover relative"
            />
          </div>
        </div>
      </section>

      <TrustBadges />

      {/* Shop by Health Concern */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16" data-testid="health-concerns-section">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">By Need</p>
            <h2 className="font-heading text-3xl sm:text-4xl">Shop by Health Concern</h2>
          </div>
          <Link to="/products" className="text-sm text-leaf hover:underline hidden sm:inline" data-testid="view-all-concerns">View all →</Link>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
          {(cats?.health_concerns || []).map((c) => (
            <Link key={c.key} to={`/products?concern=${c.key}`} className="card-soft overflow-hidden group" data-testid={`concern-${c.key}`}>
              <div className="aspect-square overflow-hidden">
                <img src={c.image} alt={c.label} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110" />
              </div>
              <div className="p-3 text-center">
                <span className="font-medium text-sm">{c.label}</span>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Shop by Dosha */}
      <section className="bg-cream" data-testid="doshas-section">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center mb-10">
            <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Know Your Body Type</p>
            <h2 className="font-heading text-3xl sm:text-4xl">Shop by Dosha</h2>
            <p className="text-gray-600 max-w-xl mx-auto mt-3 text-sm">Discover remedies tailored to your unique constitution.</p>
          </div>
          <div className="grid md:grid-cols-3 gap-6">
            {(cats?.doshas || []).map((d) => (
              <Link key={d.key} to={`/products?dosha=${d.key}`} className="card-soft overflow-hidden group relative" data-testid={`dosha-${d.key}`}>
                <div className="aspect-[4/3] overflow-hidden">
                  <img src={d.image} alt={d.label} loading="lazy" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                </div>
                <div className="p-5">
                  <h3 className="font-heading text-2xl text-leaf mb-2">{d.label}</h3>
                  <p className="text-sm text-gray-600">{d.desc}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Products */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16" data-testid="featured-section">
        <div className="flex items-end justify-between mb-8">
          <div>
            <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Bestsellers</p>
            <h2 className="font-heading text-3xl sm:text-4xl">Trusted Remedies</h2>
          </div>
          <Link to="/products" className="text-sm text-leaf hover:underline hidden sm:inline">View all →</Link>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
          {(products || []).map((p) => <ProductCard key={p.id} p={p} />)}
        </div>
      </section>

      {/* Consultation CTA */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-20">
        <div className="card-soft overflow-hidden grid md:grid-cols-2 items-center" data-testid="consult-cta">
          <img src="https://images.pexels.com/photos/7578798/pexels-photo-7578798.jpeg?auto=compress&cs=tinysrgb&dpr=2&h=650&w=940" alt="Doctor consultation" className="w-full h-full object-cover aspect-[4/3] md:aspect-auto" />
          <div className="p-8 md:p-12">
            <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Personalized</p>
            <h2 className="font-heading text-3xl mb-3">Talk to an Ayurvedic Doctor — Free</h2>
            <p className="text-gray-600 mb-6">Get a custom remedy plan based on your dosha, lifestyle, and concerns.</p>
            <Link to="/consultation" className="btn-primary" data-testid="cta-consult-btn">Book Free Consultation</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
