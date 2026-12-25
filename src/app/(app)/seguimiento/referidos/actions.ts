"use server";

import { revalidatePath } from "next/cache";
import { requireCsm } from "@/lib/auth";

export async function decideReferral(id: string, ok: boolean, note: string): Promise<{ ok?: boolean; error?: string }> {
  const { supabase } = await requireCsm();
  const { data, error } = await supabase.rpc("referral_decide", { p_id: id, p_ok: ok, p_note: note });
  if (error || data) return { error: (data as string) || "No se ha podido guardar" };
  revalidatePath("/seguimiento", "layout");
  return { ok: true };
}
