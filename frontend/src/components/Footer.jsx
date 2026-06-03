import React from "react";
import { Leaf, Phone, Mail, MapPin } from "lucide-react";

export default function Footer() {
  return (
    <footer className="mt-20 bg-cream border-t border-soft" data-testid="footer">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid md:grid-cols-4 gap-10">
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-8 h-8 rounded-full bg-leaf flex items-center justify-center">
              <Leaf className="w-4 h-4 text-white" />
            </div>
            <span className="font-heading text-xl text-leaf">Ayur Vriksh</span>
          </div>
          <p className="text-sm text-gray-600 leading-relaxed">
            Authentic Ayurvedic remedies, rooted in 5000 years of tradition. Pure, certified, and crafted for modern lives.
          </p>
        </div>
        <div>
          <h4 className="font-heading text-lg mb-3">Shop</h4>
          <ul className="space-y-2 text-sm text-gray-600">
            <li>Immunity</li><li>Digestion</li><li>Hair Care</li><li>Skin Care</li>
          </ul>
        </div>
        <div>
          <h4 className="font-heading text-lg mb-3">Trust</h4>
          <ul className="space-y-2 text-sm text-gray-600">
            <li>100% Natural Herbs</li><li>AYUSH Certified</li><li>Cruelty-Free</li><li>Made in India</li>
          </ul>
        </div>
        <div>
          <h4 className="font-heading text-lg mb-3">Contact</h4>
          <ul className="space-y-2 text-sm text-gray-600">
            <li className="flex items-center gap-2"><Phone className="w-4 h-4" /> +91 98765-43210</li>
            <li className="flex items-center gap-2"><Mail className="w-4 h-4" /> care@ayurvriksh.com</li>
            <li className="flex items-center gap-2"><MapPin className="w-4 h-4" /> Rishikesh, India</li>
          </ul>
        </div>
      </div>
      <div className="border-t border-soft py-5 text-center text-xs text-gray-500">
        © {new Date().getFullYear()} Ayur Vriksh — All rights reserved. <span className="text-bark">Demo mode</span>
      </div>
    </footer>
  );
}
