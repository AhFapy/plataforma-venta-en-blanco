"use server";

import { revalidatePath } from "next/cache";
import { requireMember } from "@/lib/auth";

type R = { ok?: boolean; error?: string };

export async function registerReferral(name: string, phone: string, mode: string): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("register_referral", { p_name: String(name), p_phone: String(phone), p_mode: String(mode) });
  if (error) return { error: "No se ha podido guardar. Prueba otra vez." };
  if (data) return { error: data as string };
  revalidatePath("/referidos");
  return { ok: true };
}

export async function requestSeller(): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("request_seller");
  if (error || data) return { error: (data as string) || "No se ha podido enviar. Prueba otra vez." };
  revalidatePath("/", "layout");
  return { ok: true };
}

export async function answerReferral(id: string, answer: "sigo" | "equipo"): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("referral_answer", { p_id: id, p_answer: answer });
  if (error || data) return { error: (data as string) || "No se ha podido guardar" };
  revalidatePath("/referidos");
  return { ok: true };
}

export async function markReady(id: string): Promise<R> {
  const { supabase } = await requireMember();
  const { data, error } = await supabase.rpc("referral_ready", { p_id: id });
  if (error || data) return { error: (data as string) || "No se ha podido avisar" };
  revalidatePath("/referidos");
  return { ok: true };
}
