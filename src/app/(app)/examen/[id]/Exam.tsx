"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Clock } from "lucide-react";
import { MINUTES, PARTS, type ExamView } from "@/lib/examen";
import { examAnswer, examBegin, examState } from "../actions";
import { CameraGate, CameraView, useCamera } from "./Camera";
import { useMic, Voice } from "./Voice";

const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

export function Exam({ first, userId }: { first: ExamView; userId: string }) {
  const router = useRouter();
  const [v, setV] = useState(first);
  const [left, setLeft] = useState(first.left ?? MINUTES * 60);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [line, setLine] = useState<number | null>(null);
  const end = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const mic = useMic();
  const cam = useCamera();

  // El reloj de verdad lo lleva el servidor; este solo se dibuja
  useEffect(() => {
    if (v.left === null) return;
    end.current = Date.now() + v.left * 1000;
    const tick = () => setLeft(Math.max(0, Math.ceil((end.current - Date.now()) / 1000)));
    tick();
    const t = setInterval(tick, 500);
    return () => clearInterval(t);
  }, [v]);

  const apply = useCallback((r: { data?: ExamView; error?: string }) => {
    if (r.error || !r.data) { setError(r.error ?? "Inténtalo de nuevo."); return false; }
    setError(null); setPick(null); setLine(null); setV(r.data);
    if (r.data.status !== "en_curso") router.refresh();
    return true;
  }, [router]);

  const run = useCallback(async (f: () => Promise<{ data?: ExamView; error?: string }>) => {
    setBusy(true);
    try { return apply(await f()); } catch { setError("Se ha cortado la conexión. Inténtalo otra vez."); return false; } finally { setBusy(false); }
  }, [apply]);

  // Tiempo agotado: el servidor cierra el examen unos segundos después (la voz se cierra sola en Voice)
  const running = v.left !== null;
  const out = running && left === 0;
  const voiceOn = v.part === 4 && v.started;
  useEffect(() => {
    if (!out || voiceOn) return;
    const t = setInterval(() => run(() => examState(v.id)), 6000);
    return () => clearInterval(t);
  }, [out, v.id, voiceOn, run]);

  useEffect(() => { box.current?.scrollTo({ top: v.part === 3 ? box.current.scrollHeight : 0, behavior: "smooth" }); }, [v.idx, v.part, v.started]);

  const part = PARTS[Math.min(v.part, 4) - 1];
  const it = v.item;

  return (
    <div ref={box} className="fixed inset-0 z-50 bg-bg overflow-y-auto overscroll-contain">
      <header className="sticky top-0 z-10 bg-bg/95 backdrop-blur border-b border-line pt-[env(safe-area-inset-top)]">
        <div className="mx-auto max-w-2xl px-4 py-3 space-y-2.5">
          <div className="flex items-center justify-between gap-3 text-sm">
            <span className="font-medium">Parte {Math.min(v.part, 4)} de 4 · {part.title}</span>
            <div className="flex items-center gap-2.5 shrink-0">
              <span role="timer" className={`inline-flex items-center gap-1.5 tabular-nums text-[17px] font-semibold rounded-full px-3.5 py-1.5 ${left <= 60 ? "bg-red-700 text-white" : "bg-bg-badge"}`}><Clock size={15} /> {clock(left)}</span>
              {cam.live && <CameraView stream={cam.stream} />}
            </div>
          </div>
          <div className="grid grid-cols-4 gap-1.5" aria-hidden>
            {PARTS.map((p, i) => (
              <div key={p.key} className="h-1.5 rounded-full bg-bg-badge overflow-hidden">
                <div className="h-full bg-brand transition-all duration-500" style={{ width: `${i + 1 < v.part ? 100 : i + 1 === v.part && v.started && v.total ? (v.idx / v.total) * 100 : 0}%` }} />
              </div>
            ))}
          </div>
        </div>
      </header>

      {/* Tapa, pero no desmonta: si se apaga a mitad de una grabación, la respuesta no se pierde */}
      {v.status === "en_curso" && !cam.live && !out && <CameraGate running={running} error={cam.error} ask={cam.ask} />}

      <div inert={v.status === "en_curso" && !cam.live && !out} className="mx-auto max-w-2xl px-4 py-7 pb-[calc(3rem+env(safe-area-inset-bottom))]">
        {v.status !== "en_curso" ? (
          <p className="text-center text-ink-muted py-20">Guardando tu examen…</p>
        ) : out && !voiceOn ? (
          <p className="text-center text-[19px] font-medium py-20">Se ha acabado el tiempo. Cerrando tu examen…</p>
        ) : !v.started ? (
          <section key={v.part} className="fade-in space-y-6 py-4">
            <div className="space-y-3">
              <p className="label">unos {part.min} minutos · vale el {part.weight} %</p>
              <h1 className="text-[36px] sm:text-[46px] leading-[1.02] font-semibold tracking-[-0.035em]">{part.title}</h1>
              <p className="text-[17px] text-ink-muted">{part.desc}</p>
            </div>
            {v.part === 3 && v.call && (
              <div className="feed-card p-5 space-y-2 text-[15px]">
                <p className="font-semibold">{v.call.persona}</p>
                <p><b>El lead.</b> <span className="text-ink-muted">{v.call.context}</span></p>
                <p><b>Lo que vendes.</b> <span className="text-ink-muted">{v.call.offer}</span></p>
              </div>
            )}
            {v.part === 4 && (
              <div className="feed-card p-5 space-y-3 text-[15px]">
                <p>Sube el volumen. En cada una: escuchas la objeción, cuenta atrás de tres segundos y empieza a grabar. No se puede repetir.</p>
                {mic.ready ? <p className="text-brand font-medium">Micrófono listo.</p> : <button type="button" className="btn btn-ghost min-h-11" onClick={mic.ask}>Activar el micrófono</button>}
                {mic.error && <p className="text-sm text-red-700">{mic.error}</p>}
              </div>
            )}
            <button type="button" className="btn btn-dark min-h-11" disabled={busy || (v.part === 4 && !mic.ready)} onClick={() => run(() => examBegin(v.id))}>{busy ? "Un momento…" : <>Empezar esta parte <ArrowRight size={15} /></>}</button>
          </section>
        ) : v.part === 4 && it ? (
          <Voice key={v.idx} v={v} item={it} userId={userId} stream={mic.stream} askMic={mic.ask} out={out} apply={apply} />
        ) : it && (
          <section key={`${v.part}-${v.idx}`} className="fade-in space-y-5">
            {v.part !== 3 && <p className="label tabular-nums">{v.idx + 1} de {v.total}</p>}
            {v.part === 3 ? (
              <div className="space-y-3">
                {it.history?.map((h, i) => (
                  <div key={i} className="space-y-3">
                    <Bubble>{h.lead}</Bubble><Bubble me>{h.me}</Bubble>
                  </div>
                ))}
                <Bubble>{it.lead}</Bubble>
              </div>
            ) : <h2 className="text-[21px] sm:text-[24px] leading-[1.3] font-medium tracking-[-0.015em]">{it.prompt}</h2>}

            {it.lines && (
              <div className="space-y-2">
                <p className="text-[15px] font-semibold">1. Toca la primera frase del closer donde se rompe la llamada</p>
                {it.lines.map((l, i) => l.who === "closer" ? (
                  <button key={i} type="button" aria-pressed={line === i} onClick={() => setLine(i)} className={`ml-auto block w-fit max-w-[88%] min-h-11 text-left rounded-[18px] rounded-br-[6px] border px-4 py-3 text-[15px] ${line === i ? "border-red-700 bg-red-700 text-white" : "border-line bg-surface hover:border-brand"}`}>{l.text}</button>
                ) : <Bubble key={i}>{l.text}</Bubble>)}
              </div>
            )}

            <div className="space-y-2.5">
              {it.lines && <p className="text-[15px] font-semibold pt-2">2. ¿Qué ha pasado ahí?</p>}
              {v.part === 3 && <p className="label pt-2">¿Qué dices?</p>}
              {it.options?.map((o, k) => (
                <button key={o} type="button" aria-pressed={pick === k} disabled={busy} onClick={() => setPick(k)} className={`w-full min-h-11 text-left rounded-[16px] border px-5 py-4 text-[15px] transition-colors ${pick === k ? "border-brand bg-brand-soft" : "border-line bg-surface hover:border-brand"}`}>{o}</button>
              ))}
            </div>
            <button type="button" className="btn btn-dark min-h-11" disabled={busy || pick === null || (!!it.lines && line === null)} onClick={() => run(() => examAnswer(v.id, v.part, v.idx, pick!, line))}>
              {busy ? "Guardando…" : v.part === 3 ? "Decirlo" : "Siguiente"} <ArrowRight size={15} />
            </button>
          </section>
        )}
        {error && <p role="alert" className="mt-5 text-sm text-red-700">{error}</p>}
      </div>
    </div>
  );
}

function Bubble({ me = false, children }: { me?: boolean; children: React.ReactNode }) {
  return <div className={`w-fit max-w-[88%] px-4 py-3 text-[15px] rounded-[18px] ${me ? "ml-auto rounded-br-[6px] bg-ink text-bg" : "rounded-bl-[6px] bg-bg-badge"}`}>{children}</div>;
}
