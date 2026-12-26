// Onboardings de Venta en Blanco: recibe el webhook de la cuenta de Fathom de Javi.
// Firma Standard Webhooks con FATHOM_WEBHOOK_SECRET.
// Los onboardings se guardan aquí. Las demás llamadas de Javi esperan en fathom_bandeja a que el panel las recoja (Reportes).
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const enc = new TextEncoder();
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const fresco = (ts: string | null) => !!ts && Math.abs(Date.now() / 1000 - Number(ts)) < 300;

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "método" });
  const raw = await req.text();
  try {
    if (!(await firmaFathom(req, raw))) return json(401, { error: "firma" });
    return await fathom(JSON.parse(raw));
  } catch (e) {
    console.error(e);
    return json(500, { error: String((e as Error).message ?? e) });
  }
});

async function firmaFathom(req: Request, raw: string) {
  const secreto = Deno.env.get("FATHOM_WEBHOOK_SECRET")?.trim();
  const id = req.headers.get("webhook-id"), ts = req.headers.get("webhook-timestamp"), firma = req.headers.get("webhook-signature");
  if (!secreto || !id || !firma || !fresco(ts)) return false;
  const k = await crypto.subtle.importKey("raw", b64(secreto.replace(/^whsec_/, "")), { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  for (const t of firma.split(" ")) {
    try { if (await crypto.subtle.verify("HMAC", k, b64(t.includes(",") ? t.slice(t.indexOf(",") + 1) : t), enc.encode(`${id}.${ts}.${raw}`))) return true; } catch { /* siguiente */ }
  }
  return false;
}

// deno-lint-ignore no-explicit-any
const transcripcion = (a: any): string => (a.transcript ?? []).map((u: any) => u?.text?.trim() ? `${u.timestamp ? `[${u.timestamp}] ` : ""}${u.speaker?.display_name ?? "?"}: ${u.text.trim()}` : "").filter(Boolean).join("\n");

// deno-lint-ignore no-explicit-any
async function fathom(a: any) {
  const url: string | undefined = a.share_url ?? a.url;
  const titulo = String(a.meeting_title ?? a.title ?? "");
  const grabador = String(a.recorded_by?.email ?? "").toLowerCase();
  // deno-lint-ignore no-explicit-any
  const inv = (a.calendar_invitees ?? []).filter((i: any) => i?.email && i.email.toLowerCase() !== grabador);
  // deno-lint-ignore no-explicit-any
  const mails = [...new Set<string>(inv.map((i: any) => i.email.trim().toLowerCase()))];

  // deno-lint-ignore no-explicit-any
  let cands: any[] = [];
  if (mails.length) {
    const { data, error } = await sb.from("profile_private").select("id,p:profiles!inner(role,active)").in("email", mails);
    if (error) throw error;
    // deno-lint-ignore no-explicit-any
    cands = (data ?? []).filter((d: any) => d.p.role === "alumno");
  }
  const llamadoOnboarding = /onboarding/i.test(titulo);
  const alPanel = async () => {
    const lineas = transcripcion(a);
    if (!a.share_url && !a.url || !lineas) return json(200, { ok: true, ignorado: "sin_transcripcion" });
    const { error } = await sb.from("fathom_bandeja").insert({ payload: {
      url: a.share_url ?? a.url, titulo, participantes: (a.calendar_invitees ?? []).map((i: { name?: string; email?: string }) => i?.name || i?.email).filter(Boolean).join(", ").slice(0, 400) || null,
      inicio: a.recording_start_time ?? null, fin: a.recording_end_time ?? null, transcript: lineas.slice(0, 200_000) } });
    if (error) throw error;
    return json(200, { ok: true, al_panel: true });
  };
  let userId: string | null = cands.length === 1 ? cands[0].id : null; // nunca se adivina entre dos
  // Reservó con otro correo: vale el nombre, si es idéntico y solo lo tiene un alumno pendiente
  if (!cands.length && llamadoOnboarding) {
    // deno-lint-ignore no-explicit-any
    const { data, error } = await sb.rpc("onboarding_match", { p_names: inv.map((i: any) => i.name).filter(Boolean) });
    if (error) throw error;
    userId = data ?? null;
  }
  if (!llamadoOnboarding) {
    // Sin «onboarding» en el título solo vale si es un alumno que lo tiene pendiente (si no, es otra llamada)
    if (!userId) return await alPanel();
    const { data: f } = await sb.from("followups").select("onboarding_done").eq("user_id", userId).maybeSingle();
    if (!f || f.onboarding_done) return await alPanel();
  }
  const transcript = transcripcion(a);
  if (!url || !transcript) return json(200, { ok: true, ignorado: "sin_transcripcion" });

  const ini = Date.parse(a.recording_start_time ?? ""), fin = Date.parse(a.recording_end_time ?? "");
  const { error } = await sb.from("onboardings").insert({
    user_id: userId, fathom_url: url, title: titulo.slice(0, 200),
    // deno-lint-ignore no-explicit-any
    invitee: inv.map((i: any) => [i.name, i.email].filter(Boolean).join(" · ")).join(", ").slice(0, 300) || null,
    recorded_at: new Date(Number.isFinite(ini) ? ini : Date.now()).toISOString(),
    duration_min: fin > ini ? Math.round((fin - ini) / 60000) : null,
    transcript: transcript.slice(0, 200_000), summary: a.default_summary?.markdown_formatted ?? null,
  });
  if (error && error.code !== "23505") throw error;
  // Avisa a Ona y pide feedback. Es idempotente: si Fathom reintenta (23505), termina lo que quedara a medias.
  const { data: fila, error: e2 } = await sb.from("onboardings").select("id,user_id").eq("fathom_url", url).single();
  if (e2) throw e2;
  if (fila.user_id) { const { error: e3 } = await sb.rpc("onboarding_finish", { p_id: fila.id }); if (e3) throw e3; }
  else { const { error: e4 } = await sb.rpc("onboarding_orphan", { p_id: fila.id }); if (e4) throw e4; }
  return json(200, { ok: true, asignado: !!fila.user_id });
}
