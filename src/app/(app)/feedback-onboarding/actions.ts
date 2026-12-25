"use server";

import { requireMember } from "@/lib/auth";

export async function sendFeedback(f: FormData): Promise<{ ok?: boolean; error?: string }> {
  const { supabase, user } = await requireMember();
  const score = Number(f.get("score"));
  const why = String(f.get("why") ?? "").trim().slice(0, 1000);
  const missing = String(f.get("missing") ?? "").trim().slice(0, 1000) || null;
  if (![1, 2, 3, 4, 5].includes(score)) return { error: "Elige una nota del 1 al 5." };
  if (why.length < 3) return { error: "Cuéntanos por qué elegiste Venta en Blanco." };
  const { error } = await supabase.from("onboarding_feedback").insert({ user_id: user.id, score, why, missing });
  if (error && error.code !== "23505") return { error: "No se ha podido enviar. Prueba de nuevo." };
  return { ok: true };
}
