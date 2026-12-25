"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideReferral } from "./actions";

export function Decide({ id }: { id: string }) {
  const [rejecting, setRejecting] = useState(false);
  const [note, setNote] = useState("");
  const [err, setErr] = useState("");
  const [pending, start] = useTransition();
  const router = useRouter();
  const go = (ok: boolean) => start(async () => { const r = await decideReferral(id, ok, ok ? "" : note); setErr(r.error ?? ""); if (r.ok) router.refresh(); });
  return (
    <div className="space-y-3">
      {rejecting && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} autoFocus className="input" aria-label="Motivo" placeholder="Motivo, lo verá el alumno (opcional)" />}
      <div className="flex flex-wrap items-center gap-2">
        {!rejecting && <button type="button" disabled={pending} onClick={() => go(true)} className="btn btn-brand !py-2">Aceptar</button>}
        <button type="button" disabled={pending} onClick={() => (rejecting ? go(false) : setRejecting(true))} className="btn btn-ghost !py-2">{rejecting ? "Confirmar rechazo" : "Rechazar"}</button>
        {rejecting && <button type="button" disabled={pending} onClick={() => setRejecting(false)} className="text-sm text-ink-muted hover:text-ink px-2">Volver</button>}
        {err && <span className="text-sm text-red-700">{err}</span>}
      </div>
    </div>
  );
}
