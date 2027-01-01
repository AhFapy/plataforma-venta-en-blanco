import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";
import { finishTestimonial, YT_DESCRIPTION, ytTitle } from "@/lib/testimonios";

/**
 * Lo llama Make, sin sesión. La llave de la subida sirve para un solo envío y solo mientras está «subiendo».
 *   GET  ?id=&key=                     → qué hay que subir a YouTube
 *   POST { id, key, youtube_id }       → ya está subido: se publica
 *   POST { id, key, error }            → ha fallado: vuelve a «revisar»
 */
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

async function find(id: unknown, key: unknown) {
  if (typeof id !== "string" || typeof key !== "string" || !UUID.test(id) || !UUID.test(key)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("testimonial_uploads").select("id,name,title,start_s,end_s,thumb_url").eq("id", id).eq("send_key", key).eq("status", "subiendo").maybeSingle();
  return data ? { admin, up: data } : null;
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const f = await find(q.get("id"), q.get("key"));
  if (!f) return NextResponse.json({ error: "no" }, { status: 404 });
  return NextResponse.json({
    title: ytTitle(f.up.name, f.up.title),
    description: YT_DESCRIPTION,
    video: `https://panel.trudsales.com/api/testimonios/video?id=${f.up.id}`,
    thumb: f.up.thumb_url,
  });
}

export async function POST(req: Request) {
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const f = await find(b.id, b.key);
  if (!f) return NextResponse.json({ error: "no" }, { status: 404 });
  if (typeof b.youtube_id === "string" && /^[\w-]{11}$/.test(b.youtube_id)) {
    const error = await finishTestimonial(f.admin, f.up, b.youtube_id);
    if (error) await f.admin.from("testimonial_uploads").update({ status: "revisar", error: `${error}. El vídeo sí está en YouTube: https://youtu.be/${b.youtube_id}`, send_key: null }).eq("id", f.up.id);
    revalidatePath("/testimonios");
    return NextResponse.json({ ok: !error });
  }
  await f.admin.from("testimonial_uploads").update({ status: "revisar", error: "YouTube no ha aceptado el vídeo. Prueba otra vez o súbelo a mano", send_key: null }).eq("id", f.up.id);
  revalidatePath("/testimonios");
  return NextResponse.json({ ok: true });
}
