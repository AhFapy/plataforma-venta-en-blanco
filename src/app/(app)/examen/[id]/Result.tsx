"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PARTS, PASS, type ExamResult } from "@/lib/examen";
import { Confetti } from "../../entrena/ui";
import { examResult } from "../actions";

export function Result({ first }: { first: ExamResult }) {
  const [r, setR] = useState(first);
  const waiting = r.status === "corrigiendo";
  useEffect(() => {
    if (!waiting) return;
    let n = 0;
    const t = setInterval(async () => {
      const x = await examResult(first.id, n++ % 8 === 0).catch(() => null);
      if (x) setR(x);
    }, 4000);
    return () => clearInterval(t);
  }, [waiting, first.id]);

  if (waiting) {
    return (
      <section className="fade-in max-w-2xl py-12 space-y-3" aria-live="polite">
        <p className="label">Examen entregado</p>
        <h1 className="text-[36px] sm:text-[46px] leading-[1.02] font-semibold tracking-[-0.035em]">Estamos escuchando <span className="em">tus respuestas.</span></h1>
        <p className="text-[17px] text-ink-muted">Suele tardar menos de un minuto. Puedes cerrar la página: la nota se guarda sola.</p>
        {r.grade_error && <p className="text-[15px]">Está tardando más de lo normal. Tus respuestas están guardadas y se vuelve a intentar solo.</p>}
        <div className="h-1.5 w-40 rounded-full bg-bg-badge overflow-hidden"><div className="h-full w-1/2 bg-brand animate-pulse" /></div>
      </section>
    );
  }

  const ok = r.status === "apto";
  return (
    <div className="fade-in max-w-3xl space-y-5">
      {ok && <Confetti />}
      <section className="rounded-[24px] bg-bg-dark on-dark text-[#f5f4ef] p-7 sm:p-9 space-y-4">
        <p className="text-sm text-[#a4a8a4]">Tu examen · {r.total} de 100</p>
        <h1 className="text-[36px] sm:text-[48px] leading-[1.02] font-semibold tracking-[-0.035em]">{ok ? <>Aprobado. <span className="em">Te lo has ganado.</span></> : <>Todavía no. <span className="em">A por la siguiente.</span></>}</h1>
        <p className="text-[17px] text-[#c9cec9]">{ok ? "En 2 días te llegará la respuesta aquí, en la plataforma, y también a tu correo, con tu certificado. En ese momento se te abrirá la bolsa de trabajo." : r.grave ? "En la llamada has vendido a alguien a quien no le convenía. Eso aquí suspende siempre, aunque el resto esté bien." : "Repasa lo de abajo. Dentro de 7 días puedes volver a intentarlo, con otras preguntas."}</p>
        <p className="text-sm text-[#a4a8a4]">Modo prueba: esto es lo que vería el alumno. No se abre la bolsa ni se manda ningún correo.</p>
      </section>

      <section className="feed-card p-5 sm:p-6 space-y-4">
        {PARTS.map((p) => {
          const n = r.scores?.[p.key] ?? 0;
          const min = p.key === "llamada" || p.key === "voz" ? PASS[p.key] : null;
          return (
            <div key={p.key} className="space-y-1.5">
              <p className="flex justify-between gap-3 text-[15px]"><span className="font-medium">{p.title}{min && <span className="text-ink-muted font-normal"> · mínimo {min}</span>}</span><b className={`tabular-nums ${min && n < min ? "text-red-700" : ""}`}>{n}</b></p>
              <div className="h-2 rounded-full bg-bg-badge overflow-hidden"><div className={`h-full rounded-full ${min && n < min ? "bg-red-700" : "bg-brand"}`} style={{ width: `${n}%` }} /></div>
            </div>
          );
        })}
      </section>

      {r.review.length > 0 && (
        <section className="feed-card p-5 sm:p-6 space-y-2">
          <h2 className="font-semibold text-[19px] tracking-[-0.02em]">Qué repasar</h2>
          <ul className="space-y-1 text-[15px]">{r.review.map((m) => <li key={m.module}>Módulo {m.module}: {m.title}</li>)}</ul>
        </section>
      )}

      {r.voice.some((x) => x.feedback) && (
        <section className="feed-card p-5 sm:p-6 space-y-4">
          <h2 className="font-semibold text-[19px] tracking-[-0.02em]">Tus respuestas de voz</h2>
          {r.voice.map((x, i) => (
            <div key={i} className="space-y-1 text-[15px]">
              <p className="flex justify-between gap-3"><span className="text-ink-muted">«{x.objection}»</span><b className="tabular-nums shrink-0">{x.score ?? 0}</b></p>
              <p>{x.feedback}</p>
            </div>
          ))}
        </section>
      )}
      <div className="flex flex-wrap gap-3">
        <Link href={`/seguimiento/examen/${r.id}`} className="btn btn-dark min-h-11">Ver todas las respuestas</Link>
        {ok && <Link href={`/examen/certificado?id=${r.id}`} className="btn btn-ghost min-h-11">Ver el certificado</Link>}
        <Link href="/seguimiento/examen" className="btn btn-ghost min-h-11">Volver al panel</Link>
      </div>
    </div>
  );
}
