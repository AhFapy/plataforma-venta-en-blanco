import Link from "next/link";
import { after } from "next/server";
import { ArrowRight } from "lucide-react";
import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { PARTS, STATUS, type ExamResult } from "@/lib/examen";
import { pedirCorreccion } from "@/lib/examen-voz";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Examen" };

type Row = Pick<ExamResult, "id" | "name" | "status" | "total" | "scores" | "grave" | "started_at" | "finished_at">;

export default async function ExamBoard() {
  const { supabase } = await requireCsm();
  const { data, error } = await supabase.rpc("exam_board");
  const b = data as { attempts: Row[]; ready: number; students: number } | null;
  // Si alguien cerró la página antes de tener nota, se vuelve a pedir
  after(() => Promise.all((b?.attempts ?? []).filter((a) => a.status === "corrigiendo").slice(0, 10).map((a) => pedirCorreccion(a.id))));

  return (
    <div className="space-y-6">
      <PageHeader title="Examen de acceso a la" emphasis="bolsa de trabajo." />
      <section className="rounded-[24px] bg-bg-dark on-dark text-[#f5f4ef] p-6 sm:p-8 space-y-4">
        <p className="text-sm text-[#a4a8a4]">Abierto a los alumnos nuevos</p>
        <p className="text-[24px] sm:text-[30px] leading-[1.15] font-semibold tracking-[-0.03em] max-w-xl">Hazlo como si fueras alumno. <span className="em">Se corrige solo.</span></p>
        <div className="flex flex-wrap gap-3">
          <Link href="/examen" className="btn bg-accent text-on-accent font-semibold min-h-11">Hacer el examen <ArrowRight size={15} /></Link>
          <Link href="/seguimiento/examen/preguntas" className="btn min-h-11 bg-white/10">Ver preguntas y criterios</Link>
          <Link href="/examen/certificado" className="btn min-h-11 bg-white/10">Ver el certificado</Link>
        </div>
      </section>

      {error || !b ? <p className="text-red-700">No se ha podido cargar. Recarga la página.</p> : (
        <>
          <p className="text-[15px] text-ink-muted">Se desbloquea al terminar los módulos 1 a 9, hasta Objeciones. Quien ya estaba el 30 de diciembre cuenta como aprobado. Hoy {b.ready === 1 ? "llega" : "llegan"} <b className="text-ink">{b.ready} de {b.students}</b> alumnos, contando a quien ha visto al menos el 90 %.</p>
          <section className="space-y-2.5">
            <h2 className="font-semibold text-[19px] tracking-[-0.02em]">Exámenes hechos</h2>
            {b.attempts.length === 0 && <p className="text-ink-muted">Todavía nadie. El primero puede ser el tuyo.</p>}
            {b.attempts.map((a) => (
              <Link key={a.id} href={a.status === "en_curso" ? "/examen" : `/seguimiento/examen/${a.id}`} className="feed-card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-3 hover:border-brand transition-colors">
                <div>
                  <p className="font-semibold">{a.name}</p>
                  <p className="text-sm text-ink-muted">{fmtDateTime(a.started_at)}{a.grave ? " · falta grave en la llamada" : ""}</p>
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm">
                  {a.scores && PARTS.map((p) => <span key={p.key} className="text-ink-muted">{p.title} <b className="text-ink tabular-nums">{a.scores![p.key]}</b></span>)}
                  <span className={`rounded-full px-3 py-1 font-semibold ${a.status === "apto" ? "bg-accent text-on-accent" : a.status === "no_apto" ? "bg-red-700 text-white" : "bg-bg-badge"}`}>{STATUS[a.status]}{a.total !== null ? ` · ${a.total}` : ""}</span>
                </div>
              </Link>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
