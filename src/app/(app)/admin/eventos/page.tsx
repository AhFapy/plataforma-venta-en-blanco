import { requireStaff } from "@/lib/auth";
import type { EventRow } from "@/lib/types";
import { fmtDateTime } from "@/lib/utils";
import { createAdminClient } from "@/lib/supabase/admin";
import { deleteMentoria, deleteRow, saveEvent, saveMentoria } from "../actions";
import { ActionForm, DeleteButton } from "../ActionForm";
import { EventFields, MentoriaFields, type Mentoria } from "../fields";
import { Attendance } from "./Attendance";

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export const metadata = { title: "Directos" };

export default async function AdminEvents() {
  const { supabase } = await requireStaff();
  const [{ data: events }, { data: people }, { data: mentorias }, { data: todos }, { data: fathom }] = await Promise.all([
    // Las mentorías que aún no han sido se gestionan arriba: aquí solo estorban
    supabase.from("events").select("*").is("cancelled_at", null).or(`mentoria_id.is.null,starts_at.lt.${new Date().toISOString()}`).order("starts_at", { ascending: false }).limit(10),
    supabase.from("profiles").select("id,full_name").eq("active", true).eq("role", "alumno").order("full_name"),
    supabase.from("mentorias").select("*").order("weekday").order("at_time"),
    supabase.from("profiles").select("id,full_name").eq("active", true).order("full_name"),
    createAdminClient().from("mentor_fathom").select("user_id"),
  ]);
  const mentores = (todos ?? []).map((p) => ({ id: p.id, name: p.full_name || "—" }));
  const conFathom = new Set((fathom ?? []).map((x) => x.user_id));
  // 10 sesiones × ~100 alumnos queda por debajo del límite de 1000 filas de la API
  const { data: att } = await supabase.from("event_attendance").select("event_id,user_id").in("event_id", (events ?? []).map((e) => e.id));
  const byEvent = new Map<string, string[]>();
  for (const a of att ?? []) byEvent.set(a.event_id, [...(byEvent.get(a.event_id) ?? []), a.user_id]);
  const now = Date.now();

  return (
    <div className="space-y-8">
      <section className="space-y-3">
        <div>
          <h2 className="text-lg font-semibold tracking-[-0.02em]">Mentorías semanales</h2>
          <p className="text-sm text-ink-muted mt-1">Se repiten cada semana con el mismo enlace. La grabación se publica sola al terminar.</p>
        </div>
        {((mentorias ?? []) as Mentoria[]).map((m) => {
          const mentor = mentores.find((p) => p.id === m.mentor_id)?.name ?? "—";
          // Javi y Ahmed ya mandan sus grabaciones al panel
          const conectado = conFathom.has(m.mentor_id) || /^(ahmed mirza|javier marco)$/i.test(mentor);
          return (
            <details key={m.id} className="card p-5">
              <summary className="cursor-pointer">
                <span className="font-medium">{m.title}</span>
                <span className="text-sm text-ink-muted ml-3">{DIAS[m.weekday - 1]}, {m.at_time.slice(0, 5)} · {mentor}</span>
                <span className={`text-xs ml-3 ${conectado ? "text-ink-faint" : "text-red-700"}`}>{!m.active ? "parada" : conectado ? "Fathom conectado" : "sin conectar Fathom"}</span>
              </summary>
              <div className="mt-5 space-y-6">
                <ActionForm action={saveMentoria}><MentoriaFields m={m} mentores={mentores} /></ActionForm>
                <DeleteButton onDelete={deleteMentoria.bind(null, m.id)} label="Borrar mentoría" />
              </div>
            </details>
          );
        })}
        <details className="card p-5">
          <summary className="cursor-pointer font-medium">Añadir mentoría</summary>
          <div className="mt-5"><ActionForm action={saveMentoria} submit="Crear mentoría" resetOnOk><MentoriaFields mentores={mentores} /></ActionForm></div>
        </details>
      </section>

      <section className="card p-6">
        <p className="label mb-4">Nueva sesión</p>
        <ActionForm action={saveEvent} submit="Crear sesión" resetOnOk><EventFields /></ActionForm>
      </section>

      <div className="space-y-3">
        {((events ?? []) as EventRow[]).map((e) => {
          const past = new Date(e.starts_at).getTime() < now;
          return (
            <details key={e.id} className="card p-5">
              <summary className="cursor-pointer">
                <span className="font-medium">{e.title}</span>
                <span className="text-sm text-ink-muted ml-3 capitalize">{fmtDateTime(e.starts_at)}</span>
                {past && <span className="text-xs text-ink-faint ml-3">{byEvent.get(e.id)?.length ?? 0} asistentes{e.recording_url ? "" : " · sin grabación"}</span>}
              </summary>
              <div className="mt-5 space-y-6">
                <ActionForm action={saveEvent}><EventFields e={e} /></ActionForm>
                {past && <Attendance eventId={e.id} people={(people ?? []).map((p) => ({ id: p.id, name: p.full_name || "—" }))} initial={byEvent.get(e.id) ?? []} />}
                <DeleteButton onDelete={deleteRow.bind(null, "events", e.id)} label="Borrar sesión" />
              </div>
            </details>
          );
        })}
      </div>
    </div>
  );
}
