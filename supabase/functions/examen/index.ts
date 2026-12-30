// Corrección de la voz del examen (0039). Solo la llama el panel, con la misma firma Ed25519 que «alta».
//   { accion: "tomar", id }              reserva el examen y devuelve las grabaciones (enlace de 10 min) y qué se busca en cada una
//   { accion: "nota", id, resultados }   guarda la nota de cada grabación y cierra el examen
//   { accion: "fallo", id, error }       lo suelta para que se pueda reintentar
//   { accion: "avisos" }                 avisa en la plataforma de las respuestas que tocan (2 días) y devuelve los correos por mandar
//   { accion: "avisado", id, error? }    apunta el correo como enviado, o por qué no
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
    if (b.accion === "tomar") {
      const { data, error } = await sb.rpc("exam_claim", { p_id: b.id });
      if (error) throw error;
      const clips = [];
      for (const c of data ?? []) {
        let url = null;
        if (c.path) {
          const { data: u, error: e } = await sb.storage.from("examen").createSignedUrl(c.path, 600);
          if (e) throw e;
          url = u.signedUrl;
        }
        clips.push({ i: c.i, url, secs: c.secs, heard: c.heard, context: c.context, objection: c.objection, looking_for: c.looking_for });
      }
      return json(200, { clips: data ? clips : null });
    }
    if (b.accion === "nota") {
      const { data, error } = await sb.rpc("exam_grade", { p_id: b.id, p_results: b.resultados });
      if (error) throw error;
      return json(200, { estado: data });
    }
    if (b.accion === "fallo") {
      const { error } = await sb.rpc("exam_grade_failed", { p_id: b.id, p_error: String(b.error ?? "") });
      if (error) throw error;
      return json(200, { ok: true });
    }
    if (b.accion === "avisos") {
      const { data, error } = await sb.rpc("exam_release");
      if (error) throw error;
      return json(200, { correos: data });
    }
    if (b.accion === "avisado") {
      const { error } = await sb.rpc("exam_email_done", { p_id: b.id, p_error: b.error ?? null });
      if (error) throw error;
      return json(200, { ok: true });
    }
    return json(400, { error: "accion" });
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
