"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Send } from "lucide-react";
import { markReady, registerReferral } from "./actions";

export function ShareLink({ url, light = false, onUse }: { url: string; light?: boolean; onUse?: () => void }) {
  const [copied, setCopied] = useState(false);
  const text = `Estoy formándome en ventas con Javi Marco y me he acordado de ti. Si quieres ver si te encaja, reserva aquí una llamada con su equipo: ${url}`;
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
  { v: "cierre", t: "Lo cierro yo", d: "Haces tú la venta y nos avisas para cobrar.", p: "20 %" },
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
        <button className="btn btn-brand" disabled={pending}>{pending ? "Guardando…" : "Apuntar"}</button>
        {res?.error && <span className="text-sm text-red-700">{res.error}</span>}
        {res?.ok && <span className="text-sm text-brand">Apuntado a tu nombre.{mode === "agenda" ? " Ahora mándale tu enlace." : ""}</span>}
      </div>
    </form>
  );
}

export function ReadyButton({ id }: { id: string }) {
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button type="button" disabled={pending} className="btn btn-ghost !py-2" onClick={() => start(async () => { const r = await markReady(id); if (r.error) setErr(r.error); else router.refresh(); })}>
        {pending ? "Avisando…" : "Ha dicho que sí"}
      </button>
      {err && <span className="text-sm text-red-700">{err}</span>}
    </span>
  );
}
