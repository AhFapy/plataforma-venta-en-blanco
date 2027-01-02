import { Check, ExternalLink, Video } from "lucide-react";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/PageHeader";
import { requireMember } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { fmtDateTime } from "@/lib/utils";
import { ActionForm, Field } from "../admin/ActionForm";
import { toLocalMadrid } from "../admin/fields";
import { cambiarHorario, conectarFathom } from "./actions";
import { Sesion } from "./Sesion";

export const metadata = { title: "Tus mentorías" };

const DIAS = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

// Estas dos cuentas ya mandan sus grabaciones al panel: de ahí salen las suyas
const YA_CONECTADAS = ["ahmedmirza@trudsales.com", "javiermarco@trudsales.com"];

/** Para quien da una mentoría: su enlace, su horario y su Fathom. */
export default async function Mentorias() {
  const { profile } = await requireMember();
  const db = createAdminClient();
  const [{ data: mias }, { data: fathom }, { data: proximas }] = await Promise.all([
    db.from("mentorias").select("id,title,meeting_url,weekday,at_time,minutes").eq("mentor_id", profile.id).eq("active", true).order("weekday"),
    db.from("mentor_fathom").select("connected_at").eq("user_id", profile.id).maybeSingle(),
    db.from("events").select("id,mentoria_id,starts_at,slot_at,cancelled_at").eq("mentor_id", profile.id).gt("starts_at", new Date().toISOString()).order("starts_at").limit(20),
  ]);
  if (!mias?.length) redirect("/eventos");
  const conectado = Boolean(fathom) || YA_CONECTADAS.includes(profile.email.toLowerCase());

  return (
    <div className="fade-in space-y-6 max-w-2xl">
      <PageHeader title="Tus" emphasis="mentorías." />
      {mias.map((m) => (
        <section key={m.id} className="card p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <h2 className="text-lg font-semibold tracking-[-0.02em]">{m.title}</h2>
              <p className="text-sm text-ink-muted">{DIAS[m.weekday - 1]} a las {m.at_time.slice(0, 5)} · {m.minutes} min · hora España</p>
            </div>
            <a href={m.meeting_url} target="_blank" rel="noreferrer" className="btn btn-dark"><Video size={16} /> Entrar</a>
          </div>
          <div>
            <h3 className="font-medium">Próximas sesiones</h3>
            <p className="text-sm text-ink-muted">Cambia o cancela solo una, sin tocar las demás.</p>
            <ul className="mt-3 space-y-2">
              {(proximas ?? []).filter((e) => e.mentoria_id === m.id).map((e) => <Sesion key={`${e.id}${e.starts_at}${e.cancelled_at}`} id={e.id} cuando={fmtDateTime(e.starts_at)} local={toLocalMadrid(e.starts_at)} cancelada={Boolean(e.cancelled_at)} movida={e.starts_at !== e.slot_at} />)}
            </ul>
          </div>
          <details>
            <summary className="cursor-pointer font-medium min-h-11 flex items-center underline underline-offset-4">Cambiar el horario de todas las semanas</summary>
            <ActionForm action={cambiarHorario} submit="Cambiar horario" confirmText="Se cambian todas las sesiones futuras, también las que hayas movido o cancelado, y se avisa a los alumnos. ¿Seguimos?" className="mt-3">
              <input type="hidden" name="id" value={m.id} />
              <div className="grid sm:grid-cols-3 gap-4">
                <Field label="Día">
                  <select name="weekday" className="input" defaultValue={m.weekday}>{DIAS.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</select>
                </Field>
                <Field label="Hora (España)"><input name="at_time" type="time" className="input" defaultValue={m.at_time.slice(0, 5)} required /></Field>
                <Field label="Minutos"><input name="minutes" type="number" min={15} max={240} step={5} className="input" defaultValue={m.minutes} required /></Field>
              </div>
            </ActionForm>
          </details>
        </section>
      ))}
      <section className="card p-6">
        <h2 className="text-lg font-semibold tracking-[-0.02em]">Tu Fathom</h2>
        {conectado ? (
          <p className="mt-2 flex items-start gap-2 text-sm"><Check size={18} className="text-brand shrink-0" /> Conectado. Graba la sesión con Fathom y, al terminar, se sube sola a la plataforma.</p>
        ) : (
          <>
            <p className="mt-2 text-sm text-ink-muted">Conéctalo una vez y tus mentorías se subirán solas. Del resto de tus llamadas no se guarda nada.</p>
            <ol className="mt-4 space-y-2 text-sm list-decimal pl-5">
              <li><a href="https://fathom.video/api_settings/new" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 underline underline-offset-4">Abre los ajustes de Fathom <ExternalLink size={14} /></a></li>
              <li>Pulsa «Generate API Key» y copia la clave.</li>
              <li>Pégala aquí abajo.</li>
            </ol>
            <ActionForm action={conectarFathom} submit="Conectar" resetOnOk className="mt-5">
              <Field label="Clave de Fathom" hint="Se usa una sola vez para conectar y no se guarda."><input name="clave" type="password" autoComplete="off" className="input" required /></Field>
            </ActionForm>
          </>
        )}
      </section>
    </div>
  );
}
