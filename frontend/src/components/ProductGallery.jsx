import React, { useState } from "react";
import { X, ZoomIn } from "lucide-react";

export default function ProductGallery({ images = [], name = "" }) {
  const valid = images.filter(Boolean);
  const [active, setActive] = useState(0);
  const [zoom, setZoom] = useState(false);

  if (valid.length === 0) return null;

  return (
    <div className="space-y-3" data-testid="product-gallery">
      <button
        type="button"
        onClick={() => setZoom(true)}
        className="block w-full card-soft overflow-hidden relative group"
        data-testid="gallery-main-image"
      >
        <img src={valid[active]} alt={name} className="w-full aspect-square object-cover" />
        <span className="absolute top-3 right-3 bg-white/90 backdrop-blur p-2 rounded-full opacity-0 group-hover:opacity-100 transition-opacity">
          <ZoomIn className="w-4 h-4" />
        </span>
      </button>

      {valid.length > 1 && (
        <div className="grid grid-cols-4 gap-2" data-testid="gallery-thumbnails">
          {valid.map((src, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setActive(i)}
              className={`overflow-hidden rounded-xl border-2 transition-colors aspect-square ${
                i === active ? "border-leaf" : "border-transparent hover:border-soft"
              }`}
              data-testid={`gallery-thumb-${i}`}
            >
              <img src={src} alt={`${name} ${i + 1}`} className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {zoom && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out"
          onClick={() => setZoom(false)}
          data-testid="gallery-zoom-modal"
        >
          <button
            type="button"
            className="absolute top-4 right-4 text-white p-2 hover:bg-white/10 rounded-full"
            onClick={(e) => { e.stopPropagation(); setZoom(false); }}
            data-testid="gallery-zoom-close"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={valid[active]}
            alt={name}
            className="max-w-full max-h-full object-contain"
            onClick={(e) => e.stopPropagation()}
          />
          {valid.length > 1 && (
            <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex gap-2">
              {valid.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={(e) => { e.stopPropagation(); setActive(i); }}
                  className={`w-2.5 h-2.5 rounded-full ${i === active ? "bg-white" : "bg-white/40"}`}
                />
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
