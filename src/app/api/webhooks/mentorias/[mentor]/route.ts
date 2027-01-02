import { createHmac, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Avisa el Fathom de un mentor de que ha terminado una grabación.
 * Fathom manda TODAS las suyas: la que no sea de una mentoría (por su enlace de Meet) no se guarda.
 */
export async function POST(req: Request, { params }: { params: Promise<{ mentor: string }> }) {
  const { mentor } = await params;
  const raw = await req.text();
  if (!/^[0-9a-f-]{36}$/.test(mentor)) return NextResponse.json({ error: "mentor" }, { status: 404 });
  const db = createAdminClient();
  const { data: fila } = await db.from("mentor_fathom").select("secret").eq("user_id", mentor).maybeSingle();
  if (!fila || !firmado(req, raw, fila.secret)) return NextResponse.json({ error: "firma" }, { status: 401 });

  const a = JSON.parse(raw);
  await db.from("mentor_fathom").update({ last_at: new Date().toISOString() }).eq("user_id", mentor);
  const ini = Date.parse(a.recording_start_time ?? ""), fin = Date.parse(a.recording_end_time ?? "");
  if (!a.share_url || !(fin > ini)) return NextResponse.json({ ok: true, ignorado: true });
  const transcript = ((a.transcript ?? []) as { text?: string; timestamp?: string; speaker?: { display_name?: string } }[])
    .flatMap((u) => (u.text?.trim() ? [`${u.timestamp ? `[${u.timestamp}] ` : ""}${u.speaker?.display_name ?? "?"}: ${u.text.trim()}`] : [])).join("\n");
  const { data, error } = await db.rpc("mentoria_grabacion", {
    p_meeting: a.meeting_url ?? "", p_url: a.share_url, p_ini: new Date(ini).toISOString(), p_min: Math.round((fin - ini) / 60000), p_transcript: transcript,
  });
  if (error) { console.error("mentoria_grabacion", error.message); return NextResponse.json({ error: "base" }, { status: 500 }); }
  return NextResponse.json({ ok: true, mentoria: Boolean(data) });
}

function firmado(req: Request, raw: string, secreto: string) {
  const id = req.headers.get("webhook-id"), ts = req.headers.get("webhook-timestamp"), firma = req.headers.get("webhook-signature");
  if (!id || !ts || !firma || !(Math.abs(Date.now() / 1000 - Number(ts)) < 300)) return false;
  const buena = createHmac("sha256", Buffer.from(secreto.replace(/^whsec_/, ""), "base64")).update(`${id}.${ts}.${raw}`).digest();
  return firma.split(" ").some((f) => {
    const x = Buffer.from(f.slice(f.indexOf(",") + 1), "base64");
    return x.length === buena.length && timingSafeEqual(x, buena);
  });
}
