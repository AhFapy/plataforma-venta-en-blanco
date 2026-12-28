"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { ArrowRight, Check, PenLine, RotateCcw, X, Zap } from "lucide-react";
import { checkAnswer, submitOpen, submitQuiz, type OpenResult, type QuizResult } from "./actions";
import { Confetti, NewBadges, vibrate } from "../../../entrena/ui";

type Q = { id: string; question: string; options: string[] };
export type OpenQ = { id: string; prompt: string; solved: { body: string; feedback: string } | null };
type OpenState = { body: string; result: OpenResult | null };
type Feedback = { ok: boolean; correct: number; explanation: string | null };

export function Quiz({ moduleId, questions, open, backHref }: { moduleId: string; questions: Q[]; open: OpenQ[]; backHref: string }) {
  const [i, setI] = useState(0);
  const [answers, setAnswers] = useState<number[]>(() => questions.map(() => -1));
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [combo, setCombo] = useState(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const [opens, setOpens] = useState<OpenState[]>(() => open.map((o) => ({ body: o.solved?.body ?? "", result: o.solved ? { status: "bien", feedback: o.solved.feedback } : null })));
  const total = questions.length + open.length;
  const q = questions[i];
  const oi = i - questions.length; // posición dentro de las abiertas
  const last = i === total - 1;

  function pick(k: number) {
    if (feedback || pending) return;
    setError(null);
    const next = answers.map((a, j) => (j === i ? k : a));
    setAnswers(next);
    start(async () => {
      const r = await checkAnswer(q.id, k);
      if (r.error || !r.data) { setAnswers(answers); setError(r.error ?? "Error"); return; }
      setFeedback(r.data);
      setCombo(r.data.ok ? combo + 1 : 0);
      vibrate(r.data.ok ? 20 : [30, 40, 30]);
    });
  }

  function advance() {
    setError(null);
    if (!last) { setI(i + 1); setFeedback(null); return; }
    start(async () => {
      const r = await submitQuiz(moduleId, answers);
      if (r.error || !r.result) { setError(r.error ?? "Error"); return; }
      setResult(r.result);
      window.scrollTo({ top: 0, behavior: "smooth" });
    });
  }

  function reset() {
    setResult(null); setI(0); setFeedback(null); setCombo(0); setAnswers(questions.map(() => -1)); setError(null);
  }

  if (result) {
    const pct = Math.round((result.score / result.total) * 100);
    return (
      <div className="space-y-6">
        {result.first_pass && <Confetti />}
        <section className={`rounded-[24px] p-7 sm:p-9 ${result.passed ? "bg-[#0c1f15] text-[#f5f4ef] on-dark" : "card"}`}>
          <p className={`label ${result.passed ? "!text-[#a4a8a4]" : ""}`}>Resultado</p>
          <p className="mt-2 text-[56px] leading-none font-semibold tracking-[-0.04em] tabular-nums">{result.score}<span className="text-[28px] opacity-60">/{result.total}</span></p>
          <p className="mt-3 text-lg">{result.passed ? <>Aprobado con un {pct} %. <span className="em !text-[#c5ff5b]">Bien hecho.</span></> : <>Un {pct} %. Necesitas un 70 % para aprobar: repasa las que has fallado y vuelve a intentarlo.</>}</p>
          {result.first_pass && (
            <div className="flex flex-wrap gap-2 mt-4">
              <span className="inline-block rounded-full bg-accent text-on-accent px-3 py-1 text-sm font-semibold">+20 pts</span>
              <span className="inline-block rounded-full bg-white/10 px-3 py-1 text-sm font-semibold">+50 XP</span>
            </div>
          )}
        </section>

        <NewBadges badges={result.badges} />

        <ol className="space-y-3">
          {questions.map((qq, k) => {
            const r = result.results[k];
            return (
              <li key={qq.id} className="card p-5 space-y-2">
                <p className="font-medium flex gap-2">{r?.ok ? <Check size={18} className="text-brand shrink-0 mt-0.5" /> : <X size={18} className="text-red-700 shrink-0 mt-0.5" />}{qq.question}</p>
                {!r?.ok && answers[k] >= 0 && <p className="text-sm text-red-700 pl-6 line-through">{qq.options[answers[k]]}</p>}
                <p className="text-sm pl-6"><span className="text-brand font-medium">{qq.options[r?.correct ?? 0]}</span></p>
                {r?.explanation && <p className="text-sm text-ink-muted pl-6">{r.explanation}</p>}
              </li>
            );
          })}
          {open.map((o, k) => {
            const r = opens[k].result;
            return (
              <li key={o.id} className="card p-5 space-y-2">
                <p className="font-medium flex gap-2">{r?.status === "bien" ? <Check size={18} className="text-brand shrink-0 mt-0.5" /> : <PenLine size={18} className="text-ink-faint shrink-0 mt-0.5" />}<span className="whitespace-pre-line">{o.prompt}</span></p>
                {opens[k].body && <p className="text-sm pl-6 whitespace-pre-line break-words">{opens[k].body}</p>}
                <p className="text-sm text-ink-muted pl-6">{r ? r.feedback : "Sin corregir."}</p>
              </li>
            );
          })}
        </ol>

        <div className="flex flex-wrap gap-3">
          {!result.passed && <button className="btn btn-dark" onClick={reset}><RotateCcw size={15} /> Repetir quiz</button>}
          <Link href={backHref} className={`btn ${result.passed ? "btn-dark" : "btn-ghost"}`}>Seguir con la formación <ArrowRight size={15} /></Link>
        </div>
      </div>
    );
  }

  if (oi >= 0) {
    return (
      <OpenStep key={open[oi].id} q={open[oi]} n={i + 1} total={total} state={opens[oi]} last={last} finishing={pending} finishError={error}
        onChange={(st) => setOpens((prev) => prev.map((x, k) => (k === oi ? st : x)))} onNext={advance} />
    );
  }

  return (
    <section className={`card p-6 sm:p-8 space-y-6 ${feedback && !feedback.ok ? "shake" : ""}`}>
      <div className="flex items-center justify-between text-sm text-ink-muted">
        <span>Pregunta {i + 1} de {total}</span>
        {combo >= 2 && <span key={combo} className="pop-in badge !bg-accent !text-on-accent font-semibold"><Zap size={12} /> {combo} seguidas</span>}
      </div>
      <div className="h-1.5 rounded-full bg-bg-badge overflow-hidden"><div className="h-full bg-brand transition-all" style={{ width: `${((i + (feedback ? 1 : 0)) / total) * 100}%` }} /></div>
      <h2 className="text-[22px] sm:text-[26px] leading-tight font-semibold tracking-[-0.03em]">{q.question}</h2>
      <div className="space-y-2.5">
        {q.options.map((o, k) => {
          const sel = answers[i] === k;
          const isCorrect = feedback?.correct === k;
          const isWrong = feedback && sel && !feedback.ok;
          return (
            <button key={k} type="button" disabled={!!feedback || pending} onClick={() => pick(k)}
              className={`w-full text-left rounded-[16px] border px-5 py-4 text-[15px] transition-colors flex items-center ${isCorrect ? "border-brand bg-brand-soft" : isWrong ? "border-red-700/50 bg-red-700/10" : sel ? "border-ink-faint" : "border-line hover:border-ink-faint"}`}>
              <span className={`inline-grid place-items-center w-6 h-6 mr-3 rounded-full text-xs font-semibold shrink-0 ${isCorrect ? "bg-brand text-white" : isWrong ? "bg-red-700 text-white" : "bg-bg-badge text-ink-muted"}`}>{isCorrect ? <Check size={13} /> : isWrong ? <X size={13} /> : String.fromCharCode(65 + k)}</span>
              <span className="flex-1">{o}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {feedback && (
        <div className="pop-in space-y-4">
          {feedback.explanation && <p className="text-[15px] text-ink-muted"><b className="text-ink">{feedback.ok ? "Eso es. " : "No era esa. "}</b>{feedback.explanation}</p>}
          <button type="button" className="btn btn-dark" disabled={pending} onClick={advance}>{last ? (pending ? "Corrigiendo…" : "Ver resultado") : "Siguiente"} <ArrowRight size={15} /></button>
        </div>
      )}
    </section>
  );
}

/** Pregunta para escribir: la corrige la IA y se puede mejorar las veces que haga falta. */
function OpenStep({ q, n, total, state, last, finishing, finishError, onChange, onNext }: {
  q: OpenQ; n: number; total: number; state: OpenState; last: boolean; finishing: boolean; finishError: string | null;
  onChange: (s: OpenState) => void; onNext: () => void;
}) {
  const [editing, setEditing] = useState(!state.result);
  const [error, setError] = useState<string | null>(null);
  const [canSkip, setCanSkip] = useState(false);
  const [pending, start] = useTransition();
  const r = state.result;
  const ok = r?.status === "bien";

  function send() {
    setError(null);
    if (state.body.trim().length < 10) { setError("Desarróllala un poco más."); return; }
    start(async () => {
      const x = await submitOpen(q.id, state.body).catch(() => ({ error: "Se ha cortado la conexión. Inténtalo de nuevo.", unavailable: true, result: undefined }));
      if (!x.result) { setError(x.error ?? "Error"); setCanSkip(!!x.unavailable); return; }
      onChange({ body: state.body, result: x.result });
      setEditing(false);
      vibrate(x.result.status === "bien" ? 20 : [30, 40, 30]);
    });
  }

  return (
    <section className="card p-6 sm:p-8 space-y-6">
      <div className="flex items-center justify-between text-sm text-ink-muted">
        <span>Pregunta {n} de {total}</span>
        <span className="badge"><PenLine size={12} /> Para escribir</span>
      </div>
      <div className="h-1.5 rounded-full bg-bg-badge overflow-hidden"><div className="h-full bg-brand transition-all" style={{ width: `${((n - (r && !editing ? 0 : 1)) / total) * 100}%` }} /></div>
      <h2 className="text-[20px] sm:text-[23px] leading-snug font-semibold tracking-[-0.025em] whitespace-pre-line">{q.prompt}</h2>
      {editing ? (
        <>
          <textarea value={state.body} onChange={(e) => onChange({ body: e.target.value, result: state.result })} disabled={pending} rows={6} maxLength={3000}
            aria-label="Tu respuesta" className="input min-h-[150px] resize-y" placeholder="Escríbelo como lo dirías tú…" />
          {error && <p className="text-sm text-red-700">{error}</p>}
          <div className="flex flex-wrap gap-3">
            <button type="button" className="btn btn-dark" disabled={pending || finishing} onClick={send}>{pending ? "Corrigiendo…" : "Corregir"}</button>
            {(canSkip || r) && !pending && <button type="button" className="btn btn-ghost" disabled={finishing} onClick={onNext}>{last ? "Ver resultado" : "Seguir"} <ArrowRight size={15} /></button>}
          </div>
        </>
      ) : (
        <div className="pop-in space-y-4">
          <p className="rounded-[16px] border border-line px-5 py-4 text-[15px] whitespace-pre-line break-words">{state.body}</p>
          <div className={`rounded-[16px] p-5 space-y-1 ${ok ? "bg-brand-soft" : "bg-bg-badge"}`}>
            <p className="font-semibold flex items-center gap-2">{ok ? <><Check size={16} className="text-brand" /> Bien resuelta</> : "Dale otra vuelta"}</p>
            <p className="text-[15px] text-ink-muted">{r?.feedback}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {!ok && <button type="button" className="btn btn-dark" disabled={finishing} onClick={() => setEditing(true)}><RotateCcw size={15} /> Mejorarla</button>}
            <button type="button" className={`btn ${ok ? "btn-dark" : "btn-ghost"}`} disabled={finishing} onClick={onNext}>{last ? (finishing ? "Calculando…" : "Ver resultado") : "Siguiente"} <ArrowRight size={15} /></button>
          </div>
        </div>
      )}
      {finishError && <p className="text-sm text-red-700">{finishError}</p>}
    </section>
  );
}
