"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Send } from "lucide-react";
import type { PayLink } from "@/lib/referidos";
import { answerReferral, markReady, registerReferral } from "./actions";

export function ShareLink({ url, light = false, onUse }: { url: string; light?: boolean; onUse?: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Estoy formándome en ventas con Javi Marco y me he acordado de ti. Mira este vídeo y, si te encaja, reserva ahí mismo una llamada con su equipo: ${url}`;
  async function copy() {
    onUse?.();
    try { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch {}
  }
  return (
    <div className="space-y-3">
      <p className={`rounded-[14px] ${light ? "bg-bg-badge" : "bg-white/10"} px-4 py-3 text-[15px] break-all select-all`}>{url.replace("https://", "")}</p>
      <div className="flex flex-wrap gap-2">
        <a href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer" onClick={onUse} className={`btn font-semibold ${light ? "btn-brand flex-1 justify-center whitespace-nowrap" : "bg-accent text-on-accent"}`}><Send size={16} /> Enviar por WhatsApp</a>
        <button type="button" onClick={copy} className={`btn whitespace-nowrap ${light ? "btn-ghost flex-1 justify-center" : "bg-white/10 text-white"}`} aria-live="polite">{copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : light ? "Copiar" : "Copiar enlace"}</button>
      </div>
    </div>
  );
}

const MODES = [
  { v: "agenda", t: "Lo cierra el equipo", d: "Le mandas tu enlace y nosotros hacemos la llamada.", p: "10 %" },
  { v: "cierre", t: "Lo cierro yo", d: "Ona lo acepta y te salen los enlaces de pago.", p: "20 %" },
];

export function ReferralForm({ fixed, onDone }: { fixed?: "agenda" | "cierre"; onDone?: () => void } = {}) {
  const [mode, setMode] = useState<string>(fixed ?? "agenda");
  const [res, setRes] = useState<{ ok?: boolean; error?: string } | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const f = new FormData(form);
        start(async () => {
          const r = await registerReferral(String(f.get("name")), String(f.get("phone")), mode);
          setRes(r);
          if (r.ok) { form.reset(); onDone?.(); router.refresh(); }
        });
      }}
    >
      {!fixed && <fieldset className="grid sm:grid-cols-2 gap-3">
        <legend className="sr-only">Quién cierra la venta</legend>
        {MODES.map((m) => (
          <label key={m.v} className={`cursor-pointer rounded-[16px] border p-4 flex items-start justify-between gap-3 transition-colors focus-within:ring-2 focus-within:ring-brand ${mode === m.v ? "border-brand bg-brand-soft" : "border-line hover:border-brand"}`}>
            <input type="radio" name="mode" value={m.v} checked={mode === m.v} onChange={() => setMode(m.v)} className="sr-only" />
            <span>
              <span className="block font-semibold">{m.t}</span>
              <span className="block text-sm text-ink-muted">{m.d}</span>
            </span>
            <span className="font-semibold text-brand whitespace-nowrap">{m.p}</span>
          </label>
        ))}
      </fieldset>}
      <div className="grid sm:grid-cols-2 gap-3">
        <label className="block space-y-1.5"><span className="text-sm font-medium">Nombre</span><input name="name" className="input" required minLength={2} maxLength={80} autoComplete="off" /></label>
        <label className="block space-y-1.5"><span className="text-sm font-medium">Teléfono</span><input name="phone" type="tel" className="input" required maxLength={30} autoComplete="off" /></label>
      </div>
      <p className="text-sm text-ink-muted">Dile antes que nos vas a pasar su teléfono.</p>
      <div className="flex flex-wrap items-center gap-3" aria-live="polite">
        <button className="btn btn-brand" disabled={pending}>{pending ? "Enviando…" : mode === "cierre" ? "Pedir enlaces de pago" : "Apuntar"}</button>
        {res?.error && <span className="text-sm text-red-700">{res.error}</span>}
        {res?.ok && <span className="text-sm text-brand">{mode === "agenda" ? "Apuntado a tu nombre. Ahora mándale tu enlace." : "Enviado a Ona. Te avisamos en la campana cuando lo acepte."}</span>}
      </div>
    </form>
  );
}

/** Enlaces de pago, visibles solo cuando Ona ha aceptado. */
export function PayLinks({ name, links }: { name: string; links: PayLink[] }) {
  const [copied, setCopied] = useState("");
  if (!links.length) return <p className="w-full text-sm text-ink-muted">Aceptado. Escríbele a Ona para que te pase el enlace de pago.</p>;
  return (
    <div className="w-full rounded-[16px] bg-bg-badge/60 p-4 space-y-1">
      <p className="text-sm text-ink-muted">Enlaces de pago para {name}</p>
      <ul className="divide-y divide-line">
        {links.map((l) => (
          <li key={l.id} className="py-2 flex items-center justify-between gap-3">
            <span className="font-medium">{l.label}</span>
            <button type="button" className="btn btn-dark !py-2 !px-4 whitespace-nowrap" onClick={async () => { try { await navigator.clipboard.writeText(l.url); setCopied(l.id); setTimeout(() => setCopied(""), 2000); } catch {} }}>
              {copied === l.id ? <Check size={15} /> : <Copy size={15} />} {copied === l.id ? "Copiado" : "Copiar"}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Lo que el alumno nos cuenta de un referido que cierra él. */
export function FollowUp({ id, ask }: { id: string; ask: boolean }) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ error?: string }>) => start(async () => { const r = await fn(); setErr(r.error ?? ""); if (!r.error) router.refresh(); });
  return (
    <div className="w-full flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} className="btn btn-brand !py-2" onClick={() => run(() => markReady(id))}>Ya ha pagado</button>
      {ask && <button type="button" disabled={pending} className="btn btn-ghost !py-2" onClick={() => run(() => answerReferral(id, "sigo"))}>Sigo con ello</button>}
      <button type="button" disabled={pending} className="btn btn-ghost !py-2" onClick={() => { if (confirm("Le llamará el equipo y tu comisión pasa del 20 % al 10 %. ¿Seguimos?")) run(() => answerReferral(id, "equipo")); }}>Que le llame el equipo (10 %)</button>
      {err && <span className="text-sm text-red-700">{err}</span>}
    </div>
  );
}
