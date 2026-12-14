import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Enlace mágico del email (alternativa al código).
// Con token_hash NO se verifica aquí: Hotmail/Outlook abren los enlaces del email
// para escanearlos y eso quemaba el código antes de que el alumno lo usara.
// Se manda a /login, donde la verificación solo ocurre al pulsar un botón.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const token_hash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");

  if (token_hash && type) {
    const to = new URL("/login", url.origin);
    to.searchParams.set("token_hash", token_hash);
    to.searchParams.set("type", type);
    return NextResponse.redirect(to);
  }

  if (code) {
    const supabase = await createClient();
    await supabase.auth.exchangeCodeForSession(code);
  }
  return NextResponse.redirect(new URL("/", url.origin));
}
