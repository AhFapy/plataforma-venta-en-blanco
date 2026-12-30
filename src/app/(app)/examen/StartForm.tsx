"use client";

import { useState, useTransition } from "react";
import { ArrowRight } from "lucide-react";
import { fathomShare, ROLEPLAYS } from "@/lib/examen";
import { examStart } from "./actions";

export function StartForm() {
  const [links, setLinks] = useState<string[]>(() => Array(ROLEPLAYS).fill(""));
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const clean = links.map(fathomShare);
  const problem = (i: number) => {
    if (!links[i].trim()) return null;
    if (!clean[i]) return "Tiene que ser el enlace de compartir de Fathom: fathom.video/share/…";
    return clean.indexOf(clean[i]) < i ? "Este ya lo has puesto." : null;
  };
  const done = new Set(clean.filter(Boolean)).size;

  // Si pega varios enlaces de golpe, se reparten en las casillas siguientes
  function write(i: number, value: string) {
    const many = value.trim().split(/[\s,]+/).filter(Boolean);
    setLinks((l) => l.map((x, k) => (many.length > 1 ? many[k - i] ?? x : k === i ? value : x)));
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); setError(null); start(async () => { const r = await examStart(links); if (r?.error) setError(r.error); }); }}>
      <div className="space-y-1">
        <h2 className="font-semibold text-[22px] tracking-[-0.025em]">Tus {ROLEPLAYS} roleplays</h2>
        <p className="text-[15px] text-ink-muted">Pega el enlace de Fathom de cada uno. Sin los {ROLEPLAYS} no se abre el examen.</p>
      </div>
      <ol className="space-y-2.5">
        {links.map((l, i) => (
          <li key={i}>
            <label className="flex items-center gap-3">
              <span className="w-5 shrink-0 text-right text-sm text-ink-muted tabular-nums">{i + 1}</span>
              <input className="input min-h-11" type="text" inputMode="url" autoComplete="off" aria-label={`Roleplay ${i + 1}`} aria-invalid={!!problem(i)} placeholder="https://fathom.video/share/…" value={l}
                onChange={(e) => write(i, e.target.value)}
                onPaste={(e) => { const t = e.clipboardData.getData("text"); if (/\s/.test(t.trim())) { e.preventDefault(); write(i, t); } }} />
            </label>
            {problem(i) && <p className="mt-1 ml-8 text-sm text-red-700">{problem(i)}</p>}
          </li>
        ))}
      </ol>
      <button className="btn btn-dark min-h-11" disabled={pending || done < ROLEPLAYS}>{pending ? "Preparando…" : done < ROLEPLAYS ? `${done} de ${ROLEPLAYS} roleplays` : <>Ir al examen <ArrowRight size={15} /></>}</button>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    </form>
  );
}
