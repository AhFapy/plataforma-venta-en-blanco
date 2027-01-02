import { requireCsm } from "@/lib/auth";
import { winStory, WIN_SELECT, type Win } from "@/lib/wins";

/** Cómo va a quedar la historia. Solo la ve el equipo: pública no es hasta que se aprueba. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { supabase } = await requireCsm();
  const { data: can } = await supabase.rpc("can_upload_testimonials");
  if (!can) return new Response(null, { status: 403 });
  const { data } = await supabase.from("posts").select(WIN_SELECT).eq("id", (await params).id).maybeSingle();
  if (!data) return new Response(null, { status: 404 });
  const img = await winStory(data as unknown as Win);
  return new Response(new Uint8Array(img), { headers: {
    "Content-Type": "image/jpeg", "Cache-Control": "private, max-age=300",
    ...(new URL(req.url).searchParams.has("bajar") ? { "Content-Disposition": 'attachment; filename="win.jpg"' } : {}),
  } });
}
