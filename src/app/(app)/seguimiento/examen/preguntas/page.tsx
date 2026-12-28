import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import type { ExamLine } from "@/lib/examen";

export const metadata = { title: "Preguntas del examen" };

type Item = { id: string; part: "situacion" | "error"; module: number; prompt: string; lines: ExamLine[] | null; bad_line: number | null; options: string[]; correct: number; explanation: string };
type Node = { stage: string; lead: string; options: { t: string; p: number; next: string | null; grave?: boolean }[] };
type Bank = { items: Item[]; scenarios: { slug: string; title: string; persona: string; context: string; offer: string; start_node: string; nodes: Record<string, Node> }[]; voice: { id: string; context: string; objection: string; looking_for: string }[] };

const CRIT = [
  ["Escucha", "recoge lo que ese lead acaba de decir, sin frases hechas"],
  ["Pregunta", "pregunta a la raíz antes de rebatir; sin pregunta, cero"],
  ["Sin presión", "no justifica, no regala descuentos, no mete prisa ni promete"],
  ["Claridad", "breve, natural y sin rodeos"],
  ["Avance", "deja al lead con algo concreto que contestar"],
];

export default async function ExamBank() {
  const { supabase } = await requireCsm();
  const { data } = await supabase.rpc("exam_bank");
  const b = data as Bank | null;
  if (!b) return <p className="text-red-700">No se han podido cargar las preguntas.</p>;
  const sum = "cursor-pointer min-h-11 flex items-center font-semibold text-[19px] tracking-[-0.02em]";
  const Opts = ({ i }: { i: Item }) => (
    <>
      <ul className="space-y-1">{i.options.map((o, k) => <li key={k} className={k === i.correct ? "text-brand font-medium" : "text-ink-muted"}>{k === i.correct ? "✓ " : "· "}{o}</li>)}</ul>
      <p className="text-sm">{i.explanation}</p>
    </>
  );
  return (
    <div className="max-w-3xl space-y-4 text-[15px]">
      <Link href="/seguimiento/examen" className="text-sm text-ink-muted hover:text-ink">← Exámenes</Link>
      <h1 className="text-[30px] sm:text-[38px] leading-[1.08] font-semibold tracking-[-0.035em]">Preguntas y <span className="em">criterios.</span></h1>
      <p className="text-ink-muted">En cada examen salen 20 situaciones, 3 errores, 1 llamada y 3 objeciones, al azar y con las opciones barajadas.</p>

      <details className="feed-card px-5 py-2" open>
        <summary className={sum}>Voz: {b.voice.length} objeciones</summary>
        <div className="pb-4 space-y-4">
          <div><p className="font-medium">Cómo puntúa, de 0 a 4 cada una:</p><ul>{CRIT.map(([a, t]) => <li key={a}><b>{a}:</b> <span className="text-ink-muted">{t}</span></li>)}</ul></div>
          {b.voice.map((v) => <div key={v.id} className="border-t border-line pt-3 space-y-1"><p className="font-medium">«{v.objection}»</p><p className="text-ink-muted">{v.context}</p><p className="text-brand">{v.looking_for}</p></div>)}
        </div>
      </details>
      {b.scenarios.map((s) => {
        const path: Node[] = [];
        for (let k: string | null = s.start_node; k; k = s.nodes[k].options[0].next) path.push(s.nodes[k]);
        return (
          <details key={s.slug} className="feed-card px-5 py-2">
            <summary className={sum}>Llamada: {s.title}</summary>
            <div className="pb-4 space-y-4">
              <p className="text-ink-muted">{s.persona}. {s.context} {s.offer}</p>
              {path.map((n, i) => (
                <div key={i} className="border-t border-line pt-3 space-y-1.5"><p className="label">{n.stage}</p><p className="font-medium">{n.lead}</p>
                  <ul className="space-y-1">{n.options.map((o, k) => <li key={k} className={o.p === 3 ? "text-brand font-medium" : "text-ink-muted"}><b className="tabular-nums">{o.p}</b> · {o.t}{o.grave && <span className="text-red-700"> (suspende)</span>}</li>)}</ul></div>
              ))}
            </div>
          </details>
        );
      })}
      {(["error", "situacion"] as const).map((p) => {
        const list = b.items.filter((i) => i.part === p);
        return (
          <details key={p} className="feed-card px-5 py-2">
            <summary className={sum}>{p === "error" ? "Caza el error" : "Situaciones"}: {list.length}</summary>
            <div className="pb-4 space-y-4">
              {list.map((i) => (
                <div key={i.id} className="border-t border-line pt-3 space-y-1.5">
                  <p className="label">Módulo {i.module}</p><p className="font-medium">{i.prompt}</p>
                  {i.lines?.map((l, k) => <p key={k} className={k === i.bad_line ? "text-red-700" : "text-ink-muted"}><b>{l.who === "closer" ? "Closer" : "Lead"}:</b> {l.text}</p>)}
                  <Opts i={i} />
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </div>
  );
}
