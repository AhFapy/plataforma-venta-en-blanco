"use client";

import { useState, useTransition } from "react";
import { sendFeedback } from "./actions";

export function FeedbackForm({ onDone }: { onDone?: () => void }) {
  const [score, setScore] = useState(0);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  if (done) return <p className="text-lg">Gracias. Ya lo tenemos.</p>;
  return (
    <form className="space-y-7" action={(fd) => start(async () => { fd.set("score", String(score)); const r = await sendFeedback(fd); if (r.ok) { setDone(true); onDone?.(); } else setError(r.error ?? null); })}>
      <fieldset className="space-y-2">
        <legend className="font-medium">¿Cuánto te ha servido la llamada?</legend>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" aria-pressed={score === n} onClick={() => setScore(n)} className={`w-12 h-12 rounded-full font-semibold ${score === n ? "bg-ink text-bg" : "bg-bg-badge text-ink-muted hover:text-ink"}`}>{n}</button>
          ))}
        </div>
        <p className="text-sm text-ink-muted">1, nada. 5, muchísimo.</p>
      </fieldset>
      <label className="block space-y-2"><span className="font-medium">¿Por qué elegiste Venta en Blanco y no otra opción?</span><textarea name="why" required maxLength={1000} className="input min-h-24" /></label>
      <label className="block space-y-2"><span className="font-medium">¿Te quedó alguna duda o faltó algo? <span className="text-ink-muted font-normal">(opcional)</span></span><textarea name="missing" maxLength={1000} className="input min-h-20" /></label>
      {error && <p className="text-sm text-red-700">{error}</p>}
      <button className="btn btn-dark" disabled={pending}>{pending ? "Enviando…" : "Enviar"}</button>
    </form>
  );
}
