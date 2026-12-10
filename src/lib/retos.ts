import { mondaysOfMonth, prevMonth, type Weekly } from "./followup";

// Reglas de los retos mensuales (reunión Ona/Ahmed, 9 dic 2026):
// · Fase 1: quien más roleplays hace cada semana entra en la mentoría grupal de fin de mes (máx. 4). Quien más hace en el mes: 50 €.
// · Fase 2: setter con más llamadas agendadas y closer con más llamadas hechas en el mes → mentoría 1 a 1 con Javi.
// · Fase 3: quien más factura cada semana entra en la mentoría grupal de fin de mes. Fuera quien ya pasa de 3.000 €
//   en el mes y quien estuvo en la grupal de Fase 3 del mes anterior (rotación).
export const FASE3_CAP = 3000;
export const TRIP_MIN = 500;

export type Student = { id: string; name: string; avatar: string | null; phase: number; track: string | null };
export type WeekWin = { week: string; winner: Student | null; value: number };

type Metric = "roleplays" | "booked_calls" | "calls_taken" | "revenue";

function index(weekly: Weekly[]) {
  const m = new Map<string, Weekly>();
  for (const w of weekly) m.set(`${w.user_id}|${w.week_start}`, w);
  return (uid: string, week: string, k: Metric) => Number(m.get(`${uid}|${week}`)?.[k] ?? 0);
}

function top(cands: Student[], val: (s: Student) => number) {
  let best: Student | null = null, bv = 0;
  for (const s of cands) { const v = val(s); if (v > bv || (v === bv && v > 0 && best && s.name.localeCompare(best.name, "es") < 0)) { best = s; bv = v; } }
  return { winner: bv > 0 ? best : null, value: bv };
}

export function monthResults(ym: string, students: Student[], weekly: Weekly[], prevFase3: Set<string> = new Set()) {
  const get = index(weekly);
  const weeks = mondaysOfMonth(ym);
  const sum = (s: Student, k: Metric) => weeks.reduce((a, w) => a + get(s.id, w, k), 0);
  const p1 = students.filter((s) => s.phase === 1);
  const p2 = students.filter((s) => s.phase === 2);
  const p3 = students.filter((s) => s.phase === 3);

  const fase1Weeks: WeekWin[] = weeks.map((w) => ({ week: w, ...top(p1, (s) => get(s.id, w, "roleplays")) }));
  const fase1Month = top(p1, (s) => sum(s, "roleplays"));

  const setter = top(p2.filter((s) => s.track === "setter"), (s) => sum(s, "booked_calls"));
  const closer = top(p2.filter((s) => s.track === "closer"), (s) => sum(s, "calls_taken"));

  const graduated = new Set(p3.filter((s) => sum(s, "revenue") >= FASE3_CAP).map((s) => s.id));
  const eligible3 = p3.filter((s) => !graduated.has(s.id) && !prevFase3.has(s.id));
  const fase3Weeks: WeekWin[] = weeks.map((w) => ({ week: w, ...top(eligible3, (s) => get(s.id, w, "revenue")) }));

  const uniq = (ws: WeekWin[]) => [...new Map(ws.filter((w) => w.winner).map((w) => [w.winner!.id, w.winner!])).values()];
  return {
    weeks, fase1Weeks, fase1Group: uniq(fase1Weeks), fase1Month, setter, closer,
    fase3Weeks, fase3Group: uniq(fase3Weeks), graduated, rotatedOut: p3.filter((s) => prevFase3.has(s.id)),
    sum,
  };
}

/** Calcula la grupal de Fase 3 mes a mes desde `from` para aplicar la rotación hasta `ym`. */
export function fase3Rotation(ym: string, from: string, students: Student[], weekly: Weekly[]) {
  let prev = new Set<string>();
  for (let m = from; m < ym; m = prevMonth(m, 1)) prev = new Set(monthResults(m, students, weekly, prev).fase3Group.map((s) => s.id));
  return prev;
}
