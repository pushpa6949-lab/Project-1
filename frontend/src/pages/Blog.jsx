import React from "react";
import { Link, useParams } from "react-router-dom";
import useSWR from "swr";
import ReactMarkdown from "react-markdown";
import { ArrowLeft, Calendar, Tag } from "lucide-react";
import { api } from "@/lib/api";

const fetcher = (url) => api.get(url).then((r) => r.data);

export function BlogList() {
  const { data: posts } = useSWR("/blog/posts", fetcher);
  return (
    <div className="max-w-6xl mx-auto px-4 py-10" data-testid="blog-list-page">
      <div className="mb-8 text-center">
        <p className="text-bark text-xs uppercase tracking-[0.25em] mb-2">Knowledge</p>
        <h1 className="font-heading text-3xl sm:text-4xl mb-2">Ayurveda Journal</h1>
        <p className="text-gray-600 max-w-xl mx-auto text-sm">Wisdom from 5000 years of holistic healing, translated for modern life.</p>
      </div>
      <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
        {(posts || []).map((p) => (
          <Link key={p.id} to={`/blog/${p.slug}`} className="card-soft overflow-hidden group" data-testid={`blog-card-${p.slug}`}>
            <div className="aspect-[16/10] overflow-hidden">
              <img src={p.cover_image} alt={p.title} className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
            </div>
            <div className="p-5">
              <div className="flex flex-wrap gap-1.5 mb-2">
                {(p.tags || []).slice(0, 2).map((t) => (
                  <span key={t} className="text-[10px] uppercase tracking-wider bg-cream px-2 py-0.5 rounded-full text-bark">{t}</span>
                ))}
              </div>
              <h2 className="font-heading text-xl leading-tight mb-2 line-clamp-2">{p.title}</h2>
              <p className="text-sm text-gray-600 line-clamp-2">{p.excerpt}</p>
              <div className="text-xs text-gray-400 mt-3 flex items-center gap-1.5">
                <Calendar className="w-3 h-3" />
                {new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
              </div>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function BlogPost() {
  const { slug } = useParams();
  const { data: p, error } = useSWR(`/blog/posts/${slug}`, fetcher);

  if (error) return <div className="text-center py-20" data-testid="blog-not-found">Post not found. <Link to="/blog" className="text-leaf underline">Back to blog</Link></div>;
  if (!p) return <div className="text-center py-20 text-gray-500" data-testid="blog-loading">Loading...</div>;

  return (
    <article className="max-w-3xl mx-auto px-4 py-10" data-testid="blog-post-page">
      <Link to="/blog" className="text-sm text-leaf hover:underline flex items-center gap-1 mb-6"><ArrowLeft className="w-4 h-4" /> All articles</Link>
      <div className="flex flex-wrap gap-1.5 mb-3">
        {(p.tags || []).map((t) => (
          <span key={t} className="text-[10px] uppercase tracking-wider bg-cream px-2 py-0.5 rounded-full text-bark flex items-center gap-1">
            <Tag className="w-2.5 h-2.5" /> {t}
          </span>
        ))}
      </div>
      <h1 className="font-heading text-3xl sm:text-4xl mb-3 leading-tight" data-testid="blog-title">{p.title}</h1>
      <p className="text-xs text-gray-400 mb-6 flex items-center gap-1.5">
        <Calendar className="w-3 h-3" />
        {new Date(p.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" })}
      </p>
      <img src={p.cover_image} alt={p.title} className="w-full rounded-2xl mb-8 aspect-[16/9] object-cover" />
      <div className="prose-content space-y-4 text-gray-700 leading-relaxed" data-testid="blog-body">
        {p.body.split("\n\n").map((para, i) => {
          if (para.startsWith("## ")) {
            return <h2 key={i} className="font-heading text-2xl mt-6 mb-2 text-leaf">{para.replace("## ", "")}</h2>;
          }
          if (para.startsWith("- ")) {
            const items = para.split("\n").map((l) => l.replace(/^- /, ""));
            return <ul key={i} className="list-disc pl-5 space-y-1">{items.map((it, j) => <li key={j}>{renderBold(it)}</li>)}</ul>;
          }
          return <p key={i}>{renderBold(para)}</p>;
        })}
      </div>
    </article>
  );
}

function renderBold(text) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}
