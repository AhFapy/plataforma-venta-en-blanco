import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { addWeeks, dueCheckins, mondayOf, weekLabel, type Overview } from "@/lib/followup";
import { CopyReport } from "./CopyReport";

export const metadata = { title: "Reunión · Seguimiento" };

const DAY = 86_400_000;

/** Los datos que Ona lleva a la reunión CSM. Salen solos; ella añade sensaciones y puntos de mejora. */
export default async function Meeting() {
  const { supabase } = await requireCsm();
  const since = new Date(Date.now() - 7 * DAY).toISOString();
  const week = addWeeks(mondayOf(), -1);
  const [{ data: students }, { data: ov }, { data: fu }, { data: weekly }, { count: checkins }] = await Promise.all([
    supabase.from("profiles").select("id,full_name,last_seen_at,created_at").eq("role", "alumno").eq("active", true).order("full_name"),
    supabase.rpc("followup_overview"),
    supabase.from("followups").select("user_id,objective_met,objective_met_at,testimonial,testimonial_requested_at,status"),
    supabase.from("csm_weekly").select("user_id").eq("week_start", week).eq("contacted", true),
    supabase.from("checkins").select("id", { count: "exact", head: true }).gte("created_at", since),
  ]);
  const all = students ?? [];
  const follow = ((ov ?? []) as Overview[]).filter((o) => o.status === "activo");
  const name = new Map(all.map((s) => [s.id as string, (s.full_name as string) || "—"]));
  const names = (xs: (string | null)[]) => xs.map((x) => x || "—").sort((a, b) => a.localeCompare(b, "es"));

  const seen = all.filter((s) => s.last_seen_at && s.last_seen_at >= since);
  const never = all.filter((s) => !s.last_seen_at);
  const met = (fu ?? []).filter((f) => f.objective_met && f.objective_met_at && String(f.objective_met_at) >= since.slice(0, 10));
  const rows: { label: string; value: string; who?: string[] }[] = [
    { label: "Han entrado en los últimos 7 días", value: `${seen.length} de ${all.length}` },
    { label: "En seguimiento y 7 días o más sin entrar", value: "", who: names(follow.filter((o) => o.inactive_days >= 7).map((o) => o.full_name)) },
    { label: "No han entrado nunca", value: "", who: names(never.map((s) => s.full_name)) },
    { label: "Alumnos nuevos en 7 días", value: "", who: names(all.filter((s) => s.created_at >= since).map((s) => s.full_name)) },
    { label: `Contactados en la ronda del ${weekLabel(week)}`, value: `${weekly?.length ?? 0} de ${follow.length}` },
    { label: "Check-ins apuntados en 7 días", value: String(checkins ?? 0) },
    { label: "Con check-in atrasado", value: "", who: names(follow.filter((o) => dueCheckins(o).some((d) => d.overdue)).map((o) => o.full_name)) },
    { label: "En riesgo", value: "", who: names(follow.filter((o) => o.at_risk).map((o) => o.full_name)) },
    { label: "Objetivos cumplidos en 7 días", value: "", who: names(met.map((f) => name.get(f.user_id) ?? null)) },
    { label: "Testimonios pendientes de grabar con Javi", value: "", who: names((fu ?? []).filter((f) => f.testimonial_requested_at && f.testimonial !== "hecho").map((f) => name.get(f.user_id) ?? null)) },
  ];
  const text = rows.map((r) => `${r.label}: ${r.who ? r.who.length + (r.who.length ? ` (${r.who.join(", ")})` : "") : r.value}`).join("\n")
    + "\n\nSensaciones:\n\nPuntos de mejora:\n\nPuntos adicionales:\n";

  return (
    <div className="space-y-6 max-w-3xl">
      <PageHeader title="Datos para la" emphasis="reunión."><CopyReport text={text} /></PageHeader>
      <div className="card divide-y divide-line">
        {rows.map((r) => (
          <div key={r.label} className="p-4">
            {r.who && r.who.length > 0 ? (
              <details>
                <summary className="cursor-pointer flex items-baseline justify-between gap-4 min-h-6"><span className="text-[15px]">{r.label}</span><b className="tabular-nums">{r.who.length}</b></summary>
                <p className="mt-2 text-sm text-ink-muted break-words">{r.who.join(", ")}</p>
              </details>
            ) : (
              <p className="flex items-baseline justify-between gap-4"><span className="text-[15px]">{r.label}</span><b className="tabular-nums whitespace-nowrap">{r.who ? 0 : r.value}</b></p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
