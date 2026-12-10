"use client";

import { Avatar } from "@/components/Avatar";
import { PHASES } from "@/lib/followup";
import { patchWeekly } from "../actions";
import { EditCell } from "../cells";

export type GridRow = {
  id: string; name: string; avatar: string | null; phase: number; track: string | null;
  roleplays: number; booked_calls: number; calls_taken: number; revenue: number; out: string | null;
};

type Col = { key: "roleplays" | "booked_calls" | "calls_taken" | "revenue"; label: string; money?: boolean };
const COLS: Record<number, Col[]> = {
  1: [{ key: "roleplays", label: "Roleplays" }],
  2: [{ key: "booked_calls", label: "Agendadas (setter)" }, { key: "calls_taken", label: "Llamadas hechas (closer)" }],
  3: [{ key: "revenue", label: "Facturación de la semana", money: true }],
};

export function WeekGrid({ rows, week }: { rows: GridRow[]; week: string }) {
  return (
    <div className="grid gap-4 lg:grid-cols-3 items-start">
      {PHASES.map((p) => {
        const list = rows.filter((r) => r.phase === p.n);
        const cols = COLS[p.n];
        return (
          <div key={p.n} className="card overflow-hidden">
            <div className="px-4 py-3 border-b border-line flex items-baseline gap-2">
              <p className="font-semibold">{p.label}</p>
              <p className="text-xs text-ink-muted">{p.short}</p>
              <span className="ml-auto text-xs text-ink-faint tabular-nums">{list.length}</span>
            </div>
            {list.length === 0 ? <p className="p-4 text-sm text-ink-faint">Nadie en esta fase. Se cambia desde la hoja.</p> : (
              <table className="w-full text-[13.5px]">
                <thead>
                  <tr className="text-[11px] uppercase tracking-[0.06em] text-ink-faint">
                    <th className="text-left font-semibold px-4 py-2">Alumno</th>
                    {cols.map((c) => <th key={c.key} className="text-right font-semibold px-2 py-2 w-24">{c.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {list.map((r) => (
                    <tr key={r.id} className="border-t border-line">
                      <td className="px-4 py-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar name={r.name} url={r.avatar} size={24} />
                          <div className="min-w-0">
                            <p className="truncate">{r.name}</p>
                            {(r.out || (p.n === 2 && r.track)) && (
                              <p className={`text-[11px] ${r.out ? "text-amber-700" : "text-ink-faint"}`}>{r.out ?? (r.track === "setter" ? "Setter" : "Closer")}</p>
                            )}
                          </div>
                        </div>
                      </td>
                      {cols.map((c) => {
                        const dim = p.n === 2 && r.track && ((c.key === "booked_calls" && r.track !== "setter") || (c.key === "calls_taken" && r.track !== "closer"));
                        return (
                          <td key={c.key} className={`px-1 ${dim ? "opacity-35" : ""}`}>
                            <EditCell value={r[c.key] ? String(r[c.key]) : ""} placeholder="0" numeric money={c.money} onSave={(v) => patchWeekly(r.id, week, c.key, v)} />
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        );
      })}
    </div>
  );
}
