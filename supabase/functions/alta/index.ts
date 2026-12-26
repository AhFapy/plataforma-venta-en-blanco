// Puerta del panel (panel.trudsales.com) a la plataforma. Acciones: alta (por defecto), venta, onboardings, analizado, nota, aviso, bandeja, bandeja_ok.
// Firma Ed25519: aquí solo está la clave PÚBLICA (app_settings.puente_publica).
import { createClient } from "jsr:@supabase/supabase-js@2";

const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const json = (s: number, b: unknown) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });
const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "método" });
  const raw = await req.text();
  try {
    if (!(await firmado(req, raw))) return json(401, { error: "firma" });
    const b = JSON.parse(raw);
    if (b.accion === "onboardings") return await onboardings();
    if (b.accion === "bandeja") { const { data, error } = await sb.from("fathom_bandeja").select("id,payload").order("created_at").limit(5); if (error) throw error; return json(200, { llamadas: data }); }
    if (b.accion === "bandeja_ok") { const { error } = await sb.from("fathom_bandeja").delete().in("id", b.ids ?? []); if (error) throw error; return json(200, { ok: true }); }
    if (b.accion === "analizado") return await analizado(b);
    if (b.accion === "nota") { const { data, error } = await sb.rpc("onboarding_note", { p_id: b.id, p_text: String(b.texto ?? "").slice(0, 8000) }); if (error) throw error; return json(200, { ok: true, avisada: data }); }
    if (b.accion === "aviso") { const { error } = await sb.rpc("csm_avisar", { p_title: b.titulo, p_body: b.texto, p_path: b.ruta, p_url: b.url }); if (error) throw error; return json(200, { ok: true }); }
    if (b.accion === "venta") return await venta(b);
    return await alta(b);
  } catch (e) {
    console.error(e);
    return json(500, { error: String((e as Error).message ?? e) });
  }
});

async function firmado(req: Request, raw: string) {
  const ts = req.headers.get("x-puente-ts"), firma = req.headers.get("x-puente-firma");
  if (!ts || !firma || !(Math.abs(Date.now() / 1000 - Number(ts)) < 300)) return false;
  const { data } = await sb.from("app_settings").select("value").eq("key", "puente_publica").maybeSingle();
  if (!data?.value) return false;
  try {
    const k = await crypto.subtle.importKey("raw", b64(data.value), { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify("Ed25519", k, b64(firma), new TextEncoder().encode(`${ts}.${raw}`));
  } catch { return false; }
}

// deno-lint-ignore no-explicit-any
async function alta(b: any) {
  const email = String(b.email ?? "").trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json(422, { error: "email no válido" });
  const nombre = String(b.nombre ?? "").trim().slice(0, 120), tel = String(b.telefono ?? "").trim().slice(0, 40);
  const contrato = /^https:\/\/sendlink\.co\/documents\/[\w\/-]+(\?locale=es)?$/.test(b.contrato ?? "") ? String(b.contrato) : null;

  const { data: ya, error: e1 } = await sb.from("profile_private").select("id,p:profiles(active,role,onboarded_at,created_at)").eq("email", email).maybeSingle();
  if (e1) throw e1;
  if (ya) {
    // deno-lint-ignore no-explicit-any
    const p = (ya as any).p;
    // Desactivado a propósito: no se reactiva solo, decide el equipo
    if (!p?.active) {
      await sb.rpc("rosa_report_dm", { p_body: `⚠️ Se ha registrado una venta de ${nombre} (${email}), pero su acceso estaba desactivado.\nSi tiene que entrar, reactívalo en Admin → Alumnos.` });
      return json(200, { ok: true, resultado: "desactivado" });
    }
    // Un reintento tras crear la cuenta termina el envío; quien ya usa la plataforma no recibe la bienvenida
    const reciente = !p.onboarded_at && Date.now() - Date.parse(p.created_at) < 86_400_000;
    return json(200, { ok: true, resultado: "ya_existia", whatsapp: reciente ? await bienvenida(ya.id, contrato) : "no_toca" });
  }

  const { data, error } = await sb.auth.admin.createUser({
    email, email_confirm: true,
    user_metadata: { full_name: nombre, phone: tel || null, cohort: new Date().toISOString().slice(0, 7) },
  });
  if (error || !data.user) throw new Error(error?.message ?? "no se pudo crear");
  const whatsapp = await bienvenida(data.user.id, contrato);
  await sb.rpc("rosa_report_dm", {
    p_body: `🆕 Nuevo alumno dado de alta al registrarse su venta\n${nombre} · ${email} · ${tel || "sin teléfono"}` +
      (whatsapp === "enviado" ? "\nLe hemos mandado sus enlaces por WhatsApp." : whatsapp === "sin_telefono" ? "\n⚠️ Sin teléfono válido: mándale tú los enlaces." : ""),
  });
  return json(200, { ok: true, resultado: "creado", whatsapp });
}

// Lo de la venta, para la ficha. Si aún no tiene cuenta, el panel lo reintenta.
// deno-lint-ignore no-explicit-any
async function venta(b: any) {
  const { data: p, error } = await sb.from("profile_private").select("id").eq("email", String(b.email ?? "").trim().toLowerCase()).maybeSingle();
  if (error) throw error;
  if (!p) return json(404, { error: "sin cuenta" });
  const { error: e } = await sb.from("sale_info").upsert({ user_id: p.id, data: b.datos, updated_at: new Date().toISOString() });
  if (e) throw e;
  return json(200, { ok: true });
}

async function bienvenida(id: string, contrato: string | null): Promise<string> {
  const { data, error } = await sb.rpc("whatsapp_welcome", { p_user: id, p_contract: contrato });
  if (error) { console.error(error); return "error"; }
  return String(data);
}

// Todos los onboardings recientes (sin transcripción) y hasta 3 por analizar (con ella)
async function onboardings() {
  // Recordatorios a Ona: onboardings sin alumno y referidos. Si falla, lo demás sigue.
  const r = await sb.rpc("csm_recordatorios"); if (r.error) console.error(r.error);
  const desde = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [l, p] = await Promise.all([
    sb.from("onboardings").select("id,user_id,fathom_url,title,invitee,recorded_at,duration_min,summary,status,p:profiles(full_name,pp:profile_private(email))").gte("recorded_at", desde).order("recorded_at", { ascending: false }).limit(200),
    sb.from("onboardings").select("id,transcript,attempts").eq("status", "pendiente").lt("attempts", 3).order("created_at").limit(3),
  ]);
  if (l.error || p.error) throw l.error ?? p.error;
  const ids = (l.data ?? []).map((o) => o.user_id).filter(Boolean);
  const { data: f, error } = await sb.from("onboarding_feedback").select("user_id,score,why,missing").in("user_id", ids);
  if (error) throw error;
  const fb = new Map((f ?? []).map((x) => [x.user_id, { nota: x.score, porque: x.why, falto: x.missing }]));
  return json(200, {
    // deno-lint-ignore no-explicit-any
    lista: (l.data ?? []).map((o: any) => ({
      id: o.id, alumno: o.p?.full_name ?? null, email: (Array.isArray(o.p?.pp) ? o.p.pp[0] : o.p?.pp)?.email ?? null, invitado: o.invitee,
      grabado_el: o.recorded_at, duracion_min: o.duration_min, fathom_url: o.fathom_url, resumen_fathom: o.summary, feedback: fb.get(o.user_id) ?? null,
    })),
    pendientes: p.data,
  });
}

// deno-lint-ignore no-explicit-any
async function analizado(b: any) {
  const { data: o, error: e } = await sb.from("onboardings").select("attempts,status").eq("id", b.id).maybeSingle();
  if (e) throw e;
  if (!o || o.status !== "pendiente") return json(200, { ok: true });
  const n = o.attempts + 1;
  const { error } = await sb.from("onboardings").update(b.error
    ? { attempts: n, status: n >= 3 ? "error" : "pendiente" }
    : { attempts: n, status: "analizado", summary: b.resumen, reasons: b.motivos ?? [], points: b.puntos ?? null }).eq("id", b.id);
  if (error) throw error;
  return json(200, { ok: true });
}
