"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";

export async function acceptRules(): Promise<{ ok?: boolean; error?: string }> {
  const { supabase } = await requireMember();
  const { error } = await supabase.rpc("accept_rules");
  if (error) return { error: "No se ha podido guardar. Prueba de nuevo." };
  revalidatePath("/", "layout");
  return { ok: true };
}

/** Deja constancia de que la ventana le ha salido, aunque no la acepte. */
export async function markRulesSeen() {
  const { supabase } = await requireMember();
  await supabase.rpc("rules_seen");
}
