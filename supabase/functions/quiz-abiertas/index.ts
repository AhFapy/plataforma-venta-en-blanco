// Preguntas abiertas del quiz (0042). Solo la llama el panel, que tiene la clave de la IA, con la misma firma Ed25519 que «examen».
//   { accion: "tomar", id }                   reserva la respuesta y devuelve pregunta, qué se busca y lo que ha escrito
//   { accion: "nota", id, ok, comentario }    guarda la corrección
//   { accion: "fallo", id }                   la suelta para poder reintentar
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
    const [fn, args] = b.accion === "tomar" ? ["quiz_open_claim", { p_id: b.id }]
      : b.accion === "nota" ? ["quiz_open_grade", { p_id: b.id, p_ok: b.ok === true, p_feedback: String(b.comentario ?? "") }]
      : b.accion === "fallo" ? ["quiz_open_failed", { p_id: b.id }] : [null, null];
    if (!fn) return json(400, { error: "accion" });
    const { data, error } = await sb.rpc(fn, args!);
    if (error) throw error;
    return json(200, { datos: data ?? null });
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
