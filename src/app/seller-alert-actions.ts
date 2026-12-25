"use server";

import { requireCsm } from "@/lib/auth";

export type PendingSeller = { id: string; name: string; at: string };

/** Alumnos que esperan a que se les admita para vender al 20 %. */
export async function pendingSellers(): Promise<PendingSeller[]> {
  const { supabase } = await requireCsm();
  const { data } = await supabase.from("referral_sellers").select("user_id,requested_at").eq("status", "pendiente").order("requested_at");
  if (!data?.length) return [];
  const { data: people } = await supabase.from("profiles").select("id,full_name").in("id", data.map((d) => d.user_id));
  const names = new Map((people ?? []).map((p) => [p.id as string, p.full_name as string | null]));
  return data.map((d) => ({ id: d.user_id as string, at: d.requested_at as string, name: names.get(d.user_id) || "Un alumno" }));
}
