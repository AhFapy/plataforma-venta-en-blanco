"use server";

import { revalidatePath } from "next/cache";
import { requireCsm } from "@/lib/auth";

export async function decideSeller(userId: string, ok: boolean, note: string): Promise<{ ok?: boolean; error?: string }> {
  const { supabase } = await requireCsm();
  const { data, error } = await supabase.rpc("decide_seller", { p_user: userId, p_ok: ok, p_note: note });
  if (error || data) return { error: (data as string) || "No se ha podido guardar" };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}
