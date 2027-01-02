import { createPublicKey, verify } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * La puerta del panel para las mentorías. Firma Ed25519, la misma que la función `alta`
 * (aquí solo está la clave pública). Acciones:
 *  - sesiones: las de las dos últimas semanas y las próximas, con la transcripción de las que esperan resumen.
 *  - publicar: cuelga la grabación con su tema.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  const db = createAdminClient();
  const ts = req.headers.get("x-puente-ts"), firma = req.headers.get("x-puente-firma");
  if (!ts || !firma || !(Math.abs(Date.now() / 1000 - Number(ts)) < 300)) return NextResponse.json({ error: "firma" }, { status: 401 });
  const { data: clave } = await db.from("app_settings").select("value").eq("key", "puente_publica").maybeSingle();
  if (!clave?.value || !firmado(clave.value, `${ts}.${raw}`, firma)) return NextResponse.json({ error: "firma" }, { status: 401 });

  const b = JSON.parse(raw);
  if (b.accion === "sesiones") {
    const dia = 86_400_000;
    const { data, error } = await db
      .from("events")
      .select("id,title,starts_at,ends_at,recording_url,mentor:profiles!events_mentor_id_fkey(full_name),g:mentoria_grabaciones(fathom_url,recorded_at,duration_min,transcript)")
      .not("mentoria_id", "is", null)
      .is("cancelled_at", null)
      .gte("starts_at", new Date(Date.now() - 15 * dia).toISOString())
      .lte("starts_at", new Date(Date.now() + 14 * dia).toISOString())
      .order("starts_at");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ sesiones: data });
  }
  if (b.accion === "publicar") {
    const { data, error } = await db.rpc("mentoria_publicar", { p_event: b.id, p_url: b.url, p_ini: b.grabado_el, p_min: b.minutos, p_tema: b.tema ?? "", p_resumen: b.resumen ?? null });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ ok: Boolean(data) });
  }
  return NextResponse.json({ error: "accion" }, { status: 400 });
}

function firmado(publica: string, texto: string, firma: string) {
  try {
    // La clave guardada son los 32 bytes: node la quiere con su cabecera SPKI
    const der = Buffer.concat([Buffer.from("302a300506032b6570032100", "hex"), Buffer.from(publica, "base64")]);
    return verify(null, Buffer.from(texto), createPublicKey({ key: der, format: "der", type: "spki" }), Buffer.from(firma, "base64"));
  } catch { return false; }
}
