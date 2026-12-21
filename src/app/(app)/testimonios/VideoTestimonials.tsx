"use client";

import { useState } from "react";

export type VideoTestimonial = { id: string; name: string | null; title: string; youtube_id: string; duration: string | null };

export function VideoTestimonials({ items }: { items: VideoTestimonial[] }) {
  const [playing, setPlaying] = useState<string | null>(null);
  if (items.length === 0) return null;

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {items.map((v) => (
        <article key={v.id} className="card overflow-hidden">
          <div className="relative aspect-video bg-black">
            {playing === v.id ? (
              <iframe
                src={`https://www.youtube-nocookie.com/embed/${v.youtube_id}?rel=0&autoplay=1`}
                title={v.title}
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                className="absolute inset-0 h-full w-full"
              />
            ) : (
              <button type="button" onClick={() => setPlaying(v.id)} className="group absolute inset-0 h-full w-full" aria-label={`Ver testimonio: ${v.title}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                <span className="absolute inset-0 grid place-items-center">
                  <span className="grid h-14 w-14 place-items-center rounded-full bg-white/90 shadow-lg transition-transform group-hover:scale-105">
                    <svg viewBox="0 0 24 24" className="ml-1 h-6 w-6 fill-black"><path d="M8 5v14l11-7z" /></svg>
                  </span>
                </span>
                {v.duration && <span className="absolute bottom-2 right-2 rounded-md bg-black/75 px-1.5 py-0.5 text-xs font-medium text-white">{v.duration}</span>}
              </button>
            )}
          </div>
          <div className="p-4">
            {v.name && <p className="font-medium">{v.name}</p>}
            <p className={v.name ? "text-sm text-ink-muted" : "font-medium"}>{v.title}</p>
          </div>
        </article>
      ))}
    </div>
  );
}
