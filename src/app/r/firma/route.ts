import { NextResponse, type NextRequest } from "next/server";

// El correo del contrato lo manda GoHighLevel y su enlace abre la firma en inglés.
// Aquí se cambia a español. Solo se redirige a un documento de sendlink: nada de enlaces ajenos.
const DOC = /^https:\/\/sendlink\.co\/documents\/v1\/([0-9a-f-]{36})(?:[?#].*)?$/i;

export function GET(request: NextRequest) {
  const id = DOC.exec(request.nextUrl.searchParams.get("u") ?? "")?.[1];
  if (!id) return NextResponse.redirect(new URL("/login", request.url));
  return NextResponse.redirect(`https://sendlink.co/documents/v1/${id}?locale=es`);
}
