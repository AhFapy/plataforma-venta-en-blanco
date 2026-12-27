"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Video } from "lucide-react";
import { fmtDateTime } from "@/lib/utils";
import { requestTestimonial, testimonialDone } from "./actions";

/** Avisa a Javi de que este alumno tiene que grabar testimonio, y lo cierra cuando ya está grabado. */
export function TestimonialRequest({ userId, done, requestedAt }: { userId: string; done: boolean; requestedAt: string | null }) {
  const [note, setNote] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const run = (fn: () => Promise<{ ok?: boolean; error?: string }>, ok: string) => start(async () => {
    const r = await fn();
    setMsg(r.error ?? ok);
    if (r.ok) router.refresh();
  });
  if (done) return <p className="text-sm text-ink-muted">Testimonio grabado.</p>;
  return (
    <div className="space-y-2">
      {requestedAt && <p className="text-sm text-ink-muted">Javi está avisado desde el {fmtDateTime(requestedAt)}.</p>}
      {!requestedAt && <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} aria-label="Nota para Javi" className="input" placeholder="Nota para Javi: qué ha conseguido (opcional)" />}
      <div className="flex flex-wrap items-center gap-2">
        {!requestedAt && <button disabled={pending} onClick={() => run(() => requestTestimonial(userId, note), "Javi avisado")} className="btn btn-brand !py-2"><Video size={15} /> Avisar a Javi</button>}
        {requestedAt && <button disabled={pending} onClick={() => run(() => testimonialDone(userId), "Marcado como grabado")} className="btn btn-brand !py-2">Ya está grabado</button>}
        {requestedAt && <button disabled={pending} onClick={() => run(() => requestTestimonial(userId, note), "Javi avisado otra vez")} className="btn btn-ghost !py-2">Volver a avisar</button>}
      </div>
      {msg && <p role="status" className="text-sm text-ink-muted">{msg}</p>}
    </div>
  );
}
