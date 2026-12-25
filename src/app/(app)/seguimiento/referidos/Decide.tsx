"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideSeller } from "./actions";

export function Decide({ id, onDone }: { id: string; onDone?: () => void }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (ok: boolean) => start(async () => { const r = await decideSeller(id, ok, ok ? "" : note); setErr(r.error ?? ""); if (r.ok) { onDone?.(); router.refresh(); } });
  return (
    <div className="space-y-3">
      {rejecting && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoFocus className="input" aria-label="Motivo" placeholder="Motivo, lo verá el alumno (opcional)" />}
      <div className="flex flex-wrap items-center gap-2">
        {!rejecting && <button type="button" disabled={pending} onClick={() => go(true)} className="btn btn-brand !py-2">Admitir</button>}
        <button type="button" disabled={pending} onClick={() => (rejecting ? go(false) : setRejecting(true))} className="btn btn-ghost !py-2">{rejecting ? "Confirmar rechazo" : "Rechazar"}</button>
        {rejecting && <button type="button" disabled={pending} onClick={() => setRejecting(false)} className="text-sm text-ink-muted hover:text-ink px-2">Volver</button>}
        {err && <span className="text-sm text-red-700">{err}</span>}
      </div>
    </div>
  );
}

/** Quitar o devolver el acceso a alguien ya decidido. */
export function Change({ id, admitted }: { id: string; admitted: boolean }) {
  const [pending, start] = useTransition();
  const router = useRouter();
  return (
    <button type="button" disabled={pending} className="text-sm text-ink-muted hover:text-ink underline underline-offset-2" onClick={() => { if (admitted && !confirm("Dejará de ver los enlaces de pago. ¿Seguimos?")) return; start(async () => { await decideSeller(id, !admitted, ""); router.refresh(); }); }}>
      {admitted ? "Quitar acceso" : "Admitir"}
    </button>
  );
}
