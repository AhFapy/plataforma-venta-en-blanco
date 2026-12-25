import Link from "next/link";
import { requireCsm } from "@/lib/auth";
import { addWeeks, mondayOf, weekLabel } from "@/lib/followup";
import { ONBOARDING_COLS, type Onboarding, type OnboardingFeedback } from "@/lib/onboardings";
import { fmtDateTime } from "@/lib/utils";
import { Assign } from "./Assign";
import { OnboardingBody } from "./OnboardingBody";

export const metadata = { title: "Onboardings" };

export default async function Onboardings({ searchParams }: { searchParams: Promise<{ semana?: string }> }) {
  const { semana } = await searchParams;
  const { supabase } = await requireCsm();
  const week = mondayOf(semana);
  const next = addWeeks(week, 1);
  const [{ data: list }, { data: loose }, { data: fb }, { data: people }] = await Promise.all([
    supabase.from("onboardings").select(ONBOARDING_COLS).not("user_id", "is", null).gte("recorded_at", week).lt("recorded_at", next).order("recorded_at", { ascending: false }),
    supabase.from("onboardings").select(ONBOARDING_COLS).is("user_id", null).order("recorded_at", { ascending: false }),
    supabase.from("onboarding_feedback").select("*"),
    supabase.from("profiles").select("id,full_name").eq("role", "alumno").eq("active", true).order("full_name"),
  ]);
  const rows = (list ?? []) as Onboarding[];
  const orphans = (loose ?? []) as Onboarding[];
  const names = new Map((people ?? []).map((p) => [p.id as string, (p.full_name as string) || "Sin nombre"]));
  const students = [...names].map(([id, name]) => ({ id, name }));
  const feedback = new Map(((fb ?? []) as OnboardingFeedback[]).map((f) => [f.user_id, f]));
  const nav = "rounded-full px-4 py-2 text-sm bg-bg-badge text-ink-muted hover:text-ink";

  return (
    <div className="max-w-3xl space-y-8">
      <div>
        <h1 className="text-[30px] font-semibold tracking-[-0.03em]">Onboardings</h1>
        <p className="text-ink-muted mt-1">Las llamadas de arranque con Javi. Entran solas desde Fathom.</p>
      </div>

      {orphans.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold text-lg tracking-[-0.02em]">Sin asignar</h2>
          {orphans.map((o) => (
            <div key={o.id} className="feed-card p-5 space-y-3">
              <div><p className="font-semibold break-words">{o.title || "Llamada"}</p><p className="text-sm text-ink-muted break-words">{fmtDateTime(o.recorded_at)}{o.invitee ? ` · ${o.invitee}` : ""} · <a className="underline" href={o.fathom_url} target="_blank" rel="noreferrer">ver grabación</a></p></div>
              <Assign id={o.id} students={students} />
            </div>
          ))}
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Link className={nav} href={`/seguimiento/onboardings?semana=${addWeeks(week, -1)}`}>Anterior</Link>
          <p className="font-semibold px-2">{weekLabel(week)}</p>
          {next <= mondayOf() && <Link className={nav} href={`/seguimiento/onboardings?semana=${next}`}>Siguiente</Link>}
        </div>
        {rows.length === 0 && <p className="text-ink-muted">No hay onboardings grabados esta semana.</p>}
        {rows.map((o) => (
          <article key={o.id} className="feed-card p-5 space-y-3">
            <div>
              <Link href={`/seguimiento/${o.user_id}`} className="font-semibold text-[17px] hover:underline">{names.get(o.user_id!) ?? "Alumno"}</Link>
              <p className="text-sm text-ink-muted">{fmtDateTime(o.recorded_at)}{o.duration_min ? ` · ${o.duration_min} min` : ""}</p>
            </div>
            <OnboardingBody o={o} feedback={feedback.get(o.user_id!)} />
          </article>
        ))}
      </section>
    </div>
  );
}
