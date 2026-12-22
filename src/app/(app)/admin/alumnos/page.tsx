import Link from "next/link";
import { requireStudentsViewer } from "@/lib/auth";
import { fmtDate, timeAgo } from "@/lib/utils";
import { getStudents } from "../students";
import { inviteStudents } from "../actions";
import { ActionForm, Field } from "../ActionForm";
import { MemberControls } from "./MemberControls";
import { CirculoToggle } from "./CirculoToggle";

export const metadata = { title: "Alumnos" };

export default async function AdminStudents({ searchParams }: { searchParams: Promise<{ q?: string; c?: string; v?: string }> }) {
  const { q, c, v } = await searchParams;
  const { supabase, profile } = await requireStudentsViewer();
  const isAdmin = profile.role === "admin";
  const readOnly = profile.role === "csm";
  const all = await getStudents(supabase);
  const soloCirculo = isAdmin && v === "circulo";
  let rows = soloCirculo ? all.filter((r) => r.circulo) : all;
  if (q) { const t = q.toLowerCase(); rows = rows.filter((r) => (r.full_name ?? "").toLowerCase().includes(t) || r.email.includes(t)); }
  if (c) rows = rows.filter((r) => r.cohort === c);
  const cohorts = [...new Set(all.map((r) => r.cohort).filter(Boolean))].sort().reverse() as string[];

  return (
    <div className="space-y-8">
      {isAdmin && (
        <section className="card p-6">
          <p className="label mb-4">Dar de alta alumnos</p>
          <ActionForm action={inviteStudents} submit="Dar de alta" resetOnOk>
            <div className="grid sm:grid-cols-[1fr_200px] gap-4">
              <Field label="Uno por línea: email, nombre, teléfono" hint="Nombre y teléfono opcionales. Entran con código al email; no se les envía nada automáticamente.">
                <textarea name="lines" className="input min-h-28 font-mono text-sm" placeholder={"ana@email.com, Ana López, +34600000000\njuan@email.com"} />
              </Field>
              <Field label="Promoción" hint="Por defecto, el mes actual">
                <input name="cohort" className="input" placeholder={new Date().toISOString().slice(0, 7)} />
              </Field>
            </div>
          </ActionForm>
        </section>
      )}

      {isAdmin && (
        <div className="flex gap-2">
          {[
            { href: "/admin/alumnos", label: "Todos", n: all.length, on: !soloCirculo },
            { href: "/admin/alumnos?v=circulo", label: "Círculo privado", n: all.filter((r) => r.circulo).length, on: soloCirculo },
          ].map((t) => (
            <Link key={t.href} href={t.href} className={`rounded-full px-4 py-2 text-sm ${t.on ? "bg-ink text-bg" : "bg-bg-badge text-ink-muted hover:text-ink"}`}>
              {t.label} <span className="tabular-nums opacity-60">{t.n}</span>
            </Link>
          ))}
        </div>
      )}

      <form className="flex flex-wrap gap-3">
        {soloCirculo && <input type="hidden" name="v" value="circulo" />}
        <input name="q" defaultValue={q} placeholder="Buscar nombre o email" className="input !w-64" />
        <select name="c" defaultValue={c ?? ""} className="input !w-44">
          <option value="">Todas las promociones</option>
          {cohorts.map((co) => <option key={co}>{co}</option>)}
        </select>
        <button className="btn btn-ghost">Filtrar</button>
        <span className="self-center text-sm text-ink-muted">{rows.length} personas</span>
      </form>

      <div className="card overflow-x-auto">
        <table className="w-full text-sm min-w-[820px]">
          <thead className="text-left">
            <tr className="border-b border-line">
              {["Alumno", "Promoción", "Alta", "Última vez", "Progreso", "Puntos", ...(isAdmin ? ["Círculo privado"] : []), ""].map((h) => <th key={h} className="label font-normal px-4 py-3">{h}</th>)}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className={r.active ? "" : "opacity-50"}>
                <td className="px-4 py-3">
                  <Link href={`/admin/alumnos/${r.id}`} className="font-medium hover:text-brand">{r.full_name || "—"}</Link> <p className="inline">{r.role !== "alumno" && <span className="badge !py-0 !text-[10px] ml-1">{r.role}</span>}</p>
                  <p className="text-xs text-ink-faint">{r.email}</p>
                  {r.risk && <p className="text-xs text-red-700 mt-0.5">{r.risk}</p>}
                </td>
                <td className="px-4 py-3">{r.cohort ?? "—"}</td>
                <td className="px-4 py-3 whitespace-nowrap">{fmtDate(r.enrolled_at)}</td>
                <td className="px-4 py-3 whitespace-nowrap">{r.last_seen_at ? timeAgo(r.last_seen_at) : "Nunca"}</td>
                <td className="px-4 py-3 tabular-nums">{r.done}/{r.total}</td>
                <td className="px-4 py-3 tabular-nums">{r.points}</td>
                {isAdmin && <td className="px-4 py-3">{r.role === "admin" ? <span className="text-xs text-ink-faint">Admin</span> : <CirculoToggle id={r.id} name={r.full_name || r.email} on={r.circulo} />}</td>}
                <td className="px-4 py-3">{!readOnly && <MemberControls id={r.id} active={r.active} role={r.role} cohort={r.cohort} isAdmin={isAdmin} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
