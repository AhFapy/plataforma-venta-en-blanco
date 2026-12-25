"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, Copy, Send } from "lucide-react";
import type { ReferralInfo } from "@/lib/referidos";
import { answerReferral, markReady, registerReferral, requestSeller } from "./actions";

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
  { v: "cierre", t: "Lo cierro yo", d: "Haces tú la venta con nuestro enlace de pago.", p: "20 %" },
];

export function ReferralForm({ fixed, initial = "agenda", onDone }: { fixed?: "agenda" | "cierre"; initial?: "agenda" | "cierre"; onDone?: () => void } = {}) {
  const [mode, setMode] = useState<string>(fixed ?? initial);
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
        <button className="btn btn-brand" disabled={pending}>{pending ? "Enviando…" : "Apuntar"}</button>
        {res?.error && <span className="text-sm text-red-700">{res.error}</span>}
        {res?.ok && <span className="text-sm text-brand">{mode === "agenda" ? "Apuntado a tu nombre. Ahora mándale tu enlace." : "Apuntado a tu nombre. Cuando pague, avísanos en Referidos."}</span>}
      </div>
    </form>
  );
}

/** El enlace de pago único es el que se puede financiar con SeQura en el checkout. */
const isFull = (l: { label: string }) => /^pago completo/i.test(l.label);

/** Cerrar uno mismo al 20 %: pedir acceso, esperar a Ona o ver los enlaces de pago. */
export function SellerBox({ seller, note, links, onUse }: Pick<ReferralInfo, "seller" | "note" | "links"> & { onUse?: () => void }) {
  const [copied, setCopied] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();

  if (seller === "aceptado") {
    if (!links.length) return <p className="text-ink-muted">Estás admitido. Escríbele a Ona para que te pase el enlace de pago.</p>;
    const full = links.some(isFull);
    return (
      <div className="space-y-4">
      <ul className="rounded-[16px] bg-bg-badge/60 px-4 py-2 divide-y divide-line">
        {links.map((l) => (
          <li key={l.id} className="py-2 flex items-center justify-between gap-3">
            <span className="min-w-0"><span className="block font-medium">{l.label}</span>{isFull(l) && <span className="block text-sm text-brand">O a 6, 9 o 12 meses con SeQura</span>}</span>
            <button type="button" className="btn btn-dark !py-2 !px-4 whitespace-nowrap" onClick={async () => { onUse?.(); try { await navigator.clipboard.writeText(l.url); setCopied(l.id); setTimeout(() => setCopied(""), 2000); } catch {} }}>
              {copied === l.id ? <Check size={15} /> : <Copy size={15} />} {copied === l.id ? "Copiado" : "Copiar"}
            </button>
          </li>
        ))}
      </ul>
      {full && (
        <div className="space-y-2 text-[15px]">
          <p className="font-semibold">Los 2.500 € se pueden financiar a 6, 9 o 12 meses con SeQura</p>
          <ol className="list-decimal pl-5 space-y-1.5 text-ink-muted">
            <li>Mándale el enlace de <b className="text-ink">Pago completo · 2.500 €</b>. Es el mismo para pagar de una vez o a plazos con SeQura.</li>
            <li>En la página de pago, tiene que bajar hasta los métodos de pago. Si no ve SeQura, que pulse <b className="text-ink">Más opciones</b>.</li>
            <li>Que elija <b className="text-ink">SeQura - Compra ahora, paga después</b>, pulse Pagar y escoja <b className="text-ink">6, 9 o 12 meses</b>.</li>
          </ol>
          <p className="text-ink-muted">Los enlaces de varios pagos no son SeQura: son plazos directos con nosotros.</p>
        </div>
      )}
      </div>
    );
  }
  if (seller === "rechazado") return <p className="text-ink-muted">De momento no puedes cerrar tú las ventas{note ? `: ${note}` : "."} Sigues teniendo tu enlace para llevarte el 10 %.</p>;
  if (seller === "pendiente" || sent) return <p className="font-medium" aria-live="polite">Solicitud enviada. Te avisamos en la campana cuando Ona te admita.</p>;
  return (
    <div className="space-y-3">
      <p className="text-ink-muted">Ona tiene que admitirte. Después verás los enlaces de pago y podrás cerrar tú las ventas.</p>
      <button type="button" disabled={pending} className="btn btn-brand w-full justify-center" onClick={() => start(async () => { onUse?.(); const r = await requestSeller(); setErr(r.error ?? ""); if (r.ok) { setSent(true); router.refresh(); } })}>
        {pending ? "Enviando…" : "Quiero vender al 20 %"}
      </button>
      {err && <p className="text-sm text-red-700">{err}</p>}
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
