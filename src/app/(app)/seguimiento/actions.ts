"use server";

import { revalidatePath } from "next/cache";
import { requireCsm } from "@/lib/auth";

type R = { ok?: boolean; error?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();
const int = (f: FormData, k: string) => { const v = parseInt(s(f, k), 10); return Number.isFinite(v) && v >= 0 ? v : 0; };

export async function saveFollowup(userId: string, f: FormData): Promise<R> {
  const { supabase } = await requireCsm();
  const risk = s(f, "at_risk_manual");
  const sessions = s(f, "sessions_manual");
  const revenue = Number(s(f, "revenue").replace(",", "."));
  const patch = {
    start_date: s(f, "start_date") || undefined,
    goals_3m: s(f, "goals_3m") || null,
    quick_wins: s(f, "quick_wins") || null,
    stage_goals: s(f, "stage_goals") || null,
    active_projects: int(f, "active_projects"),
    projects_notes: s(f, "projects_notes") || null,
    revenue: Number.isFinite(revenue) && revenue >= 0 ? revenue : 0,
    interviews: int(f, "interviews"),
    job_applications: int(f, "job_applications"),
    sessions_manual: sessions === "" ? null : int(f, "sessions_manual"),
    at_risk_manual: risk === "si" ? true : risk === "no" ? false : null,
    guarantee: s(f, "guarantee") === "si",
    testimonial: s(f, "testimonial") === "hecho" ? "hecho" : "pendiente",
    offboarding: ["pendiente", "agendado", "hecho"].includes(s(f, "offboarding")) ? s(f, "offboarding") : "pendiente",
    status: s(f, "status") === "finalizado" ? "finalizado" : "activo",
    onboarding_done: s(f, "onboarding_done") === "si",
    whatsapp_group: s(f, "whatsapp_group") === "si",
    notes: s(f, "notes") || null,
    objective_due: s(f, "objective_due") || null,
    objective_met: s(f, "objective_met") === "si",
  };
  const { error } = await supabase.from("followups").update(patch).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function addCheckin(userId: string, f: FormData): Promise<R> {
  const { supabase, profile } = await requireCsm();
  const notes = s(f, "notes");
  if (!notes) return { error: "Escribe las notas del check-in" };
  const { error } = await supabase.from("checkins").insert({
    user_id: userId, stage: s(f, "stage") || "extra", checkin_date: s(f, "checkin_date") || undefined, notes, author_id: profile.id,
  });
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function startFollowup(f: FormData): Promise<R> {
  const { supabase } = await requireCsm();
  const userId = s(f, "user_id");
  if (!userId) return { error: "Elige un alumno" };
  const { error } = await supabase.from("followups").insert({ user_id: userId, start_date: s(f, "start_date") || undefined });
  if (error) return { error: error.code === "23505" ? "Ya está en seguimiento" : error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function moderateTestimonial(id: string, action: "publicar" | "devolver" | "rechazar" | "despublicar", note?: string): Promise<R> {
  const { supabase } = await requireCsm();
  const status = action === "publicar" ? "publicado" : action === "devolver" ? "borrador" : action === "rechazar" ? "rechazado" : "enviado";
  const { error } = await supabase.from("testimonials").update({ status, review_note: note?.trim() || null }).eq("id", id);
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  revalidatePath("/testimonios");
  return { ok: true };
}

export async function requestTestimonial(userId: string, note?: string): Promise<R> {
  const { supabase } = await requireCsm();
  const { data, error } = await supabase.rpc("request_testimonial", { p_user: userId, p_note: note?.trim() || null });
  if (error) return { error: "No se ha podido avisar" };
  if (data) return { error: data as string };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function testimonialDone(userId: string): Promise<R> {
  const { supabase } = await requireCsm();
  const { error } = await supabase.from("followups").update({ testimonial: "hecho" }).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function createCsmEvent(f: FormData): Promise<R> {
  const { supabase } = await requireCsm();
  const title = s(f, "title");
  if (!title) return { error: "Ponle nombre al evento" };
  const { error } = await supabase.from("csm_events").insert({ title, event_date: s(f, "event_date") || null });
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

export async function toggleCsmAttendance(eventId: string, userId: string, attended: boolean): Promise<R> {
  const { supabase } = await requireCsm();
  const { error } = attended
    ? await supabase.from("csm_event_attendance").upsert({ event_id: eventId, user_id: userId })
    : await supabase.from("csm_event_attendance").delete().eq("event_id", eventId).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

// ───── Hoja: edición en línea ─────
/** "1.500", "1500,5", "12.5" → número. Punto seguido de 3 cifras = miles. */
function parseEs(v: string) {
  let t = v.trim().replace(/[€\s]/g, "") || "0";
  if (t.includes(",")) t = t.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, "");
  return Number(t);
}
const SHEET_FIELDS = ["phase", "track", "goals_3m", "needs", "city", "active_projects", "revenue"] as const;
type SheetField = (typeof SHEET_FIELDS)[number];

export async function patchFollowupField(userId: string, field: SheetField, raw: string): Promise<R> {
  if (!SHEET_FIELDS.includes(field)) return { error: "Campo no válido" };
  const { supabase } = await requireCsm();
  const v = raw.trim();
  let value: string | number | null;
  if (field === "phase") { const n = Number(v); if (![1, 2, 3].includes(n)) return { error: "Fase no válida" }; value = n; }
  else if (field === "track") value = v === "setter" || v === "closer" ? v : null;
  else if (field === "active_projects") { const n = parseInt(v || "0", 10); if (!Number.isFinite(n) || n < 0) return { error: "Número no válido" }; value = n; }
  else if (field === "revenue") { const n = parseEs(v); if (!Number.isFinite(n) || n < 0) return { error: "Importe no válido" }; value = n; }
  else value = v ? v.slice(0, 2000) : null;
  const { error } = await supabase.from("followups").update({ [field]: value }).eq("user_id", userId);
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}

const WEEK_FIELDS = ["contacted", "reply", "roleplays", "booked_calls", "calls_taken", "revenue"] as const;
type WeekField = (typeof WEEK_FIELDS)[number];

export async function patchWeekly(userId: string, weekStart: string, field: WeekField, raw: string | boolean): Promise<R> {
  if (!WEEK_FIELDS.includes(field)) return { error: "Campo no válido" };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(weekStart)) return { error: "Semana no válida" };
  const { supabase } = await requireCsm();
  let value: string | number | boolean | null;
  if (field === "contacted") value = raw === true || raw === "true";
  else if (field === "reply") { const t = String(raw).trim(); value = t ? t.slice(0, 2000) : null; }
  else {
    const n = parseEs(String(raw));
    if (!Number.isFinite(n) || n < 0) return { error: "Número no válido" };
    value = field === "revenue" ? n : Math.round(n);
  }
  const { error } = await supabase.from("csm_weekly")
    .upsert({ user_id: userId, week_start: weekStart, [field]: value }, { onConflict: "user_id,week_start" });
  if (error) return { error: error.message };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}
