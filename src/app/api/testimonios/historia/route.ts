import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Lo llama Make, sin sesión. La llave vale para un solo envío.
 *   POST { id, key, ok: true }   → la historia está publicada
 *   POST { id, key, ok: false }  → ha fallado: vuelve a pendiente
 */
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function POST(req: Request) {
  const b = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (typeof b?.id !== "string" || typeof b.key !== "string" || !UUID.test(b.id) || !UUID.test(b.key)) return NextResponse.json({ error: "no" }, { status: 404 });
  const ok = b.ok === true || b.ok === "true";
  const { data } = await createAdminClient().from("win_stories")
    .update(ok ? { status: "publicada", send_key: null, error: null } : { status: "pendiente", send_key: null, error: "Instagram no ha aceptado la historia. Prueba otra vez o súbela a mano" })
    .eq("post_id", b.id).eq("send_key", b.key).eq("status", "publicando").select("post_id");
  if (!data?.length) return NextResponse.json({ error: "no" }, { status: 404 });
  revalidatePath("/seguimiento", "layout");
  return NextResponse.json({ ok: true });
}
