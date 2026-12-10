import Link from "next/link";
import { MapPin, Sparkles } from "lucide-react";
import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/Avatar";

export const metadata = { title: "Zonas" };

const QUEDADA_MIN = 5;
const norm = (c: string) => c.trim().replace(/\s+/g, " ").toLocaleLowerCase("es").replace(/(^|\s|-)\p{L}/gu, (m) => m.toLocaleUpperCase("es"));

export default async function Zonas() {
  const { supabase } = await requireCsm();
  const { data } = await supabase.from("followups")
    .select("user_id,city,phase,profiles!followups_user_id_fkey(full_name,avatar_url)").eq("status", "activo");
  type F = { user_id: string; city: string | null; phase: number; profiles: { full_name: string | null; avatar_url: string | null } | null };
  const rows = (data ?? []) as unknown as F[];
  const groups = new Map<string, F[]>();
  const none: F[] = [];
  for (const r of rows) {
    if (!r.city?.trim()) { none.push(r); continue; }
    const k = norm(r.city);
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  const cities = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "es"));
  const max = Math.max(1, ...cities.map(([, l]) => l.length));

  return (
    <div className="space-y-8">
      <PageHeader title="Dónde están los" emphasis="alumnos." />
      <p className="text-ink-muted -mt-6 max-w-2xl">Para organizar quedadas presenciales por zona. Si un grupo junta {QUEDADA_MIN} alumnos o más en una quedada, se llevan premio. La ciudad se apunta en la hoja.</p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {cities.map(([city, list]) => {
          const ready = list.length >= QUEDADA_MIN;
          return (
            <section key={city} className={`card p-5 space-y-4 ${ready ? "!bg-bg-dark on-dark text-[#f5f4ef] !border-transparent" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`grid place-items-center w-9 h-9 rounded-full ${ready ? "bg-[#c5ff5b] text-[#0a0a0a]" : "bg-brand-soft text-brand-deep"}`}><MapPin size={16} /></span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-lg leading-tight truncate">{city}</p>
                  <p className={`text-sm ${ready ? "opacity-70" : "text-ink-muted"}`}>{list.length} {list.length === 1 ? "alumno" : "alumnos"}</p>
                </div>
                {ready && <span className="inline-flex items-center gap-1 rounded-full bg-[#c5ff5b] text-[#0a0a0a] px-2.5 py-1 text-[11.5px] font-semibold"><Sparkles size={12} /> Quedada con premio</span>}
              </div>
              <div className={`h-1.5 rounded-full overflow-hidden ${ready ? "bg-white/10" : "bg-bg-badge"}`}>
                <div className={`h-full rounded-full ${ready ? "bg-[#c5ff5b]" : "bg-brand"}`} style={{ width: `${(list.length / max) * 100}%` }} />
              </div>
              <div className="flex flex-wrap gap-1.5">
                {list.map((r) => (
                  <Link key={r.user_id} href={`/seguimiento/${r.user_id}`} className={`inline-flex items-center gap-1.5 rounded-full pl-0.5 pr-2.5 py-0.5 text-[13px] ${ready ? "bg-white/10 hover:bg-white/15" : "bg-bg-badge hover:bg-line"}`}>
                    <Avatar name={r.profiles?.full_name} url={r.profiles?.avatar_url} size={20} />
                    {(r.profiles?.full_name || "—").split(" ").slice(0, 2).join(" ")}
                    <span className="opacity-50 text-[11px]">F{r.phase}</span>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
        {cities.length === 0 && <p className="text-ink-muted">Aún no hay ciudades apuntadas. Añádelas en la columna Ciudad de la hoja.</p>}
      </div>

      {none.length > 0 && (
        <section className="card p-5 space-y-3">
          <p className="font-semibold">Sin ciudad <span className="text-ink-muted font-normal">· {none.length}</span></p>
          <div className="flex flex-wrap gap-1.5">
            {none.map((r) => (
              <Link key={r.user_id} href={`/seguimiento/${r.user_id}`} className="inline-flex items-center gap-1.5 rounded-full bg-bg-badge pl-0.5 pr-2.5 py-0.5 text-[13px] hover:bg-line">
                <Avatar name={r.profiles?.full_name} url={r.profiles?.avatar_url} size={20} />
                {(r.profiles?.full_name || "—").split(" ").slice(0, 2).join(" ")}
              </Link>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
