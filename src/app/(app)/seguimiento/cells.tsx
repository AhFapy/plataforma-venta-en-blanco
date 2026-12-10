"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check } from "lucide-react";

type Save = (v: string) => Promise<{ ok?: boolean; error?: string }>;

/** Celda de texto/número editable en línea: clic para editar, Enter o salir para guardar, Esc para cancelar. */
export function EditCell({ value, onSave, placeholder = "—", numeric, money, wide, multiline }: {
  value: string; onSave: Save; placeholder?: string; numeric?: boolean; money?: boolean; wide?: boolean; multiline?: boolean;
}) {
  const [v, setV] = useState(value);
  const [editing, setEditing] = useState(false);
  const [state, setState] = useState<"idle" | "saved" | "error">("idle");
  const [err, setErr] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const ref = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => { if (!editing) setV(value); }, [value, editing]);
  useEffect(() => { if (editing) { ref.current?.focus(); ref.current?.select(); } }, [editing]);

  const commit = () => {
    setEditing(false);
    if (v.trim() === value.trim()) return;
    const prev = value;
    start(async () => {
      const r = await onSave(v);
      if (r.error) { setState("error"); setErr(r.error); setV(prev); }
      else { setState("saved"); setErr(null); setTimeout(() => setState("idle"), 1400); }
    });
  };

  const shown = money && v !== "" && Number(v) ? new Intl.NumberFormat("es-ES", { maximumFractionDigits: 0 }).format(Number(v)) + " €" : v;
  const cls = `w-full rounded-lg px-2 py-1.5 text-[13.5px] ${numeric ? "text-right tabular-nums" : ""}`;

  if (editing) {
    const common = {
      ref, value: v, onChange: (e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => setV(e.target.value), onBlur: commit,
      onKeyDown: (e: React.KeyboardEvent) => {
        if (e.key === "Escape") { setV(value); setEditing(false); }
        if (e.key === "Enter" && !(multiline && e.shiftKey)) { e.preventDefault(); commit(); }
      },
      className: `${cls} bg-surface border border-brand outline-none`,
    };
    return multiline ? <textarea {...common} rows={3} className={`${common.className} resize-y min-h-16`} /> : <input {...common} inputMode={numeric ? "decimal" : undefined} />;
  }
  return (
    <button
      type="button"
      onClick={() => setEditing(true)}
      title={err ?? (v || undefined)}
      className={`${cls} relative text-left hover:bg-bg-badge/70 transition-colors ${wide ? "min-w-56" : ""} ${state === "error" ? "ring-1 ring-red-400" : ""}`}
    >
      <span className={`block ${multiline ? "line-clamp-2" : "truncate"} ${v ? "" : "text-ink-faint"} ${pending ? "opacity-50" : ""}`}>{shown || placeholder}</span>
      {state === "saved" && <Check size={12} className="absolute right-1 top-1 text-brand" />}
    </button>
  );
}

/** Selector compacto con aspecto de etiqueta. */
export function PillSelect({ value, options, onSave, className = "" }: {
  value: string; options: { value: string; label: string }[]; onSave: Save; className?: string;
}) {
  const [v, setV] = useState(value);
  const [pending, start] = useTransition();
  useEffect(() => setV(value), [value]);
  return (
    <select
      value={v}
      disabled={pending}
      onChange={(e) => {
        const nv = e.target.value, prev = v;
        setV(nv);
        start(async () => { const r = await onSave(nv); if (r.error) { setV(prev); alertSoft(r.error); } });
      }}
      className={`appearance-none cursor-pointer rounded-full px-3 py-1 text-[12.5px] font-medium outline-none text-center ${className} ${pending ? "opacity-60" : ""}`}
    >
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

function alertSoft(msg: string) { console.error(msg); }
