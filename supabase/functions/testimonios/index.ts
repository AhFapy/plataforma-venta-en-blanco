// Testimonios desde Fathom (0046, 0048). Solo la llama el panel, con la misma firma Ed25519 que «examen».
//   { accion: "tomar", id }                 reserva la subida y devuelve su enlace de Fathom
//   { accion: "propuesta", id, ... }        guarda nombre, título, corte y miniatura (png en base64)
//   { accion: "video", id }                 enlace y corte, para descargar el vídeo ya recortado
//   { accion: "fallo", id, error }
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
      const { data, error } = await sb.rpc("testimonial_claim", { p_id: b.id });
      if (error) throw error;
      return json(200, { subida: data });
    }
    if (b.accion === "video") {
      const { data, error } = await sb.from("testimonial_uploads").select("fathom_url,name,start_s,end_s").eq("id", b.id).in("status", ["revisar", "subiendo", "publicado"]).maybeSingle();
      if (error) throw error;
      return json(200, { subida: data });
    }
    if (b.accion === "propuesta") {
      const ruta = `${b.id}.png`;
      const { error: e1 } = await sb.storage.from("testimonios").upload(ruta, b64(b.miniatura), { contentType: "image/png", upsert: true });
      if (e1) throw e1;
      const thumb_url = `${sb.storage.from("testimonios").getPublicUrl(ruta).data.publicUrl}?v=${Date.now()}`;
      const { error } = await sb.from("testimonial_uploads").update({ status: "revisar", name: b.name, title: b.title, start_s: b.start_s, end_s: b.end_s, thumb_url, error: null }).eq("id", b.id).eq("status", "analizando");
      if (error) throw error;
      return json(200, { ok: true });
    }
    if (b.accion === "fallo") {
      const { error } = await sb.from("testimonial_uploads").update({ status: "error", error: String(b.error ?? "").slice(0, 300) }).eq("id", b.id).eq("status", "analizando");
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
