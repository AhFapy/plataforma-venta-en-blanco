"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { approveWin, rejectWin, resetWin } from "./wins";

export function WinStory({ id, name, sending, stuck, error }: { id: string; name: string; sending: boolean; stuck: boolean; error: string | null }) {
  const [msg, setMsg] = useState(error);
  const [pending, start] = useTransition();
  const router = useRouter();
  const src = `/seguimiento/testimonios/historia/${id}`;
  const go = (f: (id: string) => Promise<{ error?: string }>) => start(async () => {
    const r = await f(id);
    setMsg(r.error ?? null);
    router.refresh();
  });
  return (
    <article className="card p-5 flex flex-col sm:flex-row gap-5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <a href={src} target="_blank" rel="noreferrer" className="shrink-0"><img src={src} alt={`Historia con el win de ${name}`} loading="lazy" className="w-44 aspect-[9/16] rounded-[14px] border border-black/10 bg-white object-cover" /></a>
      <div className="space-y-3 min-w-0">
        <p className="font-medium">{name}</p>
        {sending ? (
          <>
            <p className="text-sm text-ink-muted">Publicándose en @ventaenblanco…</p>
            {stuck && <button disabled={pending} onClick={() => go(resetWin)} className="btn btn-ghost !py-2">Volver a intentarlo</button>}
          </>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button disabled={pending} onClick={() => go(approveWin)} className="btn btn-brand !py-2">{pending ? "Un momento…" : "Aprobar y publicar"}</button>
            <button disabled={pending} onClick={() => go(rejectWin)} className="btn btn-ghost !py-2 text-red-700">Rechazar</button>
            <a href={`${src}?bajar`} className="btn btn-ghost !py-2">Descargar</a>
          </div>
        )}
        {msg && <p className="text-sm text-red-700">{msg}</p>}
      </div>
    </article>
  );
}
