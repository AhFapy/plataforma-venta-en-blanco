"use server";

import { revalidatePath } from "next/cache";
import { requireCsm } from "@/lib/auth";

export async function assignOnboarding(id: string, userId: string): Promise<{ error?: string }> {
  const { supabase } = await requireCsm();
  const { data, error } = await supabase.rpc("assign_onboarding", { p_id: id, p_user: userId });
  if (error || data) return { error: (data as string) || "No se ha podido asignar" };
  revalidatePath("/seguimiento", "layout");
  return {};
}
