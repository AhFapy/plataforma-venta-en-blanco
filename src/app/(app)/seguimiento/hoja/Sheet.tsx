"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { AlertTriangle, Check, ChevronLeft, ChevronRight, Copy, MessageCircle, Search } from "lucide-react";
import { Avatar } from "@/components/Avatar";
import { addWeeks, mondayOf, PHASE_STYLE, PHASES, weekLabel } from "@/lib/followup";
import { patchFollowupField, patchWeekly } from "../actions";
import { EditCell, PillSelect } from "../cells";

export type SheetRow = {
  id: string; name: string; avatar: string | null; phone: string | null; month: number; atRisk: boolean;
  progress: number; projects: number; revenue: number;
  phase: number; track: string | null; goal: string; needs: string; city: string;
  contacted: boolean; contactedAt: string | null; reply: string;
};

const MESSAGE = (name?: string) =>
  `¡Hola${name ? ` ${name}` : ""}! 👋 Paso como cada semana a ver cómo vas.\n\n¿En qué punto estás ahora mismo de la formación y qué necesitas para dar el siguiente paso? Cuéntame y lo vemos juntos 💪`;

const waLink = (phone: string, name: string) => {
  let d = phone.replace(/\D/g, "");
  if (d.length === 9) d = "34" + d;
  return `https://wa.me/${d}?text=${encodeURIComponent(MESSAGE(name.split(" ")[0]))}`;
};

export function Sheet({ rows, week }: { rows: SheetRow[]; week: string }) {
  const [contacted, setContacted] = useState(() => Object.fromEntries(rows.map((r) => [r.id, r.contacted])));
  const [phase, setPhase] = useState<number | null>(null);
  const [pendingOnly, setPendingOnly] = useState(false);
  const [q, setQ] = useState("");
  const [copied, setCopied] = useState(false);
  const [, start] = useTransition();
  const isThisWeek = week === mondayOf();

  const done = rows.filter((r) => contacted[r.id]).length;
  const pct = rows.length ? Math.round((done / rows.length) * 100) : 0;
  const byPhase = useMemo(() => Object.fromEntries(PHASES.map((p) => [p.n, rows.filter((r) => r.phase === p.n).length])), [rows]);

  const list = rows.filter((r) =>
    (phase === null || r.phase === phase) &&
    (!pendingOnly || !contacted[r.id]) &&
    (!q || `${r.name} ${r.city}`.toLowerCase().includes(q.toLowerCase())));

  const toggle = (id: string) => {
    const v = !contacted[id];
    setContacted((s) => ({ ...s, [id]: v }));
    start(async () => { const r = await patchWeekly(id, week, "contacted", v); if (r.error) setContacted((s) => ({ ...s, [id]: !v })); });
  };

  const chip = (on: boolean) => `rounded-full px-3.5 py-1.5 text-sm transition-colors ${on ? "bg-ink text-bg" : "bg-bg-badge text-ink-muted hover:text-ink"}`;
  const th = "px-2 py-3 text-left text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-faint whitespace-nowrap";

  return (
    <div className="space-y-5">
      {/* Ronda semanal */}
      <section className="card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center gap-5">
        <div className="flex items-center gap-3">
          <Link href={`/seguimiento/hoja?semana=${addWeeks(week, -1)}`} className="grid place-items-center w-9 h-9 rounded-full bg-bg-badge hover:bg-line" aria-label="Semana anterior"><ChevronLeft size={16} /></Link>
          <div className="min-w-40">
            <p className="label">Ronda semanal</p>
            <p className="text-lg font-semibold tracking-[-0.02em]">{weekLabel(week)}</p>
          </div>
          <Link href={`/seguimiento/hoja?semana=${addWeeks(week, 1)}`} className="grid place-items-center w-9 h-9 rounded-full bg-bg-badge hover:bg-line" aria-label="Semana siguiente"><ChevronRight size={16} /></Link>
          {!isThisWeek && <Link href="/seguimiento/hoja" className="text-sm text-ink-muted underline hover:text-ink">Esta semana</Link>}
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between text-sm mb-2">
            <span><span className="text-2xl font-semibold tabular-nums tracking-[-0.03em]">{done}</span><span className="text-ink-muted"> de {rows.length} contactados</span></span>
            <span className="text-ink-muted tabular-nums">{pct}%</span>
          </div>
          <div className="h-2 rounded-full bg-bg-badge overflow-hidden">
            <div className="h-full rounded-full bg-brand transition-[width] duration-500" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-ink-faint mt-2">Escribe a todos el mismo día de la semana y marca a quién has contactado.</p>
        </div>

        <button
          type="button"
          onClick={async () => { await navigator.clipboard.writeText(MESSAGE()); setCopied(true); setTimeout(() => setCopied(false), 1600); }}
          className="btn btn-dark shrink-0"
        >
          {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? "Copiado" : "Copiar mensaje de la ronda"}
        </button>
      </section>

      {/* Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => setPhase(null)} className={chip(phase === null)}>Todas las fases <span className="opacity-60 tabular-nums">{rows.length}</span></button>
        {PHASES.map((p) => (
          <button key={p.n} onClick={() => setPhase(phase === p.n ? null : p.n)} className={chip(phase === p.n)} title={`${p.short} · ${p.goal}`}>
            {p.label} <span className="opacity-60">· {p.short}</span> <span className="opacity-60 tabular-nums">{byPhase[p.n]}</span>
          </button>
        ))}
        <button onClick={() => setPendingOnly((v) => !v)} className={chip(pendingOnly)}>Sin contactar <span className="opacity-60 tabular-nums">{rows.length - done}</span></button>
        <label className="ml-auto relative">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar alumno o ciudad" className="rounded-full bg-bg-badge pl-8 pr-4 py-1.5 text-sm outline-none focus:ring-1 focus:ring-brand w-56" />
        </label>
      </div>

      {/* Hoja */}
      <div className="card overflow-hidden">
        <div className="overflow-x-auto max-h-[72vh]">
          <table className="w-full min-w-[1320px] border-separate border-spacing-0 text-[13.5px]">
            <thead className="sticky top-0 z-20 bg-surface-2">
              <tr className="[&>th]:border-b [&>th]:border-line">
                <th className={`${th} sticky left-0 z-30 bg-surface-2 pl-5 w-60`}>Alumno</th>
                <th className={`${th} w-20 text-center`}>Contacto</th>
                <th className={`${th} w-32`}>Fase</th>
                <th className={`${th} w-72`}>Objetivo</th>
                <th className={`${th} w-28`}>Formación</th>
                <th className={`${th} w-20 text-right`}>Proyectos</th>
                <th className={`${th} w-28 text-right`}>Facturación</th>
                <th className={`${th} w-56`}>Qué necesita</th>
                <th className={`${th} w-64`}>Respuesta de la semana</th>
                <th className={`${th} w-32 pr-5`}>Ciudad</th>
              </tr>
            </thead>
            <tbody>
              {list.length === 0 && (
                <tr><td colSpan={10} className="p-8 text-center text-ink-muted">{pendingOnly && done === rows.length ? "Ronda completada. Todos contactados 🙌" : "Ningún alumno con estos filtros."}</td></tr>
              )}
              {list.map((r) => {
                const ok = contacted[r.id];
                return (
                  <tr key={r.id} className={`group [&>td]:border-b [&>td]:border-line [&>td]:align-middle ${ok ? "[&>td]:bg-brand-soft/35" : "hover:[&>td]:bg-surface"}`}>
                    <td className="sticky left-0 z-10 bg-surface-2 group-hover:bg-surface pl-5 pr-2 py-2">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.name} url={r.avatar} size={30} />
                        <div className="min-w-0 flex-1">
                          <Link href={`/seguimiento/${r.id}`} className="block truncate font-medium hover:text-brand">{r.name}</Link>
                          <p className="text-[11.5px] text-ink-faint flex items-center gap-1">Mes {r.month}{r.atRisk && <><span>·</span><AlertTriangle size={11} className="text-red-600" /><span className="text-red-700">riesgo</span></>}</p>
                        </div>
                        {r.phone && (
                          <a href={waLink(r.phone, r.name)} target="_blank" rel="noreferrer" title="Abrir WhatsApp con el mensaje" className="opacity-0 group-hover:opacity-100 grid place-items-center w-7 h-7 rounded-full text-brand hover:bg-brand-soft transition-opacity">
                            <MessageCircle size={15} />
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="px-2 text-center">
                      <button
                        type="button"
                        onClick={() => toggle(r.id)}
                        title={ok ? "Contactado esta semana" : "Marcar como contactado"}
                        className={`inline-grid place-items-center w-7 h-7 rounded-full border transition-all ${ok ? "bg-brand border-brand text-white scale-100" : "border-line text-transparent hover:border-brand hover:text-brand/40"}`}
                      >
                        <Check size={14} strokeWidth={3} />
                      </button>
                    </td>
                    <td className="px-2">
                      <div className="flex flex-col items-start gap-1">
                        <PillSelect
                          value={String(r.phase)}
                          options={PHASES.map((p) => ({ value: String(p.n), label: p.label }))}
                          onSave={(v) => patchFollowupField(r.id, "phase", v)}
                          className={PHASE_STYLE[r.phase]}
                        />
                        {r.phase >= 2 && (
                          <PillSelect
                            value={r.track ?? ""}
                            options={[{ value: "", label: "¿Setter o closer?" }, { value: "setter", label: "Setter" }, { value: "closer", label: "Closer" }]}
                            onSave={(v) => patchFollowupField(r.id, "track", v)}
                            className="!px-2 !py-0 bg-transparent text-ink-muted !text-[11.5px]"
                          />
                        )}
                      </div>
                    </td>
                    <td className="px-1"><EditCell value={r.goal} onSave={(v) => patchFollowupField(r.id, "goals_3m", v)} placeholder="Añadir objetivo" multiline /></td>
                    <td className="px-2">
                      <div className="flex items-center gap-2">
                        <div className="h-1.5 flex-1 rounded-full bg-bg-badge overflow-hidden"><div className="h-full bg-brand rounded-full" style={{ width: `${r.progress}%` }} /></div>
                        <span className="text-xs tabular-nums text-ink-muted w-8 text-right">{r.progress}%</span>
                      </div>
                    </td>
                    <td className="px-1"><EditCell value={String(r.projects)} onSave={(v) => patchFollowupField(r.id, "active_projects", v)} numeric /></td>
                    <td className="px-1"><EditCell value={r.revenue ? String(r.revenue) : ""} onSave={(v) => patchFollowupField(r.id, "revenue", v)} numeric money placeholder="0 €" /></td>
                    <td className="px-1"><EditCell value={r.needs} onSave={(v) => patchFollowupField(r.id, "needs", v)} placeholder="—" multiline /></td>
                    <td className="px-1"><EditCell value={r.reply} onSave={(v) => patchWeekly(r.id, week, "reply", v)} placeholder={ok ? "Qué te ha dicho" : "—"} multiline /></td>
                    <td className="px-1 pr-4"><EditCell value={r.city} onSave={(v) => patchFollowupField(r.id, "city", v)} placeholder="—" /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      <p className="text-xs text-ink-faint">Haz clic en una celda para editarla. Se guarda sola al salir o con Enter. El progreso de la formación se calcula solo.</p>
    </div>
  );
}
