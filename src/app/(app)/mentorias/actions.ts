"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";
import { madridToUtc } from "@/lib/madrid";
import { createAdminClient } from "@/lib/supabase/admin";

const FATHOM = "https://api.fathom.ai/external/v1/webhooks";
const SITIO = "https://alumnos.trudsales.com";

/** Conecta el Fathom de quien lo pide. La clave se usa una vez para crear el aviso y no se guarda. */
export async function conectarFathom(f: FormData): Promise<{ ok?: boolean; error?: string; msg?: string }> {
  const { profile } = await requireMember();
  const db = createAdminClient();
  const { count } = await db.from("mentorias").select("id", { count: "exact", head: true }).eq("mentor_id", profile.id).eq("active", true);
  if (!count) return { error: "Solo para mentores" };
  const clave = String(f.get("clave") ?? "").trim();
  if (clave.length < 20 || /\s/.test(clave)) return { error: "Esa clave no parece completa. Cópiala otra vez en Fathom." };
  const cabeceras = { "X-Api-Key": clave, "Content-Type": "application/json" };

  const r = await fetch(FATHOM, {
    method: "POST",
    headers: cabeceras,
    body: JSON.stringify({ destination_url: `${SITIO}/api/webhooks/mentorias/${profile.id}`, triggered_for: ["my_recordings"], include_transcript: true, include_summary: false, include_action_items: false, include_crm_matches: false }),
  }).catch(() => null);
  if (!r) return { error: "Fathom no responde. Prueba en unos minutos." };
  if (r.status === 401 || r.status === 403) return { error: "Fathom no reconoce esa clave. Cópiala otra vez." };
  const w = (await r.json().catch(() => null)) as { id?: string; secret?: string; webhook_secret?: string } | null;
  const secret = w?.secret ?? w?.webhook_secret;
  if (!r.ok || !secret) { console.error("fathom webhook", r.status); return { error: `Fathom no ha dejado conectarlo (${r.status}). Avisa a Ahmed.` }; }

  const { data: antes } = await db.from("mentor_fathom").select("webhook_id").eq("user_id", profile.id).maybeSingle();
  const { error } = await db.from("mentor_fathom").upsert({ user_id: profile.id, webhook_id: w?.id ?? null, secret, connected_at: new Date().toISOString(), last_at: null });
  // El que sobra se borra: el viejo si todo fue bien, el nuevo si no se pudo guardar
  const sobra = error ? w?.id : antes?.webhook_id;
  if (sobra) await fetch(`${FATHOM}/${sobra}`, { method: "DELETE", headers: cabeceras }).catch(() => null);
  if (error) return { error: "No se ha podido guardar. Prueba otra vez." };
  revalidatePath("/mentorias");
  return { ok: true, msg: "Conectado" };
}

type R = { ok?: boolean; error?: string; msg?: string };
const fin = (data: unknown, error: { message: string } | null, msg: string): R => {
  if (error) { console.error("mentorias", error.message); return { error: "No se ha podido guardar. Prueba otra vez." }; }
  if (data) return { error: String(data) };
  revalidatePath("/", "layout");
  return { ok: true, msg };
};

/** El día y la hora de siempre. Quién puede, lo comprueba la base. */
export async function cambiarHorario(f: FormData): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("mentoria_horario", { p_mentoria: String(f.get("id")), p_weekday: Number(f.get("weekday")), p_time: String(f.get("at_time") ?? "") || null, p_minutes: Number(f.get("minutes")) });
  return fin(data, error, "Horario cambiado. Hemos avisado a los alumnos.");
}

export async function moverSesion(f: FormData): Promise<R> {
  const { supabase } = await requireMember();
  const cuando = String(f.get("starts_at") ?? "");
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(cuando)) return { error: "Elige día y hora" };
  const { data, error } = await supabase.rpc("mentoria_mover", { p_event: String(f.get("id")), p_nuevo: madridToUtc(cuando) });
  return fin(data, error, "Cambiada. Hemos avisado a los alumnos.");
}

export async function cancelarSesion(id: string): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("mentoria_mover", { p_event: id });
  return fin(data, error, "Cancelada");
}
