export const when = (iso: string) => new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Madrid" }).format(new Date(iso));

/** Para el equipo: si al alumno le han salido las normas y si las ha aceptado. */
export function RulesBadge({ r }: { r: { seen_at: string; accepted_at: string | null } | null }) {
  if (r?.accepted_at) return <span className="badge">Normas aceptadas · {when(r.accepted_at)}</span>;
  return <span className="badge !bg-amber-50 !text-amber-800">{r ? `Normas vistas, sin aceptar · ${when(r.seen_at)}` : "Aún no le han salido las normas"}</span>;
}
