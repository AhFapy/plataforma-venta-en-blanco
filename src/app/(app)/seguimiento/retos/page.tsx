import Link from "next/link";
import { ChevronLeft, ChevronRight, Crown, Dumbbell, Gift, Plane, Phone, TrendingUp, Users } from "lucide-react";
import { requireCsm } from "@/lib/auth";
import { PageHeader } from "@/components/PageHeader";
import { Avatar } from "@/components/Avatar";
import { eur, mondayOf, mondaysOfMonth, monthLabel, prevMonth, weekLabel, type Weekly } from "@/lib/followup";
import { FASE3_CAP, fase3Rotation, monthResults, TRIP_MIN, type Student, type WeekWin } from "@/lib/retos";
import { WeekGrid, type GridRow } from "./WeekGrid";

export const metadata = { title: "Retos" };

export default async function Retos({ searchParams }: { searchParams: Promise<{ mes?: string; semana?: string }> }) {
  const sp = await searchParams;
  const today = mondayOf();
  const ym = /^\d{4}-\d{2}$/.test(sp.mes ?? "") ? sp.mes! : new Date().toISOString().slice(0, 7);
  const weeks = mondaysOfMonth(ym);
  const week = sp.semana && weeks.includes(mondayOf(sp.semana)) ? mondayOf(sp.semana) : weeks.includes(today) ? today : weeks[weeks.length - 1];
  const from = prevMonth(ym, -4);

  const { supabase } = await requireCsm();
  const [{ data: fx }, { data: wk }] = await Promise.all([
    supabase.from("followups").select("user_id,phase,track,revenue,status,profiles!followups_user_id_fkey(full_name,avatar_url)").eq("status", "activo"),
    supabase.from("csm_weekly").select("*").gte("week_start", from + "-01").lte("week_start", weeks[weeks.length - 1]),
  ]);
  type F = { user_id: string; phase: number; track: string | null; revenue: number; profiles: { full_name: string | null; avatar_url: string | null } | null };
  const fs = (fx ?? []) as unknown as F[];
  const students: Student[] = fs
    .map((f) => ({ id: f.user_id, name: f.profiles?.full_name || "—", avatar: f.profiles?.avatar_url ?? null, phase: f.phase, track: f.track }))
    .sort((a, b) => a.name.localeCompare(b.name, "es"));
  const weekly = (wk ?? []) as Weekly[];
  const prev3 = fase3Rotation(ym, from, students, weekly);
  const R = monthResults(ym, students, weekly, prev3);

  const thisWeek = new Map(weekly.filter((w) => w.week_start === week).map((w) => [w.user_id, w]));
  const grid: GridRow[] = students.map((s) => {
    const w = thisWeek.get(s.id);
    return { ...s, roleplays: w?.roleplays ?? 0, booked_calls: w?.booked_calls ?? 0, calls_taken: w?.calls_taken ?? 0, revenue: Number(w?.revenue ?? 0),
      out: s.phase === 3 ? (R.graduated.has(s.id) ? `Pasa de ${eur(FASE3_CAP)} este mes` : prev3.has(s.id) ? "Estuvo en la grupal del mes pasado" : null) : null };
  });

  const trip = fs.filter((f) => Number(f.revenue) >= TRIP_MIN)
    .map((f) => ({ id: f.user_id, name: f.profiles?.full_name || "—", avatar: f.profiles?.avatar_url ?? null, revenue: Number(f.revenue) }))
    .sort((a, b) => b.revenue - a.revenue);

  const nav = (m: string) => `/seguimiento/retos?mes=${m}`;

  return (
    <div className="space-y-8">
      <PageHeader title="Retos del" emphasis="mes.">
        <div className="flex items-center gap-2">
          <Link href={nav(prevMonth(ym, -1))} className="grid place-items-center w-9 h-9 rounded-full bg-bg-badge hover:bg-line" aria-label="Mes anterior"><ChevronLeft size={16} /></Link>
          <span className="min-w-36 text-center font-medium capitalize">{monthLabel(ym)}</span>
          <Link href={nav(prevMonth(ym, 1))} className="grid place-items-center w-9 h-9 rounded-full bg-bg-badge hover:bg-line" aria-label="Mes siguiente"><ChevronRight size={16} /></Link>
        </div>
      </PageHeader>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* Fase 1 */}
        <section className="card p-5 space-y-4 flex flex-col">
          <Head icon={<Dumbbell size={16} />} phase="Fase 1" title="Más roleplays" />
          <Weeks wins={R.fase1Weeks} unit="roleplays" />
          <Prize icon={<Users size={14} />} title="Mentoría grupal de fin de mes" people={R.fase1Group} empty="Aún sin ganadores" />
          <Prize icon={<Gift size={14} />} title="50 € al que más roleplays haga en el mes" people={R.fase1Month.winner ? [R.fase1Month.winner] : []} note={R.fase1Month.winner ? `${R.fase1Month.value} roleplays` : undefined} empty="Aún sin roleplays" />
        </section>

        {/* Fase 2 */}
        <section className="card p-5 space-y-4 flex flex-col">
          <Head icon={<Phone size={16} />} phase="Fase 2" title="Más llamadas" />
          <p className="text-sm text-ink-muted -mt-2">Se cuenta el mes entero. Setters: llamadas agendadas · Closers: llamadas hechas. Sin mirar resultados.</p>
          <Prize icon={<Crown size={14} />} title="Setter · mentoría 1 a 1 con Javi" people={R.setter.winner ? [R.setter.winner] : []} note={R.setter.winner ? `${R.setter.value} agendadas` : undefined} empty="Aún sin llamadas agendadas" />
          <Prize icon={<Crown size={14} />} title="Closer · mentoría 1 a 1 con Javi" people={R.closer.winner ? [R.closer.winner] : []} note={R.closer.winner ? `${R.closer.value} llamadas` : undefined} empty="Aún sin llamadas" />
          {students.some((s) => s.phase === 2 && !s.track) && (
            <p className="text-xs text-amber-800 bg-amber-50 rounded-xl px-3 py-2">Hay alumnos en Fase 2 sin marcar si son setter o closer. No entran en el reto hasta que lo marques en la hoja.</p>
          )}
        </section>

        {/* Fase 3 */}
        <section className="card p-5 space-y-4 flex flex-col">
          <Head icon={<TrendingUp size={16} />} phase="Fase 3" title="Más facturación" />
          <Weeks wins={R.fase3Weeks} unit="€" money />
          <Prize icon={<Users size={14} />} title="Mentoría grupal de fin de mes" people={R.fase3Group} empty="Aún sin ganadores" />
          <p className="text-xs text-ink-faint">No entra quien ya pasa de {eur(FASE3_CAP)} en el mes ni quien estuvo en la grupal del mes anterior{R.rotatedOut.length ? ` (${R.rotatedOut.map((s) => s.name.split(" ")[0]).join(", ")})` : ""}.</p>
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="font-semibold mr-2">Apuntar números</p>
          {weeks.map((w) => (
            <Link key={w} href={`/seguimiento/retos?mes=${ym}&semana=${w}`} className={`rounded-full px-3.5 py-1.5 text-sm ${w === week ? "bg-ink text-bg" : "bg-bg-badge text-ink-muted hover:text-ink"}`}>
              {weekLabel(w)}{w === today ? " · esta" : ""}
            </Link>
          ))}
        </div>
        <WeekGrid key={week} rows={grid} week={week} />
      </section>

      <section className="card p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Plane size={17} className="text-brand" />
          <p className="font-semibold">Viaje de la Academia</p>
          <span className="ml-auto text-sm text-ink-muted">{trip.length} cumplen el requisito</span>
        </div>
        <p className="text-sm text-ink-muted -mt-2">Solo pueden venir los que lleven al menos {eur(TRIP_MIN)} de comisión (campo Facturación de la ficha).</p>
        {trip.length === 0 ? <p className="text-sm text-ink-faint">Nadie todavía.</p> : (
          <div className="flex flex-wrap gap-2">
            {trip.map((t) => (
              <Link key={t.id} href={`/seguimiento/${t.id}`} className="inline-flex items-center gap-2 rounded-full bg-bg-badge pl-1 pr-3 py-1 text-sm hover:bg-line">
                <Avatar name={t.name} url={t.avatar} size={24} /> {t.name} <span className="text-ink-faint tabular-nums">{eur(t.revenue)}</span>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

function Head({ icon, phase, title }: { icon: React.ReactNode; phase: string; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid place-items-center w-8 h-8 rounded-full bg-brand-soft text-brand-deep">{icon}</span>
      <div><p className="label !text-[11.5px] uppercase tracking-[0.06em]">{phase}</p><p className="font-semibold leading-tight">{title}</p></div>
    </div>
  );
}

function Weeks({ wins, unit, money }: { wins: WeekWin[]; unit: string; money?: boolean }) {
  return (
    <ul className="space-y-1.5">
      {wins.map((w, i) => (
        <li key={w.week} className="flex items-center gap-2.5 text-sm rounded-xl bg-surface px-3 py-2 border border-line">
          <span className="text-xs text-ink-faint w-14 shrink-0">Sem. {i + 1}</span>
          {w.winner ? (
            <>
              <Avatar name={w.winner.name} url={w.winner.avatar} size={22} />
              <span className="truncate flex-1">{w.winner.name}</span>
              <span className="tabular-nums text-ink-muted text-xs">{money ? eur(w.value) : `${w.value} ${unit}`}</span>
            </>
          ) : <span className="text-ink-faint flex-1">{weekLabel(w.week)} · sin datos</span>}
        </li>
      ))}
    </ul>
  );
}

function Prize({ icon, title, people, note, empty }: { icon: React.ReactNode; title: string; people: Student[]; note?: string; empty: string }) {
  return (
    <div className="rounded-2xl bg-bg-dark on-dark text-[#f5f4ef] p-4 space-y-2.5">
      <p className="text-[12.5px] font-medium flex items-center gap-1.5 text-[#c5ff5b]">{icon} {title}</p>
      {people.length === 0 ? <p className="text-sm opacity-60">{empty}</p> : (
        <div className="flex flex-wrap gap-2">
          {people.map((p) => (
            <span key={p.id} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 pl-1 pr-2.5 py-0.5 text-sm">
              <Avatar name={p.name} url={p.avatar} size={20} /> {p.name.split(" ").slice(0, 2).join(" ")}
            </span>
          ))}
        </div>
      )}
      {note && <p className="text-xs opacity-60">{note}</p>}
    </div>
  );
}
