import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCsm } from "@/lib/auth";
import { CRITERIA, PARTS, STATUS, type ExamResult } from "@/lib/examen";
import { fmtDateTime } from "@/lib/utils";

export const metadata = { title: "Detalle del examen" };

export default async function ExamDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireCsm();
  const { data } = await supabase.rpc("exam_result", { p_id: id });
  const r = data as ExamResult | null;
  if (!r) notFound();
  const audio = await Promise.all(r.voice.map(async (v) => (v.path ? (await supabase.storage.from("examen").createSignedUrl(v.path, 3600)).data?.signedUrl ?? null : null)));
  const H = ({ children }: { children: React.ReactNode }) => <h2 className="font-semibold text-[22px] tracking-[-0.025em]">{children}</h2>;
  const mark = (ok: boolean) => (ok ? "text-brand" : "text-red-700");

  return (
    <div className="max-w-3xl space-y-8">
      <div className="space-y-2">
        <Link href="/seguimiento/examen" className="text-sm text-ink-muted hover:text-ink">← Exámenes</Link>
        <h1 className="text-[30px] sm:text-[38px] leading-[1.08] font-semibold tracking-[-0.035em]">{r.name}: {STATUS[r.status].toLowerCase()}{r.total !== null && `, ${r.total} de 100`}</h1>
        <p className="text-ink-muted">{fmtDateTime(r.started_at)}{r.scores && ` · ${PARTS.map((p) => `${p.title} ${r.scores![p.key]}`).join(" · ")}`}</p>
        {r.grave && <p className="text-red-700 font-medium">Suspende por falta grave: le ha vendido a alguien a quien no le convenía.</p>}
        {r.status === "corrigiendo" && r.grade_error && <p className="text-red-700 text-sm">La corrección ha fallado y se reintenta sola: {r.grade_error}</p>}
      </div>

      {r.roleplays.length > 0 && (
        <section className="space-y-3">
          <H>Sus roleplays</H>
          <ol className="feed-card divide-y divide-line text-[15px]">
            {r.roleplays.map((u, i) => <li key={u}><a href={u} target="_blank" rel="noopener noreferrer" className="block px-5 py-3.5 hover:text-brand">Roleplay {i + 1} <span className="text-ink-muted break-all">· {u.replace("https://", "")}</span></a></li>)}
          </ol>
        </section>
      )}

      {r.voice.length > 0 && (
        <section className="space-y-3">
          <H>Voz</H>
          {r.voice.map((v, i) => (
            <div key={i} className="feed-card p-5 space-y-3 text-[15px]">
              <p className="flex justify-between gap-4"><span className="font-medium">«{v.objection}»</span><b className="tabular-nums shrink-0">{v.score ?? "–"}</b></p>
              {audio[i] && <audio controls preload="none" src={audio[i]!} className="w-full" />}
              {v.transcript && <p className="text-ink-muted">{v.transcript}</p>}
              {v.feedback && <p>{v.feedback}</p>}
              <p className="text-sm text-ink-muted flex flex-wrap gap-x-4 gap-y-1">
                {v.criteria && Object.entries(CRITERIA).map(([k, l]) => <span key={k}>{l} <b className="text-ink tabular-nums">{v.criteria![k] ?? 0}/4</b></span>)}
                <span>Ha hablado {v.secs} s</span>
              </p>
            </div>
          ))}
        </section>
      )}

      {!!r.calls?.length && (
        <section className="space-y-3">
          <H>La llamada</H>
          <ol className="feed-card p-5 space-y-5 text-[15px]">
            {r.calls.map((c, i) => (
              <li key={i} className="space-y-1">
                <p className="flex justify-between text-sm text-ink-muted"><span>{c.stage}</span><b className={`tabular-nums ${mark(c.p >= 2)}`}>{c.p}/3</b></p>
                <p className="text-ink-muted">{c.lead}</p>
                <p className="font-medium">{c.chose}</p>
                {c.p < 3 && <p className="text-brand">Mejor: {c.best}</p>}
                {c.grave && <p className="text-red-700 font-medium">Falta grave</p>}
              </li>
            ))}
          </ol>
        </section>
      )}

      {(["error", "situacion"] as const).map((part) => {
        const list = r.answers?.filter((a) => a.part === part) ?? [];
        return list.length > 0 && (
          <section key={part} className="space-y-3">
            <H>{part === "error" ? "Caza el error" : "Situaciones"}</H>
            <ol className="feed-card divide-y divide-line text-[15px]">
              {list.map((a, i) => (
                <li key={i} className="p-5 space-y-1.5">
                  <p className="text-sm text-ink-muted flex justify-between"><span>Módulo {a.module}</span><b className={mark(a.pts === 1)}>{a.pts === 1 ? "Bien" : a.pts > 0 ? "A medias" : "Mal"}</b></p>
                  <p className="font-medium">{a.prompt}</p>
                  {a.lines && <p>Frase marcada: {a.line !== null ? `«${a.lines[a.line]?.text}»` : "ninguna"}{a.line !== a.bad_line && <span className="text-brand"> · Era: «{a.lines[a.bad_line!].text}»</span>}</p>}
                  <p>{a.chose}</p>
                  {a.chose !== a.right && <p className="text-brand">Correcta: {a.right}</p>}
                  <p className="text-ink-muted">{a.explanation}</p>
                </li>
              ))}
            </ol>
          </section>
        );
      })}
    </div>
  );
}
