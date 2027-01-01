"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { addTestimonial, cutTestimonial, discardTestimonial, publishTestimonial, retryTestimonial, stopTestimonial } from "./actions";

export type Upload = { id: string; status: string; name: string | null; title: string | null; thumb_url: string | null; error: string | null; created_at: string; claimed_at: string | null; start_s: number | null; end_s: number | null; sent_at: string | null };
const mmss = (s: number | null) => { const t = Math.floor(Number(s ?? 0)); return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`; };
type R = { ok?: boolean; error?: string };

export function Uploader({ items }: { items: Upload[] }) {
  const [link, setLink] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const working = items.some((i) => i.status === "analizando" || i.status === "subiendo");
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => router.refresh(), 8000);
    return () => clearInterval(t);
  }, [working, router]);

  return (
    <section className="card p-5 sm:p-6 space-y-5">
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await addTestimonial(link);
          setMsg(r.error ?? null);
          if (r.ok) { setLink(""); router.refresh(); }
        });
      }}>
        <label htmlFor="fathom" className="block font-semibold text-[19px] tracking-[-0.02em]">Subir un testimonio</label>
        <div className="flex flex-col sm:flex-row gap-2">
          <input id="fathom" required inputMode="url" autoComplete="off" value={link} onChange={(e) => setLink(e.target.value)} className="input min-h-11 flex-1" placeholder="https://fathom.video/share/…" />
          <button disabled={pending} className="btn btn-brand min-h-11">Subir</button>
        </div>
        {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
      </form>
      {items.map((i) => <Item key={`${i.id}-${i.status}`} i={i} />)}
    </section>
  );
}

function Item({ i }: { i: Upload }) {
  const [f, setF] = useState({ name: i.name ?? "", title: i.title ?? "", youtube: "" });
  const [cut, setCut] = useState({ from: mmss(i.start_s), to: mmss(i.end_s) });
  const cutSaved = cut.from === mmss(i.start_s) && cut.to === mmss(i.end_s);
  const [msg, setMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState(0);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<R>) => start(async () => { const r = await fn(); setMsg(r.error ?? null); if (r.ok) router.refresh(); });
  const quitar = <button type="button" disabled={pending} onClick={() => run(() => discardTestimonial(i.id))} className="btn btn-ghost min-h-11">Quitar</button>;
  const repetir = <button type="button" disabled={pending} onClick={() => run(() => retryTestimonial(i.id))} className="btn btn-ghost min-h-11">Volver a analizar</button>;
  const box = "border-t border-line pt-5 space-y-4";

  if (i.status === "analizando") return (
    <div className={box}>
      <p className="text-ink-muted" role="status">Claude está viendo el vídeo. Tarda unos minutos y puedes cerrar la página.</p>
      <div className="flex flex-wrap gap-2">{repetir}{quitar}</div>
    </div>
  );
  if (i.status === "subiendo") return (
    <div className={box}>
      <p className="text-ink-muted" role="status">Subiendo a YouTube a {i.name}. Tarda unos minutos y puedes cerrar la página: cuando acabe, sale solo aquí, en la VSL y en las landings.</p>
      {i.sent_at && now - +new Date(i.sent_at) > 15 * 60_000 && <div className="space-y-2"><p className="text-red-700">Está tardando demasiado. Antes de repetir, mira en YouTube que no esté ya subido.</p><button type="button" disabled={pending} onClick={() => run(() => stopTestimonial(i.id))} className="btn btn-ghost min-h-11">Volver a revisar</button></div>}
      {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </div>
  );
  if (i.status === "error") return (
    <div className={box}>
      <p className="text-red-700">No ha salido: {i.error}</p>
      <div className="flex flex-wrap gap-2">{repetir}{quitar}</div>
      {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </div>
  );
  const yt = `${f.name.trim()} - ${f.title.trim().replace(/ €/g, "€").replace(/\.$/, "")}.`;
  return (
    <form className={box} onSubmit={(e) => { e.preventDefault(); run(() => publishTestimonial(i.id, f)); }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {i.thumb_url && <img src={i.thumb_url} alt={`Miniatura de ${f.name}`} className="w-full rounded-[14px] aspect-video object-cover" />}
      <div className="grid sm:grid-cols-[1fr_2fr] gap-3">
        <label className="space-y-1"><span className="text-sm text-ink-muted">Nombre</span><input required className="input min-h-11" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="space-y-1"><span className="text-sm text-ink-muted">Título</span><input required className="input min-h-11" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></label>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1 w-24"><span className="text-sm text-ink-muted">Empieza</span><input className="input min-h-11" value={cut.from} onChange={(e) => setCut({ ...cut, from: e.target.value })} /></label>
        <label className="space-y-1 w-24"><span className="text-sm text-ink-muted">Acaba</span><input className="input min-h-11" value={cut.to} onChange={(e) => setCut({ ...cut, to: e.target.value })} /></label>
        {!cutSaved && <button type="button" disabled={pending} onClick={() => run(() => cutTestimonial(i.id, cut.from, cut.to))} className="btn btn-dark min-h-11">Guardar corte</button>}
      </div>
      {i.error && <p className="text-sm text-red-700">{i.error}</p>}
      <details className="text-[15px]">
        <summary className="cursor-pointer text-ink-muted min-h-11 flex items-center">Subirlo a mano</summary>
        <div className="space-y-4 pt-2">
      <div className="flex flex-wrap gap-2">
        <a className={`btn btn-ghost min-h-11 ${cutSaved ? "" : "pointer-events-none opacity-40"}`} aria-disabled={!cutSaved} href={`https://panel.trudsales.com/api/testimonios/video?id=${i.id}`}>Descargar vídeo recortado</a>
        {i.thumb_url && <a className="btn btn-ghost min-h-11" href={`${i.thumb_url}&download=miniatura.png`}>Descargar miniatura</a>}
        <button type="button" className="btn btn-ghost min-h-11" onClick={async () => { await navigator.clipboard.writeText(yt); setCopied(true); }}>{copied ? "Título copiado" : "Copiar título de YouTube"}</button>
      </div>
      <label className="block space-y-1"><span className="text-sm text-ink-muted">Enlace del vídeo en YouTube</span><input inputMode="url" className="input min-h-11" value={f.youtube} onChange={(e) => setF({ ...f, youtube: e.target.value })} placeholder="https://youtu.be/…" /></label>
        </div>
      </details>
      <div className="flex flex-wrap gap-2"><button disabled={pending || !cutSaved} className="btn btn-brand min-h-11">{f.youtube.trim() ? "Publicar" : "Subir a YouTube y publicar"}</button>{repetir}{quitar}</div>
      {msg && <p role="alert" className="text-sm text-red-700">{msg}</p>}
    </form>
  );
}
