import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { vslUrl } from "@/lib/referidos";

export const dynamic = "force-dynamic";

// Las vistas previas de WhatsApp, Telegram, etc. no cuentan como apertura
const BOT = /bot|crawl|spider|preview|whatsapp|telegram|facebookexternalhit|slack|discord/i;

/** Enlace público de cada alumno: /r/hannygiron → VSL con su código en las UTMs. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const code = (await params).code.toLowerCase();
  const valid = /^[a-z0-9]{3,40}$/.test(code);
  if (valid && !BOT.test(req.headers.get("user-agent") ?? "")) {
    // Si falla el contador, el amigo llega igual a la VSL
    try { await createAdminClient().rpc("referral_click", { p_code: code }); } catch {}
  }
  const res = NextResponse.redirect(vslUrl(valid ? code : undefined), 302);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
