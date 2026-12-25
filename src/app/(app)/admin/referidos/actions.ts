"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth";

type R = { ok?: boolean; error?: string; msg?: string };
const s = (f: FormData, k: string) => String(f.get(k) ?? "").trim();

/** "1.250,50" o "1250.50" → céntimos */
function cents(v: string): number | null {
  if (!v) return 0;
  const clean = v.replace(/[€\s]/g, "");
  const n = Number(clean.includes(",") ? clean.replace(/\./g, "").replace(",", ".") : clean.replace(/\.(?=\d{3}(\D|$))/g, ""));
  return Number.isFinite(n) && n >= 0 && n < 1_000_000 ? Math.round(n * 100) : null;
}

export async function saveReferral(f: FormData): Promise<R> {
  const { supabase } = await requireAdmin();
  const collected_cents = cents(s(f, "collected"));
  const paid_cents = cents(s(f, "paid"));
  if (collected_cents === null || paid_cents === null) return { error: "Revisa los importes" };
  const { error } = await supabase.from("referrals")
    .update({ status: s(f, "status"), mode: s(f, "mode"), collected_cents, paid_cents, updated_at: new Date().toISOString() })
    .eq("id", s(f, "id"));
  if (error) return { error: "No se ha podido guardar" };
  revalidatePath("/admin/referidos");
  return { ok: true };
}

export async function savePayLinks(f: FormData): Promise<R> {
  const { supabase } = await requireAdmin();
  const on = new Set(f.getAll("active").map(String));
  const { data } = await supabase.from("referral_pay_links").select("id,active");
  for (const l of data ?? []) {
    if (l.active === on.has(l.id)) continue;
    const { error } = await supabase.from("referral_pay_links").update({ active: on.has(l.id) }).eq("id", l.id);
    if (error) return { error: "No se ha podido guardar" };
  }
  revalidatePath("/admin/referidos");
  return { ok: true };
}

export async function addReferral(f: FormData): Promise<R> {
  const { supabase } = await requireAdmin();
  const row = { user_id: s(f, "user_id"), name: s(f, "name"), phone: s(f, "phone"), mode: s(f, "mode"), status: s(f, "status"), approval: "aceptado" };
  if (!row.user_id || row.name.length < 2 || row.phone.replace(/\D/g, "").length < 9) return { error: "Faltan datos o el teléfono no es válido" };
  const { error } = await supabase.from("referrals").insert(row);
  if (error) return { error: error.code === "23505" ? "Ese teléfono ya está apuntado" : "No se ha podido guardar" };
  revalidatePath("/admin/referidos");
  return { ok: true, msg: "Añadido" };
}
