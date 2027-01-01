import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** Testimonios nuevos para la VSL y las landings. Público: son vídeos que ya están en YouTube. */
export const dynamic = "force-dynamic";

export async function GET() {
  const { data, error } = await createAdminClient().from("video_testimonials").select("name,title,youtube_id").eq("published", true).eq("landings", true).order("position").limit(12);
  return NextResponse.json(error ? [] : data, {
    status: error ? 500 : 200,
    headers: { "Access-Control-Allow-Origin": "*", "Cache-Control": error ? "no-store" : "public, s-maxage=60, stale-while-revalidate=600" },
  });
}
